import { prisma } from '@/lib/db/prisma-client';
import { resolveReviewerActorContextForProject } from '@/lib/auth/reviewer-membership';

type Deps = {
  getProjectIdForTranslation: (translationId: string) => Promise<string | null>;
  resolveReviewerActorContext: (projectId: string) => Promise<{
    reviewedByMembershipId: string | null;
    actorUserId: string | null;
  }>;
  approveTranslation: (input: {
    translationId: string;
    reviewedByMembershipId?: string | null;
  }) => Promise<{ id: string; status: string } | null>;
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

async function approveTranslation(input: {
  translationId: string;
  reviewedByMembershipId?: string | null;
}): Promise<{ id: string; status: string } | null> {
  try {
    const updated = await prisma.translation.update({
      where: {
        id: input.translationId
      },
      data: {
        status: 'approved',
        reviewedByMembershipId: input.reviewedByMembershipId ?? null
      },
      select: {
        id: true,
        status: true
      }
    });

    return {
      id: updated.id,
      status: updated.status
    };
  } catch {
    return null;
  }
}

async function getProjectIdForTranslation(translationId: string): Promise<string | null> {
  const row = await prisma.translation.findUnique({
    where: {
      id: translationId
    },
    select: {
      translationKey: {
        select: {
          projectId: true
        }
      }
    }
  });

  return row?.translationKey.projectId ?? null;
}

const defaultDeps: Deps = {
  getProjectIdForTranslation,
  resolveReviewerActorContext: resolveReviewerActorContextForProject,
  approveTranslation,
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

export async function handleTranslationReviewApprove(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const translationId = payload?.translationId;
  const reviewedByMembershipId = payload?.reviewedByMembershipId;

  if (
    !isNonEmptyString(translationId) ||
    (reviewedByMembershipId !== undefined &&
      reviewedByMembershipId !== null &&
      !isNonEmptyString(reviewedByMembershipId))
  ) {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const normalizedTranslationId = translationId.trim();
  const requestedReviewerMembershipId = isNonEmptyString(reviewedByMembershipId)
    ? reviewedByMembershipId.trim()
    : null;
  const projectId = await deps.getProjectIdForTranslation(normalizedTranslationId);
  const actorContext = projectId
    ? await deps.resolveReviewerActorContext(projectId)
    : { reviewedByMembershipId: null, actorUserId: null };
  const resolvedReviewerMembershipId = requestedReviewerMembershipId ?? actorContext.reviewedByMembershipId;

  const updated = await deps.approveTranslation({
    translationId: normalizedTranslationId,
    reviewedByMembershipId: resolvedReviewerMembershipId
  });

  if (!updated) {
    return Response.json({ ok: false, error: 'translation_not_found' }, { status: 404 });
  }

  if (projectId) {
    await deps.createAuditEvent({
      projectId,
      action: 'translation.approved',
      targetType: 'translation',
      targetId: updated.id,
      actorUserId: actorContext.actorUserId,
      payload: {
        reviewedByMembershipId: resolvedReviewerMembershipId
      }
    });
  }

  return Response.json({
    ok: true,
    id: updated.id,
    status: updated.status
  });
}

export async function POST(request: Request) {
  return handleTranslationReviewApprove(request);
}
