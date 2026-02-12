import { createGithubClient, type GithubInstallationRepository } from '@/lib/github/client';
import { prisma } from '@/lib/db/prisma-client';

type Deps = {
  getProjectInstallationId: (projectId: string) => Promise<bigint | null>;
  listInstallationRepositories: (
    installationId: bigint
  ) => Promise<GithubInstallationRepository[]>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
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
  return githubClient.listInstallationRepositories({ installationId });
}

const defaultDeps: Deps = {
  getProjectInstallationId,
  listInstallationRepositories
};

export async function handleGithubRepositoriesGet(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');

  if (!isNonEmptyString(projectId)) {
    return Response.json({ ok: false, error: 'invalid_project_id' }, { status: 400 });
  }

  try {
    const installationId = await deps.getProjectInstallationId(projectId);
    if (!installationId) {
      return Response.json(
        { ok: false, error: 'github_installation_not_linked' },
        { status: 404 }
      );
    }

    const repositories = await deps.listInstallationRepositories(installationId);
    return Response.json({ ok: true, repositories });
  } catch (error) {
    console.error('github repositories fetch failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function GET(request: Request) {
  return handleGithubRepositoriesGet(request);
}
