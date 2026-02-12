import type { PrismaClient } from '@prisma/client';

import { mapClerkRoleToProjectRole } from '../auth/auth-adapter';

type PrismaLike = Pick<
  PrismaClient,
  'organization' | 'user' | 'membership'
>;

type ClerkWebhookEvent = {
  type: string;
  data: any;
};

function getPrimaryEmail(data: any): string {
  const firstEmail = data?.email_addresses?.[0]?.email_address;
  return firstEmail || `${data?.id || 'unknown'}@clerk.local`;
}

function getDisplayName(data: any): string | null {
  const firstName = data?.first_name?.trim() || '';
  const lastName = data?.last_name?.trim() || '';
  const fullName = `${firstName} ${lastName}`.trim();
  return fullName.length > 0 ? fullName : null;
}

function normalizeOrganizationSlug(organization: any): string | null {
  if (typeof organization?.slug === 'string' && organization.slug.trim().length > 0) {
    return organization.slug.trim();
  }

  if (typeof organization?.id === 'string' && organization.id.trim().length > 0) {
    return `clerk-${organization.id}`;
  }

  return null;
}

function mapRole(role: string): 'owner' | 'translator' | 'reviewer' {
  try {
    return mapClerkRoleToProjectRole(role);
  } catch {
    return 'translator';
  }
}

async function upsertUser(prisma: PrismaLike, data: any) {
  return prisma.user.upsert({
    where: {
      clerkUserId: data.id
    },
    create: {
      clerkUserId: data.id,
      email: getPrimaryEmail(data),
      displayName: getDisplayName(data)
    },
    update: {
      email: getPrimaryEmail(data),
      displayName: getDisplayName(data)
    }
  });
}

async function upsertMembership(prisma: PrismaLike, data: any) {
  const slug = normalizeOrganizationSlug(data.organization);
  const clerkUserId = data?.public_user_data?.user_id;

  if (!slug || !clerkUserId) {
    return;
  }

  const organization = await prisma.organization.upsert({
    where: {
      slug
    },
    create: {
      slug,
      name: data.organization.name || slug
    },
    update: {
      name: data.organization.name || slug
    }
  });

  const user = await prisma.user.upsert({
    where: {
      clerkUserId
    },
    create: {
      clerkUserId,
      email: `${clerkUserId}@clerk.local`
    },
    update: {}
  });

  const role = mapRole(data.role);

  await prisma.membership.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: user.id
      }
    },
    create: {
      organizationId: organization.id,
      userId: user.id,
      role
    },
    update: {
      role
    }
  });
}

async function deleteMembership(prisma: PrismaLike, data: any) {
  const slug = normalizeOrganizationSlug(data.organization);
  const clerkUserId = data?.public_user_data?.user_id;

  if (!slug || !clerkUserId) {
    return;
  }

  const user = await prisma.user.upsert({
    where: {
      clerkUserId
    },
    create: {
      clerkUserId,
      email: `${clerkUserId}@clerk.local`
    },
    update: {}
  });

  const organization = await prisma.organization.upsert({
    where: {
      slug
    },
    create: {
      slug,
      name: data.organization.name || slug
    },
    update: {
      name: data.organization.name || slug
    }
  });

  await prisma.membership.deleteMany({
    where: {
      organizationId: organization.id,
      userId: user.id
    }
  });
}

export async function applyClerkWebhookEvent(prisma: PrismaLike, event: ClerkWebhookEvent) {
  switch (event?.type) {
    case 'user.created':
    case 'user.updated':
      await upsertUser(prisma, event.data);
      return { handled: true };

    case 'user.deleted':
      await prisma.user.deleteMany({
        where: {
          clerkUserId: event?.data?.id
        }
      });
      return { handled: true };

    case 'organizationMembership.created':
    case 'organizationMembership.updated':
      await upsertMembership(prisma, event.data);
      return { handled: true };

    case 'organizationMembership.deleted':
      await deleteMembership(prisma, event.data);
      return { handled: true };

    default:
      return { handled: false };
  }
}
