import { describe, expect, it, vi } from 'vitest';

import { handleGithubInstallUrl } from '../../../../src/app/api/internal/github/install-url/route';

describe('handleGithubInstallUrl', () => {
  it('returns 400 when projectId is missing', async () => {
    const request = new Request('http://localhost/api/internal/github/install-url');

    const response = await handleGithubInstallUrl(request, {
      getInstallUrl: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'missing_project_id' });
  });

  it('returns install URL with encoded project state', async () => {
    const getInstallUrl = vi.fn((projectId: string) =>
      `https://github.com/apps/ai-localiser/installations/new?state=${projectId}`
    );

    const request = new Request('http://localhost/api/internal/github/install-url?projectId=project-1');

    const response = await handleGithubInstallUrl(request, {
      getInstallUrl
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      installUrl: 'https://github.com/apps/ai-localiser/installations/new?state=project-1'
    });
    expect(getInstallUrl).toHaveBeenCalledWith('project-1');
  });
});
