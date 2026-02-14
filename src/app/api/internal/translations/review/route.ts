import { prisma } from '@/lib/db/prisma-client';
import { resolveReviewerActorContextForProject } from '@/lib/auth/reviewer-membership';

type DraftTranslationRow = {
  id: string;
  language: string;
  value: string | null;
  status: 'ai_draft';
  translationKey: {
    namespace: string;
    key: string;
    sourceText: string;
  };
};

type Deps = {
  listDraftTranslations: (input: {
    projectId: string;
    language: string;
    search: string;
    page: number;
    pageSize: number;
  }) => Promise<{ items: DraftTranslationRow[]; hasMore: boolean }>;
  updateDraftTranslation: (input: {
    translationId: string;
    value: string;
  }) => Promise<{ id: string; value: string; previousValue: string; projectId: string } | null>;
  createAuditEvent: (input: {
    projectId: string;
    action: string;
    targetType: string;
    targetId: string;
    actorUserId?: string | null;
    payload?: unknown;
  }) => Promise<void>;
  resolveReviewerActorContext: (projectId: string) => Promise<{
    reviewedByMembershipId: string | null;
    actorUserId: string | null;
  }>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function listDraftTranslations(input: {
  projectId: string;
  language: string;
  search: string;
  page: number;
  pageSize: number;
}): Promise<{ items: DraftTranslationRow[]; hasMore: boolean }> {
  const whereSearch =
    input.search.length > 0
      ? {
          OR: [
            { value: { contains: input.search, mode: 'insensitive' as const } },
            { translationKey: { key: { contains: input.search, mode: 'insensitive' as const } } },
            {
              translationKey: {
                namespace: { contains: input.search, mode: 'insensitive' as const }
              }
            },
            {
              translationKey: {
                sourceText: { contains: input.search, mode: 'insensitive' as const }
              }
            }
          ]
        }
      : {};

  const rows = await prisma.translation.findMany({
    where: {
      language: input.language,
      status: 'ai_draft',
      translationKey: {
        projectId: input.projectId
      },
      ...whereSearch
    },
    select: {
      id: true,
      language: true,
      value: true,
      status: true,
      translationKey: {
        select: {
          namespace: true,
          key: true,
          sourceText: true
        }
      }
    },
    orderBy: [{ updatedAt: 'desc' }],
    skip: (input.page - 1) * input.pageSize,
    take: input.pageSize + 1
  });

  const hasMore = rows.length > input.pageSize;
  const items = (hasMore ? rows.slice(0, input.pageSize) : rows) as DraftTranslationRow[];

  return {
    items,
    hasMore
  };
}

const defaultDeps: Deps = {
  listDraftTranslations,
  updateDraftTranslation: async (input) => {
    try {
      const previous = await prisma.translation.findUnique({
        where: { id: input.translationId },
        select: {
          value: true,
          translationKey: {
            select: {
              projectId: true
            }
          }
        }
      });

      const updated = await prisma.translation.update({
        where: {
          id: input.translationId
        },
        data: {
          value: input.value
        },
        select: {
          id: true,
          value: true
        }
      });
      return {
        id: updated.id,
        value: updated.value ?? '',
        previousValue: previous?.value ?? '',
        projectId: previous?.translationKey.projectId ?? ''
      };
    } catch {
      return null;
    }
  },
  createAuditEvent: async (input) => {
    const project = await prisma.project.findUnique({
      where: {
        id: input.projectId
      },
      select: {
        organizationId: true
      }
    });
    if (!project) {
      return;
    }

    await prisma.auditEvent.create({
      data: {
        organizationId: project.organizationId,
        projectId: input.projectId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        actorUserId: input.actorUserId ?? null,
        payload: input.payload as never
      }
    });
  },
  resolveReviewerActorContext: resolveReviewerActorContextForProject
};

export async function handleTranslationReviewList(request: Request, deps: Deps = defaultDeps) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');
  const language = url.searchParams.get('language');
  const search = (url.searchParams.get('q') ?? '').trim();
  const pageRaw = url.searchParams.get('page') ?? '1';
  const pageSizeRaw = url.searchParams.get('pageSize') ?? '20';
  const page = Math.max(1, Number.parseInt(pageRaw, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(pageSizeRaw, 10) || 20));

  if (!isNonEmptyString(projectId)) {
    return Response.json({ ok: false, error: 'invalid_project_id' }, { status: 400 });
  }

  if (!isNonEmptyString(language)) {
    return Response.json({ ok: false, error: 'invalid_language' }, { status: 400 });
  }

  const result = await deps.listDraftTranslations({
    projectId: projectId.trim(),
    language: language.trim(),
    search,
    page,
    pageSize
  });

  return Response.json({
    ok: true,
    items: result.items.map((row) => ({
      id: row.id,
      language: row.language,
      value: row.value ?? '',
      status: row.status,
      namespace: row.translationKey.namespace,
      key: row.translationKey.key,
      sourceText: row.translationKey.sourceText
    })),
    page,
    pageSize,
    hasMore: result.hasMore
  });
}

export async function GET(request: Request) {
  return handleTranslationReviewList(request);
}

export async function handleTranslationReviewUpdate(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const translationId = payload?.translationId;
  const value = payload?.value;

  if (!isNonEmptyString(translationId) || typeof value !== 'string') {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const updated = await deps.updateDraftTranslation({
    translationId: translationId.trim(),
    value
  });

  if (!updated) {
    return Response.json({ ok: false, error: 'translation_not_found' }, { status: 404 });
  }

  if (typeof updated.projectId === 'string' && updated.projectId.length > 0) {
    const actorContext = await deps.resolveReviewerActorContext(updated.projectId);
    await deps.createAuditEvent({
      projectId: updated.projectId,
      action: 'translation.draft_updated',
      targetType: 'translation',
      targetId: updated.id,
      actorUserId: actorContext.actorUserId,
      payload: {
        previousValue: updated.previousValue ?? '',
        value: updated.value
      }
    });
  }

  return Response.json({
    ok: true,
    id: updated.id,
    value: updated.value
  });
}

export async function PATCH(request: Request) {
  return handleTranslationReviewUpdate(request);
}
