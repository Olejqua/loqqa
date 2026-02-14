import { prisma } from '@/lib/db/prisma-client';
import { resolveReviewerActorContextForProject } from '@/lib/auth/reviewer-membership';

type ReviewBatchAction = 'approve' | 'reject';

type Deps = {
  resolveReviewerActorContext: (projectId: string) => Promise<{
    reviewedByMembershipId: string | null;
    actorUserId: string | null;
  }>;
  applyBatchAction: (input: {
    translationIds: string[];
    action: ReviewBatchAction;
    reviewedByMembershipId?: string | null;
  }) => Promise<number>;
  createAuditEvent: (input: {
    projectId: string;
    action: string;
    targetType: string;
    targetId: string;
    actorUserId?: string | null;
    payload?: unknown;
  }) => Promise<void>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidAction(value: unknown): value is ReviewBatchAction {
  return value === 'approve' || value === 'reject';
}

const defaultDeps: Deps = {
  resolveReviewerActorContext: resolveReviewerActorContextForProject,
  applyBatchAction: async (input) => {
    const result = await prisma.translation.updateMany({
      where: {
        id: {
          in: input.translationIds
        }
      },
      data: {
        status: input.action === 'approve' ? 'approved' : 'reviewed',
        reviewedByMembershipId: input.reviewedByMembershipId ?? null
      }
    });
    return result.count;
  },
  createAuditEvent: async (input) => {
    const project = await prisma.project.findUnique({
      where: { id: input.projectId },
      select: { organizationId: true }
    });
    if (!project) return;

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
  }
};

export async function handleTranslationReviewBatch(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const projectId = payload?.projectId;
  const translationIds = payload?.translationIds;
  const action = payload?.action;

  if (!isNonEmptyString(projectId)) {
    return Response.json({ ok: false, error: 'invalid_project_id' }, { status: 400 });
  }

  if (!Array.isArray(translationIds) || translationIds.length === 0) {
    return Response.json({ ok: false, error: 'invalid_translation_ids' }, { status: 400 });
  }

  if (!isValidAction(action)) {
    return Response.json({ ok: false, error: 'invalid_action' }, { status: 400 });
  }

  const normalizedIds = translationIds.filter(isNonEmptyString).map((id) => id.trim());
  if (normalizedIds.length === 0) {
    return Response.json({ ok: false, error: 'invalid_translation_ids' }, { status: 400 });
  }

  const normalizedProjectId = projectId.trim();
  const actorContext = await deps.resolveReviewerActorContext(normalizedProjectId);
  const updatedCount = await deps.applyBatchAction({
    translationIds: normalizedIds,
    action,
    reviewedByMembershipId: actorContext.reviewedByMembershipId
  });
  await deps.createAuditEvent({
    projectId: normalizedProjectId,
    action: 'translation.batch_reviewed',
    targetType: 'translation_batch',
    targetId: `${action}:${Date.now()}`,
    actorUserId: actorContext.actorUserId,
    payload: {
      action,
      translationIds: normalizedIds,
      updatedCount
    }
  });

  return Response.json({
    ok: true,
    action,
    updatedCount
  });
}

export async function POST(request: Request) {
  return handleTranslationReviewBatch(request);
}
