import { auth } from '@clerk/nextjs/server';
import type { PrismaClient } from '@prisma/client';

import { prisma } from '@/lib/db/prisma-client';

export type ProjectOwnerAccess = {
  projectId: string;
  organizationId: string;
  billingMode: 'managed' | 'byok';
  actorUserId: string;
};

export type ProjectOwnerAccessResult =
  | {
      ok: true;
      access: ProjectOwnerAccess;
    }
  | {
      ok: false;
      error: 'project_not_found' | 'forbidden';
    };

type ResolverDeps = {
  prismaClient?: Pick<PrismaClient, 'project' | 'membership'>;
  getClerkUserId?: () => Promise<string | null>;
};

export async function resolveProjectOwnerAccess(
  projectId: string,
  deps: ResolverDeps = {}
): Promise<ProjectOwnerAccessResult> {
  const prismaClient = deps.prismaClient ?? prisma;
  const getClerkUserId =
    deps.getClerkUserId ??
    (async () => {
      const result = await auth();
      return result.userId;
    });

  const project = await prismaClient.project.findUnique({
    where: {
      id: projectId
    },
    select: {
      id: true,
      organizationId: true,
      billingMode: true
    }
  });

  if (!project) {
    return {
      ok: false,
      error: 'project_not_found'
    };
  }

  const userId = await getClerkUserId();
  if (!userId) {
    return {
      ok: false,
      error: 'forbidden'
    };
  }

  const membership = await prismaClient.membership.findFirst({
    where: {
      organizationId: project.organizationId,
      role: 'owner',
      user: {
        clerkUserId: userId
      }
    },
    select: {
      userId: true
    }
  });

  if (!membership) {
    return {
      ok: false,
      error: 'forbidden'
    };
  }

  return {
    ok: true,
    access: {
      projectId: project.id,
      organizationId: project.organizationId,
      billingMode: project.billingMode,
      actorUserId: membership.userId
    }
  };
}
