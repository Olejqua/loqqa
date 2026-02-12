import { describe, expect, it, vi } from 'vitest';

import { handleGithubRepositoriesGet } from '../../../../src/app/api/internal/github/repositories/route';

describe('handleGithubRepositoriesGet', () => {
  it('returns 400 when projectId query param is missing', async () => {
    const request = new Request('http://localhost/api/internal/github/repositories');

    const response = await handleGithubRepositoriesGet(request, {
      getProjectInstallationId: vi.fn(),
      listInstallationRepositories: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_project_id' });
  });

  it('returns 404 when project has no linked installation', async () => {
    const request = new Request(
      'http://localhost/api/internal/github/repositories?projectId=project-1'
    );

    const response = await handleGithubRepositoriesGet(request, {
      getProjectInstallationId: vi.fn(async () => null),
      listInstallationRepositories: vi.fn()
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'github_installation_not_linked'
    });
  });

  it('returns repositories for linked installation', async () => {
    const getProjectInstallationId = vi.fn(async () => 88n);
    const listInstallationRepositories = vi.fn(async () => [
      { id: 1, owner: 'acme', name: 'frontend', defaultBranch: 'main' },
      { id: 2, owner: 'acme', name: 'backend', defaultBranch: 'master' }
    ]);

    const request = new Request(
      'http://localhost/api/internal/github/repositories?projectId=project-1'
    );

    const response = await handleGithubRepositoriesGet(request, {
      getProjectInstallationId,
      listInstallationRepositories
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      repositories: [
        { id: 1, owner: 'acme', name: 'frontend', defaultBranch: 'main' },
        { id: 2, owner: 'acme', name: 'backend', defaultBranch: 'master' }
      ]
    });
    expect(getProjectInstallationId).toHaveBeenCalledWith('project-1');
    expect(listInstallationRepositories).toHaveBeenCalledWith(88n);
  });
});
