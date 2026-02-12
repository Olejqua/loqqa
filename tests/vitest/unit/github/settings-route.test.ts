import { describe, expect, it, vi } from 'vitest';

import { handleGithubSettingsUpsert } from '../../../../src/app/api/internal/github/settings/route';

describe('handleGithubSettingsUpsert', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/github/settings', {
      method: 'POST',
      body: JSON.stringify({ projectId: '' })
    });

    const response = await handleGithubSettingsUpsert(request, {
      upsertSettings: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('upserts settings and returns ok', async () => {
    const upsertSettings = vi.fn(async () => ({
      id: 'setting-1',
      projectId: 'project-1',
      repoOwner: 'acme',
      repoName: 'web-app'
    }));

    const request = new Request('http://localhost/api/internal/github/settings', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'project-1',
        repoId: 123,
        repoOwner: 'acme',
        repoName: 'web-app',
        defaultBranch: 'main',
        localePathPattern: 'messages/**/*.json'
      })
    });

    const response = await handleGithubSettingsUpsert(request, {
      upsertSettings
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, projectId: 'project-1' });
    expect(upsertSettings).toHaveBeenCalledTimes(1);
    expect(upsertSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        repoId: 123n,
        repoOwner: 'acme',
        repoName: 'web-app'
      })
    );
  });
});
