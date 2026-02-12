import { prisma } from '@/lib/db/prisma-client';

type LinkInput = {
  projectId: string;
  installationId: bigint;
};

type Deps = {
  linkInstallation: (input: LinkInput) => Promise<{ projectId: string; installationId: number }>;
};

async function linkInstallation(input: LinkInput) {
  const result = await prisma.projectGithubSetting.updateMany({
    where: {
      projectId: input.projectId
    },
    data: {
      githubInstallationId: input.installationId
    }
  });

  if (result.count === 0) {
    throw new Error('project_github_settings_not_found');
  }

  return {
    projectId: input.projectId,
    installationId: Number(input.installationId)
  };
}

const defaultDeps: Deps = {
  linkInstallation
};

export async function handleGithubInstallCallback(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state');
  const installationIdRaw = url.searchParams.get('installation_id');

  if (!state || !installationIdRaw || !/^\d+$/.test(installationIdRaw)) {
    return Response.json({ ok: false, error: 'invalid_callback_params' }, { status: 400 });
  }

  try {
    const result = await deps.linkInstallation({
      projectId: state,
      installationId: BigInt(installationIdRaw)
    });

    return Response.json({ ok: true, projectId: result.projectId });
  } catch (error) {
    console.error('github install callback failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function GET(request: Request) {
  return handleGithubInstallCallback(request);
}
