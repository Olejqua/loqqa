import type { PrismaClient } from '@prisma/client';

import type { GithubClient, GithubRepositoryRef } from './client';
import { flattenLocaleJson } from '@/lib/localization/json-flatten';

type ImportDeps = {
  githubClient: GithubClient;
  prismaClient: Pick<PrismaClient, 'translationKey'>;
};

type ImportInput = {
  projectId: string;
  localePathPattern: string;
  repository: GithubRepositoryRef;
  beforeSha: string;
  afterSha: string;
};

function parsePattern(pattern: string) {
  if (pattern.endsWith('**/*.json')) {
    return {
      mode: 'prefix' as const,
      prefix: pattern.slice(0, -'**/*.json'.length)
    };
  }

  return {
    mode: 'exact' as const,
    value: pattern
  };
}

export function matchesLocalePathPattern(path: string, pattern: string): boolean {
  const parsed = parsePattern(pattern);

  if (parsed.mode === 'prefix') {
    return path.startsWith(parsed.prefix) && path.endsWith('.json');
  }

  return path === parsed.value;
}

function extractNamespace(path: string): string {
  const withoutExtension = path.replace(/\.json$/i, '');
  return withoutExtension.split('/').slice(1).join('/');
}

export async function importLocaleFilesFromPush(deps: ImportDeps, input: ImportInput) {
  const changedFiles = await deps.githubClient.listChangedFiles({
    repository: input.repository,
    baseSha: input.beforeSha,
    headSha: input.afterSha
  });

  const localeFiles = changedFiles.filter((path) =>
    matchesLocalePathPattern(path, input.localePathPattern)
  );

  let importedKeys = 0;

  for (const path of localeFiles) {
    const content = await deps.githubClient.getFileContent({
      repository: input.repository,
      path,
      ref: input.afterSha
    });

    const namespace = extractNamespace(path);
    const rows = flattenLocaleJson(content, namespace);

    for (const row of rows) {
      await deps.prismaClient.translationKey.upsert({
        where: {
          projectId_namespace_key: {
            projectId: input.projectId,
            namespace: row.namespace,
            key: row.key
          }
        },
        create: {
          projectId: input.projectId,
          namespace: row.namespace,
          key: row.key,
          sourceText: row.sourceText,
          sourceLocale: namespace.split('/')[0] || 'en',
          checksum: row.checksum
        },
        update: {
          sourceText: row.sourceText,
          checksum: row.checksum
        }
      });
      importedKeys += 1;
    }
  }

  return {
    importedFiles: localeFiles.length,
    importedKeys
  };
}
