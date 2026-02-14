import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findProject, findMembership, authMock } = vi.hoisted(() => ({
  findProject: vi.fn(),
  findMembership: vi.fn(),
  authMock: vi.fn()
}));

vi.mock('@clerk/nextjs/server', () => ({
  auth: authMock
}));

vi.mock('@/lib/db/prisma-client', () => ({
  prisma: {
    project: {
      findUnique: findProject
    },
    membership: {
      findFirst: findMembership
    }
  }
}));

import { resolveProjectOwnerAccess } from '@/lib/auth/project-owner-authorization';

describe('resolveProjectOwnerAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns project_not_found when project does not exist', async () => {
    findProject.mockResolvedValue(null);

    const result = await resolveProjectOwnerAccess('project-1');

    expect(result).toEqual({
      ok: false,
      error: 'project_not_found'
    });
    expect(authMock).not.toHaveBeenCalled();
  });

  it('returns forbidden when user is not authenticated', async () => {
    findProject.mockResolvedValue({
      id: 'project-1',
      organizationId: 'org-1',
      billingMode: 'managed'
    });
    authMock.mockResolvedValue({ userId: null });

    const result = await resolveProjectOwnerAccess('project-1');

    expect(result).toEqual({
      ok: false,
      error: 'forbidden'
    });
  });

  it('returns forbidden when membership is not owner', async () => {
    findProject.mockResolvedValue({
      id: 'project-1',
      organizationId: 'org-1',
      billingMode: 'managed'
    });
    authMock.mockResolvedValue({ userId: 'clerk-user-1' });
    findMembership.mockResolvedValue(null);

    const result = await resolveProjectOwnerAccess('project-1');

    expect(result).toEqual({
      ok: false,
      error: 'forbidden'
    });
    expect(findMembership).toHaveBeenCalledWith({
      where: {
        organizationId: 'org-1',
        role: 'owner',
        user: {
          clerkUserId: 'clerk-user-1'
        }
      },
      select: {
        userId: true
      }
    });
  });

  it('returns access context when owner membership exists', async () => {
    findProject.mockResolvedValue({
      id: 'project-1',
      organizationId: 'org-1',
      billingMode: 'byok'
    });
    authMock.mockResolvedValue({ userId: 'clerk-user-1' });
    findMembership.mockResolvedValue({
      userId: 'user-1'
    });

    const result = await resolveProjectOwnerAccess('project-1');

    expect(result).toEqual({
      ok: true,
      access: {
        projectId: 'project-1',
        organizationId: 'org-1',
        billingMode: 'byok',
        actorUserId: 'user-1'
      }
    });
  });
});
