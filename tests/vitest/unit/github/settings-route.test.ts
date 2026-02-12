import { describe, expect, it, vi } from 'vitest';

import { handleGithubSettingsUpsert } from '../../../../src/app/api/internal/github/settings/route';

describe('handleGithubSettingsUpsert', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/github/settings', {
      method: 'POST',
      body: JSON.stringify({ projectId: '' })
    });

    const response = await handleGithubSettingsUpsert(request, {
      upsertSettings: vi.fn(),
      getProjectInstallationId: vi.fn(),
      listInstallationRepositories: vi.fn()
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
    const getProjectInstallationId = vi.fn(async () => 88n);
    const listInstallationRepositories = vi.fn(async () => [
      { id: 123, owner: 'acme', name: 'web-app', defaultBranch: 'main' }
    ]);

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
      upsertSettings,
      getProjectInstallationId,
      listInstallationRepositories
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, projectId: 'project-1' });
    expect(upsertSettings).toHaveBeenCalledTimes(1);
    expect(upsertSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        githubInstallationId: 88n,
        repoId: 123n,
        repoOwner: 'acme',
        repoName: 'web-app'
      })
    );
    expect(getProjectInstallationId).toHaveBeenCalledWith('project-1');
    expect(listInstallationRepositories).toHaveBeenCalledWith(88n);
  });

  it('returns 409 when github installation is not linked', async () => {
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
      upsertSettings: vi.fn(),
      getProjectInstallationId: vi.fn(async () => null),
      listInstallationRepositories: vi.fn()
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'github_installation_not_linked'
    });
  });

  it('returns 400 when repoId is not available in linked installation', async () => {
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
      upsertSettings: vi.fn(),
      getProjectInstallationId: vi.fn(async () => 88n),
      listInstallationRepositories: vi.fn(async () => [
        { id: 999, owner: 'acme', name: 'other-app', defaultBranch: 'main' }
      ])
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'invalid_repository_selection'
    });
  });
});
