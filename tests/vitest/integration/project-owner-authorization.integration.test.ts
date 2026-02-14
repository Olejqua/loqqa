import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

import { createPrismaClient } from '@/lib/db/prisma-client';
import { resolveProjectOwnerAccess } from '@/lib/auth/project-owner-authorization';

const shouldRunContainerTests = process.env.RUN_CONTAINER_TESTS === '1';
const execFileAsync = promisify(execFile);

describe('project owner authorization integration', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let prisma: ReturnType<typeof createPrismaClient> | undefined;

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
    if (container) {
      await container.stop();
    }
  });

  (shouldRunContainerTests ? it : it.skip)(
    'allows owner membership and rejects non-owner membership',
    async () => {
      container = await new PostgreSqlContainer('postgres:16-alpine')
        .withDatabase('loqqaai')
        .withUsername('postgres')
        .withPassword('postgres')
        .start();

      const testDbUrl = container.getConnectionUri();
      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      await execFileAsync('pnpm', ['exec', 'prisma', 'db', 'push', '--skip-generate'], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: testDbUrl,
          DIRECT_URL: testDbUrl
        }
      });

      prisma = createPrismaClient();

      const organization = await prisma.organization.create({
        data: {
          slug: 'owner-access-org',
          name: 'Owner Access Org'
        }
      });

      const project = await prisma.project.create({
        data: {
          organizationId: organization.id,
          name: 'Owner Access Project',
          slug: 'owner-access-project',
          baseLocale: 'en',
          billingMode: 'managed'
        }
      });

      const ownerUser = await prisma.user.create({
        data: {
          clerkUserId: 'clerk-owner-1',
          email: 'owner@example.com'
        }
      });

      const reviewerUser = await prisma.user.create({
        data: {
          clerkUserId: 'clerk-reviewer-1',
          email: 'reviewer@example.com'
        }
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: ownerUser.id,
          role: 'owner'
        }
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: reviewerUser.id,
          role: 'reviewer'
        }
      });

      const ownerResult = await resolveProjectOwnerAccess(project.id, {
        prismaClient: prisma,
        getClerkUserId: async () => 'clerk-owner-1'
      });

      const reviewerResult = await resolveProjectOwnerAccess(project.id, {
        prismaClient: prisma,
        getClerkUserId: async () => 'clerk-reviewer-1'
      });

      expect(ownerResult).toEqual({
        ok: true,
        access: {
          projectId: project.id,
          organizationId: organization.id,
          billingMode: 'managed',
          actorUserId: ownerUser.id
        }
      });

      expect(reviewerResult).toEqual({
        ok: false,
        error: 'forbidden'
      });
    }
  );
});
