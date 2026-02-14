import { prisma } from '@/lib/db/prisma-client';
import {
  resolveProjectOwnerAccess,
  type ProjectOwnerAccessResult
} from '@/lib/auth/project-owner-authorization';
import { encryptSecret } from '@/lib/security/encryption';
import type { Prisma } from '@prisma/client';

type AiProviderName = 'google' | 'openai' | 'anthropic';

type ByokSecretSummary = {
  provider: AiProviderName;
  keyLastFour: string;
};

type Deps = {
  resolveOwnerAccess: (projectId: string) => Promise<ProjectOwnerAccessResult>;
  listByokSecrets: (organizationId: string) => Promise<ByokSecretSummary[]>;
  upsertByokSecret: (input: {
    organizationId: string;
    provider: AiProviderName;
    encryptedKey: string;
    keyLastFour: string;
  }) => Promise<void>;
  deleteByokSecret: (input: { organizationId: string; provider: AiProviderName }) => Promise<boolean>;
  createAuditEvent: (input: {
    organizationId: string;
    projectId: string;
    actorUserId: string;
    action: string;
    targetType: string;
    targetId: string;
    payload?: unknown;
  }) => Promise<void>;
  createBillingEntry: (input: {
    organizationId: string;
    projectId: string;
    mode: 'managed' | 'byok';
    provider: string;
    model: string;
    units: number;
    amountUsd: number;
    metadata?: Prisma.InputJsonValue;
  }) => Promise<void>;
  encrypt: (plaintext: string, encryptionKey: string) => string;
  encryptionKey?: string;
};

const SUPPORTED_PROVIDERS: AiProviderName[] = ['google', 'openai', 'anthropic'];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isProvider(value: unknown): value is AiProviderName {
  return typeof value === 'string' && SUPPORTED_PROVIDERS.includes(value as AiProviderName);
}

async function listByokSecrets(organizationId: string): Promise<ByokSecretSummary[]> {
  const rows = await prisma.byokSecret.findMany({
    where: {
      organizationId
    },
    select: {
      provider: true,
      keyLastFour: true
    }
  });

  return rows.filter((row): row is ByokSecretSummary => isProvider(row.provider));
}

async function upsertByokSecret(input: {
  organizationId: string;
  provider: AiProviderName;
  encryptedKey: string;
  keyLastFour: string;
}) {
  await prisma.byokSecret.upsert({
    where: {
      organizationId_provider: {
        organizationId: input.organizationId,
        provider: input.provider
      }
    },
    create: {
      organizationId: input.organizationId,
      provider: input.provider,
      encryptedKey: input.encryptedKey,
      keyLastFour: input.keyLastFour
    },
    update: {
      encryptedKey: input.encryptedKey,
      keyLastFour: input.keyLastFour
    }
  });
}

async function deleteByokSecret(input: { organizationId: string; provider: AiProviderName }): Promise<boolean> {
  const result = await prisma.byokSecret.deleteMany({
    where: {
      organizationId: input.organizationId,
      provider: input.provider
    }
  });

  return result.count > 0;
}

const defaultDeps: Deps = {
  resolveOwnerAccess: resolveProjectOwnerAccess,
  listByokSecrets,
  upsertByokSecret,
  deleteByokSecret,
  createAuditEvent: async (input) => {
    await prisma.auditEvent.create({
      data: {
        organizationId: input.organizationId,
        projectId: input.projectId,
        actorUserId: input.actorUserId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        payload: input.payload as never
      }
    });
  },
  createBillingEntry: async (input) => {
    await prisma.billingLedger.create({
      data: {
        organizationId: input.organizationId,
        projectId: input.projectId,
        mode: input.mode,
        provider: input.provider,
        model: input.model,
        units: input.units,
        amountUsd: input.amountUsd,
        metadata: input.metadata
      }
    });
  },
  encrypt: encryptSecret
};

export async function handleAiProviderKeysGet(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');

  if (!isNonEmptyString(projectId)) {
    return Response.json({ ok: false, error: 'invalid_project_id' }, { status: 400 });
  }

  const ownerAccess = await deps.resolveOwnerAccess(projectId.trim());
  if (!ownerAccess.ok) {
    return ownerAccess.error === 'project_not_found'
      ? Response.json({ ok: false, error: 'project_not_found' }, { status: 404 })
      : Response.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const secrets = await deps.listByokSecrets(ownerAccess.access.organizationId);
  const secretMap = new Map(secrets.map((item) => [item.provider, item.keyLastFour]));

  return Response.json({
    ok: true,
    projectId: ownerAccess.access.projectId,
    billingMode: ownerAccess.access.billingMode,
    providers: SUPPORTED_PROVIDERS.map((provider) => ({
      provider,
      configured: secretMap.has(provider),
      keyLastFour: secretMap.get(provider) ?? null
    }))
  });
}

export async function GET(request: Request) {
  return handleAiProviderKeysGet(request);
}

export async function handleAiProviderKeysUpsert(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const projectId = payload?.projectId;
  const provider = payload?.provider;
  const apiKey = payload?.apiKey;

  if (!isNonEmptyString(projectId) || !isProvider(provider) || !isNonEmptyString(apiKey)) {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const ownerAccess = await deps.resolveOwnerAccess(projectId.trim());
  if (!ownerAccess.ok) {
    return ownerAccess.error === 'project_not_found'
      ? Response.json({ ok: false, error: 'project_not_found' }, { status: 404 })
      : Response.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const encryptionKey = deps.encryptionKey ?? process.env.BYOK_ENCRYPTION_KEY;
  if (!isNonEmptyString(encryptionKey)) {
    return Response.json({ ok: false, error: 'byok_encryption_key_missing' }, { status: 500 });
  }

  const key = apiKey.trim();
  const encryptedKey = deps.encrypt(key, encryptionKey);
  const keyLastFour = key.slice(-4);

  await deps.upsertByokSecret({
    organizationId: ownerAccess.access.organizationId,
    provider,
    encryptedKey,
    keyLastFour
  });

  await deps.createAuditEvent({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    actorUserId: ownerAccess.access.actorUserId,
    action: 'ai.byok_key_upserted',
    targetType: 'byok_secret',
    targetId: `${ownerAccess.access.organizationId}:${provider}`,
    payload: {
      provider,
      keyLastFour
    }
  });
  await deps.createBillingEntry({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    mode: ownerAccess.access.billingMode,
    provider,
    model: 'byok_key_upsert',
    units: 1,
    amountUsd: 0,
    metadata: {
      provider,
      keyLastFour
    }
  });

  return Response.json({
    ok: true,
    provider,
    keyLastFour
  });
}

export async function POST(request: Request) {
  return handleAiProviderKeysUpsert(request);
}

export async function handleAiProviderKeysDelete(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const projectId = payload?.projectId;
  const provider = payload?.provider;

  if (!isNonEmptyString(projectId) || !isProvider(provider)) {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const ownerAccess = await deps.resolveOwnerAccess(projectId.trim());
  if (!ownerAccess.ok) {
    return ownerAccess.error === 'project_not_found'
      ? Response.json({ ok: false, error: 'project_not_found' }, { status: 404 })
      : Response.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const deleted = await deps.deleteByokSecret({
    organizationId: ownerAccess.access.organizationId,
    provider
  });

  await deps.createAuditEvent({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    actorUserId: ownerAccess.access.actorUserId,
    action: 'ai.byok_key_deleted',
    targetType: 'byok_secret',
    targetId: `${ownerAccess.access.organizationId}:${provider}`,
    payload: {
      provider,
      deleted
    }
  });
  await deps.createBillingEntry({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    mode: ownerAccess.access.billingMode,
    provider,
    model: 'byok_key_delete',
    units: 1,
    amountUsd: 0,
    metadata: {
      provider,
      deleted
    }
  });

  return Response.json({
    ok: true,
    deleted
  });
}

export async function DELETE(request: Request) {
  return handleAiProviderKeysDelete(request);
}
