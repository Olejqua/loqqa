import { prisma } from '@/lib/db/prisma-client';
import { createGithubClient } from '@/lib/github/client';

type UpsertSettingsInput = {
  projectId: string;
  githubInstallationId: bigint;
  repoId: bigint;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  localePathPattern: string;
};

type ParsedSettingsPayload = Omit<UpsertSettingsInput, 'githubInstallationId'>;

type Deps = {
  upsertSettings: (input: UpsertSettingsInput) => Promise<{ projectId: string }>;
  getProjectInstallationId: (projectId: string) => Promise<bigint | null>;
  listInstallationRepositories: (
    installationId: bigint
  ) => Promise<Array<{ id: number; owner: string; name: string; defaultBranch: string }>>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parsePayload(payload: any): ParsedSettingsPayload | null {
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
      githubInstallationId: input.githubInstallationId,
      repoId: input.repoId,
      repoOwner: input.repoOwner,
      repoName: input.repoName,
      defaultBranch: input.defaultBranch,
      localePathPattern: input.localePathPattern
    },
    update: {
      githubInstallationId: input.githubInstallationId,
      repoId: input.repoId,
      repoOwner: input.repoOwner,
      repoName: input.repoName,
      defaultBranch: input.defaultBranch,
      localePathPattern: input.localePathPattern
    }
  });
}

async function getProjectInstallationId(projectId: string): Promise<bigint | null> {
  const setting = await prisma.projectGithubSetting.findUnique({
    where: {
      projectId
    },
    select: {
      githubInstallationId: true
    }
  });

  return setting?.githubInstallationId ?? null;
}

async function listInstallationRepositories(installationId: bigint) {
  const githubClient = createGithubClient();
  return githubClient.listInstallationRepositories({
    installationId
  });
}

const defaultDeps: Deps = {
  upsertSettings,
  getProjectInstallationId,
  listInstallationRepositories
};

export async function handleGithubSettingsUpsert(request: Request, deps: Deps = defaultDeps) {
  try {
    const payload = await request.json();
    const parsed = parsePayload(payload);

    if (!parsed) {
      return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
    }

    const installationId = await deps.getProjectInstallationId(parsed.projectId);
    if (!installationId) {
      return Response.json({ ok: false, error: 'github_installation_not_linked' }, { status: 409 });
    }

    const repositories = await deps.listInstallationRepositories(installationId);
    const hasSelectedRepository = repositories.some((repository) => repository.id === Number(parsed.repoId));
    if (!hasSelectedRepository) {
      return Response.json({ ok: false, error: 'invalid_repository_selection' }, { status: 400 });
    }

    const result = await deps.upsertSettings({
      ...parsed,
      githubInstallationId: installationId
    });
    return Response.json({ ok: true, projectId: result.projectId });
  } catch (error) {
    console.error('github settings upsert failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function POST(request: Request) {
  return handleGithubSettingsUpsert(request);
}
