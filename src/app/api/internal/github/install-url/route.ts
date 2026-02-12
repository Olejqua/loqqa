function getInstallUrl(projectId: string) {
  const appSlug = process.env.GITHUB_APP_SLUG || 'ai-localiser';
  const state = encodeURIComponent(projectId);
  return `https://github.com/apps/${appSlug}/installations/new?state=${state}`;
}

type Deps = {
  getInstallUrl: (projectId: string) => string;
};

const defaultDeps: Deps = {
  getInstallUrl
};

export async function handleGithubInstallUrl(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');

  if (!projectId) {
    return Response.json({ ok: false, error: 'missing_project_id' }, { status: 400 });
  }

  const installUrl = deps.getInstallUrl(projectId);
  return Response.json({ ok: true, installUrl });
}

export async function GET(request: Request) {
  return handleGithubInstallUrl(request);
}
