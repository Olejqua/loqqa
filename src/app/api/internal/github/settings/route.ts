import { prisma } from '@/lib/db/prisma-client';

type UpsertSettingsInput = {
  projectId: string;
  repoId: bigint;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  localePathPattern: string;
};

type Deps = {
  upsertSettings: (input: UpsertSettingsInput) => Promise<{ projectId: string }>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parsePayload(payload: any): UpsertSettingsInput | null {
  if (!isNonEmptyString(payload?.projectId)) return null;
  if (!Number.isFinite(payload?.repoId)) return null;
  if (!isNonEmptyString(payload?.repoOwner)) return null;
  if (!isNonEmptyString(payload?.repoName)) return null;
  if (!isNonEmptyString(payload?.defaultBranch)) return null;
  if (!isNonEmptyString(payload?.localePathPattern)) return null;

  return {
    projectId: payload.projectId,
    repoId: BigInt(payload.repoId),
    repoOwner: payload.repoOwner,
    repoName: payload.repoName,
    defaultBranch: payload.defaultBranch,
    localePathPattern: payload.localePathPattern
  };
}

async function upsertSettings(input: UpsertSettingsInput) {
  return prisma.projectGithubSetting.upsert({
    where: {
      projectId: input.projectId
    },
    create: {
      projectId: input.projectId,
      repoId: input.repoId,
      repoOwner: input.repoOwner,
      repoName: input.repoName,
      defaultBranch: input.defaultBranch,
      localePathPattern: input.localePathPattern
    },
    update: {
      repoId: input.repoId,
      repoOwner: input.repoOwner,
      repoName: input.repoName,
      defaultBranch: input.defaultBranch,
      localePathPattern: input.localePathPattern
    }
  });
}

const defaultDeps: Deps = {
  upsertSettings
};

export async function handleGithubSettingsUpsert(request: Request, deps: Deps = defaultDeps) {
  try {
    const payload = await request.json();
    const parsed = parsePayload(payload);

    if (!parsed) {
      return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
    }

    const result = await deps.upsertSettings(parsed);
    return Response.json({ ok: true, projectId: result.projectId });
  } catch (error) {
    console.error('github settings upsert failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function POST(request: Request) {
  return handleGithubSettingsUpsert(request);
}
