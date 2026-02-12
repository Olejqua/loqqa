import { createGithubClient } from '@/lib/github/client';
import { exportTranslationsToPullRequest } from '@/lib/github/export-pr';
import { prisma } from '@/lib/db/prisma-client';

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const result = await exportTranslationsToPullRequest(
      {
        githubClient: createGithubClient(),
        prismaClient: prisma
      },
      {
        projectId: body.projectId,
        repository: body.repository,
        baseBranch: body.baseBranch || 'main'
      }
    );

    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error('github sync route failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}
