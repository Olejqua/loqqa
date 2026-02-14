import { auth } from '@clerk/nextjs/server';

import { prisma } from '@/lib/db/prisma-client';

export type ReviewerActorContext = {
  reviewedByMembershipId: string | null;
  actorUserId: string | null;
};

export async function resolveReviewerActorContextForProject(
  projectId: string
): Promise<ReviewerActorContext> {
  const { userId } = await auth();
  if (!userId) {
    return {
      reviewedByMembershipId: null,
      actorUserId: null
    };
  }

  const project = await prisma.project.findUnique({
    where: {
      id: projectId
    },
    select: {
      organizationId: true
    }
  });

  if (!project) {
    return {
      reviewedByMembershipId: null,
      actorUserId: null
    };
  }

  const membership = await prisma.membership.findFirst({
    where: {
      organizationId: project.organizationId,
      user: {
        clerkUserId: userId
      }
    },
    select: {
      id: true,
      userId: true
    }
  });

  return {
    reviewedByMembershipId: membership?.id ?? null,
    actorUserId: membership?.userId ?? null
  };
}

export async function resolveReviewerMembershipIdForProject(projectId: string): Promise<string | null> {
  const context = await resolveReviewerActorContextForProject(projectId);
  return context.reviewedByMembershipId;
}
