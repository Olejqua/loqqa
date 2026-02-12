import type { PrismaClient } from '@prisma/client';

import type { GithubClient, GithubRepositoryRef } from './client';

type ExportDeps = {
  githubClient: GithubClient;
  prismaClient: Pick<PrismaClient, 'translation' | 'pullRequest'>;
  now?: () => Date;
};

type ExportInput = {
  projectId: string;
  repository: GithubRepositoryRef;
  baseBranch: string;
};

function formatTimestamp(input: Date): string {
  const year = input.getUTCFullYear();
  const month = String(input.getUTCMonth() + 1).padStart(2, '0');
  const day = String(input.getUTCDate()).padStart(2, '0');
  const hours = String(input.getUTCHours()).padStart(2, '0');
  const minutes = String(input.getUTCMinutes()).padStart(2, '0');
  const seconds = String(input.getUTCSeconds()).padStart(2, '0');
  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

function setNestedValue(target: Record<string, unknown>, path: string, value: string) {
  const parts = path.split('.');
  let current: Record<string, unknown> = target;

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (!part) continue;

    if (index === parts.length - 1) {
      current[part] = value;
      return;
    }

    if (!current[part] || typeof current[part] !== 'object' || Array.isArray(current[part])) {
      current[part] = {};
    }

    current = current[part] as Record<string, unknown>;
  }
}

export async function exportTranslationsToPullRequest(deps: ExportDeps, input: ExportInput) {
  const now = deps.now ?? (() => new Date());
  const branch = `ai-localiser/${input.projectId}/${formatTimestamp(now())}`;

  const rows = await deps.prismaClient.translation.findMany({
    where: {
      translationKey: {
        projectId: input.projectId
      },
      status: 'approved'
    },
    include: {
      translationKey: {
        select: {
          namespace: true,
          key: true
        }
      }
    }
  });

  const files = new Map<string, Record<string, unknown>>();

  for (const row of rows) {
    if (!row.value) {
      continue;
    }

    const filePath = `messages/${row.translationKey.namespace}.json`;
    const fileContent = files.get(filePath) ?? {};
    setNestedValue(fileContent, row.translationKey.key, row.value);
    files.set(filePath, fileContent);
  }

  await deps.githubClient.createBranch({
    repository: input.repository,
    branch,
    baseBranch: input.baseBranch
  });

  for (const [path, payload] of files.entries()) {
    await deps.githubClient.upsertFile({
      repository: input.repository,
      branch,
      path,
      content: JSON.stringify(payload, null, 2),
      message: `chore(l10n): update ${path}`
    });
  }

  const pr = await deps.githubClient.createPullRequest({
    repository: input.repository,
    headBranch: branch,
    baseBranch: input.baseBranch,
    title: 'chore(l10n): update translations',
    body: 'Automated localization export.'
  });

  await deps.prismaClient.pullRequest.create({
    data: {
      projectId: input.projectId,
      githubPrNumber: pr.number,
      branchName: branch,
      baseBranch: input.baseBranch,
      url: pr.url,
      status: 'open'
    }
  });

  return {
    prNumber: pr.number,
    url: pr.url
  };
}
