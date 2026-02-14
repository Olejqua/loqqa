import { prisma } from '@/lib/db/prisma-client';

type HistoryItem = {
  id: string;
  action: string;
  createdAt: Date;
  payload: unknown;
};

type Deps = {
  getHistory: (translationId: string) => Promise<HistoryItem[]>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const defaultDeps: Deps = {
  getHistory: async (translationId) => {
    return prisma.auditEvent.findMany({
      where: {
        targetType: 'translation',
        targetId: translationId
      },
      select: {
        id: true,
        action: true,
        createdAt: true,
        payload: true
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: 30
    });
  }
};

export async function handleTranslationReviewHistory(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const translationId = url.searchParams.get('translationId');

  if (!isNonEmptyString(translationId)) {
    return Response.json({ ok: false, error: 'invalid_translation_id' }, { status: 400 });
  }

  const items = await deps.getHistory(translationId.trim());
  return Response.json({
    ok: true,
    items: items.map((item) => ({
      id: item.id,
      action: item.action,
      createdAt: item.createdAt.toISOString(),
      payload: item.payload
    }))
  });
}

export async function GET(request: Request) {
  return handleTranslationReviewHistory(request);
}
