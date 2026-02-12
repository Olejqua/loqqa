import { describe, expect, it, vi } from 'vitest';

import { exportTranslationsToPullRequest } from '../../../../src/lib/github/export-pr';

describe('exportTranslationsToPullRequest', () => {
  it('creates branch, commits locale files, and opens pull request', async () => {
    const githubClient = {
      createBranch: vi.fn(async () => {}),
      upsertFile: vi.fn(async () => {}),
      createPullRequest: vi.fn(async () => ({ number: 42, url: 'https://github.com/acme/web-app/pull/42' }))
    };

    const prismaClient = {
      translation: {
        findMany: vi.fn(async () => [
          {
            language: 'fr',
            value: 'Bonjour',
            translationKey: {
              namespace: 'en/common',
              key: 'common.hello'
            }
          }
        ])
      },
      pullRequest: {
        create: vi.fn(async ({ data }) => data)
      }
    };

    const result = await exportTranslationsToPullRequest(
      {
        githubClient: githubClient as any,
        prismaClient: prismaClient as any,
        now: () => new Date('2026-02-12T21:30:00.000Z')
      },
      {
        projectId: 'project-1',
        repository: { owner: 'acme', name: 'web-app' },
        baseBranch: 'main'
      }
    );

    expect(result).toEqual({
      prNumber: 42,
      url: 'https://github.com/acme/web-app/pull/42'
    });

    expect(githubClient.createBranch).toHaveBeenCalledWith(
      expect.objectContaining({
        branch: 'ai-localiser/project-1/20260212213000',
        baseBranch: 'main'
      })
    );

    expect(githubClient.upsertFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'messages/en/common.json'
      })
    );

    expect(githubClient.createPullRequest).toHaveBeenCalledTimes(1);
    expect(prismaClient.pullRequest.create).toHaveBeenCalledTimes(1);
  });
});
