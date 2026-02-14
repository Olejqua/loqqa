import {
  resolveProjectOwnerAccess,
  type ProjectOwnerAccessResult
} from '@/lib/auth/project-owner-authorization';
import { prisma } from '@/lib/db/prisma-client';
import type { Prisma } from '@prisma/client';

type BillingMode = 'managed' | 'byok';

type Deps = {
  resolveOwnerAccess: (projectId: string) => Promise<ProjectOwnerAccessResult>;
  updateProjectBillingMode: (input: { projectId: string; billingMode: BillingMode }) => Promise<{
    id: string;
    billingMode: BillingMode;
  } | null>;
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
    mode: BillingMode;
    provider: string;
    model: string;
    units: number;
    amountUsd: number;
    metadata?: Prisma.InputJsonValue;
  }) => Promise<void>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isBillingMode(value: unknown): value is BillingMode {
  return value === 'managed' || value === 'byok';
}

async function updateProjectBillingMode(input: {
  projectId: string;
  billingMode: BillingMode;
}): Promise<{
  id: string;
  billingMode: BillingMode;
} | null> {
  try {
    const row = await prisma.project.update({
      where: {
        id: input.projectId
      },
      data: {
        billingMode: input.billingMode
      },
      select: {
        id: true,
        billingMode: true
      }
    });

    return {
      id: row.id,
      billingMode: row.billingMode
    };
  } catch {
    return null;
  }
}

const defaultDeps: Deps = {
  resolveOwnerAccess: resolveProjectOwnerAccess,
  updateProjectBillingMode,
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
  }
};

export async function handleProjectBillingModeUpdate(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const projectId = payload?.projectId;
  const billingMode = payload?.billingMode;

  if (!isNonEmptyString(projectId) || !isBillingMode(billingMode)) {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const ownerAccess = await deps.resolveOwnerAccess(projectId.trim());
  if (!ownerAccess.ok) {
    return ownerAccess.error === 'project_not_found'
      ? Response.json({ ok: false, error: 'project_not_found' }, { status: 404 })
      : Response.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const updated = await deps.updateProjectBillingMode({
    projectId: ownerAccess.access.projectId,
    billingMode
  });

  if (!updated) {
    return Response.json({ ok: false, error: 'project_not_found' }, { status: 404 });
  }

  await deps.createAuditEvent({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    actorUserId: ownerAccess.access.actorUserId,
    action: 'ai.billing_mode_updated',
    targetType: 'project',
    targetId: ownerAccess.access.projectId,
    payload: {
      previousBillingMode: ownerAccess.access.billingMode,
      billingMode: updated.billingMode
    }
  });
  await deps.createBillingEntry({
    organizationId: ownerAccess.access.organizationId,
    projectId: ownerAccess.access.projectId,
    mode: updated.billingMode,
    provider: 'system',
    model: 'billing_mode_transition',
    units: 1,
    amountUsd: 0,
    metadata: {
      previousBillingMode: ownerAccess.access.billingMode,
      billingMode: updated.billingMode
    }
  });

  return Response.json({
    ok: true,
    projectId: updated.id,
    billingMode: updated.billingMode
  });
}

export async function PATCH(request: Request) {
  return handleProjectBillingModeUpdate(request);
}
