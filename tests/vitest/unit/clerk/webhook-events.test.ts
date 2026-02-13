import { describe, expect, it, vi } from 'vitest';

import { applyClerkWebhookEvent } from '../../../../src/lib/clerk/webhook-events';

function createPrismaMock() {
  return {
    organization: {
      upsert: vi.fn(async ({ create }) => ({ id: 'org-1', ...create }))
    },
    user: {
      upsert: vi.fn(async ({ create }) => ({ id: 'user-1', ...create })),
      deleteMany: vi.fn(async () => ({ count: 1 }))
    },
    membership: {
      upsert: vi.fn(async ({ create }) => ({ id: 'membership-1', ...create })),
      deleteMany: vi.fn(async () => ({ count: 1 }))
    }
  };
}

describe('applyClerkWebhookEvent', () => {
  it('upserts user on user.created', async () => {
    const prisma = createPrismaMock();

    const result = await applyClerkWebhookEvent(prisma as any, {
      type: 'user.created',
      data: {
        id: 'user_clerk_1',
        first_name: 'John',
        last_name: 'Doe',
        email_addresses: [{ email_address: 'john@example.com' }]
      }
    });

    expect(result.handled).toBe(true);
    expect(prisma.user.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clerkUserId: 'user_clerk_1' },
        create: expect.objectContaining({
          clerkUserId: 'user_clerk_1',
          email: 'john@example.com',
          displayName: 'John Doe'
        })
      })
    );
  });

  it('upserts organization and membership on organizationMembership.created', async () => {
    const prisma = createPrismaMock();

    const result = await applyClerkWebhookEvent(prisma as any, {
      type: 'organizationMembership.created',
      data: {
        role: 'org:reviewer',
        organization: {
          id: 'org_clerk_1',
          slug: 'acme',
          name: 'Acme Inc'
        },
        public_user_data: {
          user_id: 'user_clerk_1'
        }
      }
    });

    expect(result.handled).toBe(true);
    expect(prisma.organization.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.membership.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.membership.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId_userId: {
            organizationId: 'org-1',
            userId: 'user-1'
          }
        },
        create: {
          organizationId: 'org-1',
          userId: 'user-1',
          role: 'reviewer'
        },
        update: {
          role: 'reviewer'
        }
      })
    );
  });

  it('returns handled false for unknown event types', async () => {
    const prisma = createPrismaMock();

    const result = await applyClerkWebhookEvent(prisma as any, {
      type: 'session.created',
      data: {}
    });

    expect(result.handled).toBe(false);
    expect(prisma.user.upsert).not.toHaveBeenCalled();
    expect(prisma.membership.upsert).not.toHaveBeenCalled();
  });
});
