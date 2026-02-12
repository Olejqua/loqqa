import { describe, expect, it, vi } from 'vitest';

import { createGithubClient } from '../../../../src/lib/github/client';

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

describe('createGithubClient', () => {
  it('lists changed files via compare API with app installation token', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: 88 }))
      .mockResolvedValueOnce(jsonResponse({ token: 'inst-token', expires_at: '2099-01-01T00:00:00Z' }))
      .mockResolvedValueOnce(jsonResponse({ files: [{ filename: 'messages/en/common.json' }, { filename: 'README.md' }] }));

    const client = createGithubClient({
      fetchFn,
      createAppJwtFn: () => 'app-jwt',
      config: {
        appId: 123,
        webhookSecret: 'whsec',
        privateKey: '-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----'
      }
    });

    const files = await client.listChangedFiles({
      repository: { owner: 'acme', name: 'web-app' },
      baseSha: 'base',
      headSha: 'head'
    });

    expect(files).toEqual(['messages/en/common.json', 'README.md']);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('decodes base64 content response', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: 88 }))
      .mockResolvedValueOnce(jsonResponse({ token: 'inst-token', expires_at: '2099-01-01T00:00:00Z' }))
      .mockResolvedValueOnce(
        jsonResponse({ content: Buffer.from('{"hello":"world"}', 'utf8').toString('base64') })
      );

    const client = createGithubClient({
      fetchFn,
      createAppJwtFn: () => 'app-jwt',
      config: {
        appId: 123,
        webhookSecret: 'whsec',
        privateKey: '-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----'
      }
    });

    const content = await client.getFileContent({
      repository: { owner: 'acme', name: 'web-app' },
      path: 'messages/en/common.json',
      ref: 'head'
    });

    expect(content).toBe('{"hello":"world"}');
  });

  it('creates pull request and returns number/url', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: 88 }))
      .mockResolvedValueOnce(jsonResponse({ token: 'inst-token', expires_at: '2099-01-01T00:00:00Z' }))
      .mockResolvedValueOnce(jsonResponse({ number: 12, html_url: 'https://github.com/acme/web-app/pull/12' }));

    const client = createGithubClient({
      fetchFn,
      createAppJwtFn: () => 'app-jwt',
      config: {
        appId: 123,
        webhookSecret: 'whsec',
        privateKey: '-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----'
      }
    });

    const pr = await client.createPullRequest({
      repository: { owner: 'acme', name: 'web-app' },
      headBranch: 'ai-localiser/project-1/20260212213000',
      baseBranch: 'main',
      title: 'chore(l10n): update translations',
      body: 'Automated localization export.'
    });

    expect(pr).toEqual({ number: 12, url: 'https://github.com/acme/web-app/pull/12' });
  });

  it('lists repositories available for installation', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ token: 'inst-token', expires_at: '2099-01-01T00:00:00Z' }))
      .mockResolvedValueOnce(
        jsonResponse({
          repositories: [
            { id: 1, owner: { login: 'acme' }, name: 'frontend', default_branch: 'main' },
            { id: 2, owner: { login: 'acme' }, name: 'backend', default_branch: 'master' }
          ]
        })
      );

    const client = createGithubClient({
      fetchFn,
      createAppJwtFn: () => 'app-jwt',
      config: {
        appId: 123,
        webhookSecret: 'whsec',
        privateKey: '-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----'
      }
    });

    const repositories = await client.listInstallationRepositories({
      installationId: 88
    });

    expect(repositories).toEqual([
      { id: 1, owner: 'acme', name: 'frontend', defaultBranch: 'main' },
      { id: 2, owner: 'acme', name: 'backend', defaultBranch: 'master' }
    ]);

    expect(fetchFn).toHaveBeenNthCalledWith(
      1,
      'https://api.github.com/app/installations/88/access_tokens',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer app-jwt'
        })
      })
    );
    expect(fetchFn).toHaveBeenNthCalledWith(
      2,
      'https://api.github.com/installation/repositories',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer inst-token'
        })
      })
    );
  });
});
