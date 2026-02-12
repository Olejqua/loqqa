import { describe, expect, it, vi } from 'vitest';

import { handleGithubInstallCallback } from '../../../../src/app/api/internal/github/install-callback/route';

describe('handleGithubInstallCallback', () => {
  it('returns 400 when state or installation_id is missing', async () => {
    const request = new Request('http://localhost/api/internal/github/install-callback?state=project-1');

    const response = await handleGithubInstallCallback(request, {
      linkInstallation: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_callback_params' });
  });

  it('links installation id to project settings by state', async () => {
    const linkInstallation = vi.fn(async () => ({ projectId: 'project-1', installationId: 987 }));

    const request = new Request(
      'http://localhost/api/internal/github/install-callback?state=project-1&installation_id=987'
    );

    const response = await handleGithubInstallCallback(request, {
      linkInstallation
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, projectId: 'project-1' });
    expect(linkInstallation).toHaveBeenCalledWith({ projectId: 'project-1', installationId: 987n });
  });
});
