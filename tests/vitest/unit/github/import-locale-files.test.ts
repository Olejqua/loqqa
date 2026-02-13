import { describe, expect, it, vi } from 'vitest';

import { importLocaleFilesFromPush, matchesLocalePathPattern } from '../../../../src/lib/github/import-locale-files';

function createPrismaMock() {
  return {
    translationKey: {
      upsert: vi.fn(async ({ create }) => create)
    }
  };
}

describe('matchesLocalePathPattern', () => {
  it('matches json files in nested locale folder for glob-like pattern', () => {
    expect(matchesLocalePathPattern('messages/en/common.json', 'messages/**/*.json')).toBe(true);
    expect(matchesLocalePathPattern('messages/en/common.ts', 'messages/**/*.json')).toBe(false);
    expect(matchesLocalePathPattern('README.md', 'messages/**/*.json')).toBe(false);
  });
});

describe('importLocaleFilesFromPush', () => {
  it('imports only matching locale json files and upserts flattened keys', async () => {
    const prisma = createPrismaMock();
    const githubClient = {
      listChangedFiles: vi.fn(async () => ['messages/en/common.json', 'README.md']),
      getFileContent: vi.fn(async () => JSON.stringify({ common: { hello: 'Hello' } }))
    };

    const result = await importLocaleFilesFromPush(
      {
        githubClient: githubClient as any,
        prismaClient: prisma as any
      },
      {
        projectId: 'project-1',
        localePathPattern: 'messages/**/*.json',
        repository: {
          owner: 'acme',
          name: 'web-app'
        },
        beforeSha: 'before',
        afterSha: 'after'
      }
    );

    expect(result.importedFiles).toBe(1);
    expect(result.importedKeys).toBe(1);
    expect(githubClient.getFileContent).toHaveBeenCalledTimes(1);
    expect(prisma.translationKey.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId_namespace_key: {
            projectId: 'project-1',
            namespace: 'en/common',
            key: 'common.hello'
          }
        }
      })
    );
  });
});
