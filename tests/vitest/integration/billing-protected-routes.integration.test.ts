import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

import { createPrismaClient } from '@/lib/db/prisma-client';
import { resolveProjectOwnerAccess } from '@/lib/auth/project-owner-authorization';
import { handleProjectBillingModeUpdate } from '@/app/api/internal/ai/billing-mode/route';
import { handleAiProviderKeysUpsert } from '@/app/api/internal/ai/provider-keys/route';
import { encryptSecret } from '@/lib/security/encryption';

const shouldRunContainerTests = process.env.RUN_CONTAINER_TESTS === '1';
const execFileAsync = promisify(execFile);

describe('billing protected routes integration', () => {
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

  (shouldRunContainerTests ? it : it.skip)('rejects reviewer access for billing mode update', async () => {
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
        slug: 'protected-routes-org-1',
        name: 'Protected Routes Org 1'
      }
    });

    const project = await prisma.project.create({
      data: {
        organizationId: organization.id,
        name: 'Protected Routes Project 1',
        slug: 'protected-routes-project-1',
        baseLocale: 'en',
        billingMode: 'managed'
      }
    });

    const reviewer = await prisma.user.create({
      data: {
        clerkUserId: 'clerk-reviewer-billing-1',
        email: 'reviewer-billing-1@example.com'
      }
    });

    await prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: reviewer.id,
        role: 'reviewer'
      }
    });

    const request = new Request('http://localhost/api/internal/ai/billing-mode', {
      method: 'PATCH',
      body: JSON.stringify({
        projectId: project.id,
        billingMode: 'byok'
      })
    });

    const response = await handleProjectBillingModeUpdate(request, {
      resolveOwnerAccess: (projectId) =>
        resolveProjectOwnerAccess(projectId, {
          prismaClient: prisma,
          getClerkUserId: async () => 'clerk-reviewer-billing-1'
        }),
      updateProjectBillingMode: async (input) => {
        const row = await prisma!.project.update({
          where: { id: input.projectId },
          data: { billingMode: input.billingMode },
          select: { id: true, billingMode: true }
        });
        return {
          id: row.id,
          billingMode: row.billingMode
        };
      },
      createAuditEvent: async (input) => {
        await prisma!.auditEvent.create({
          data: {
            organizationId: input.organizationId,
            projectId: input.projectId,
            actorUserId: input.actorUserId,
            action: input.action,
            targetType: input.targetType,
            targetId: input.targetId,
            payload: input.payload as never
          }
        });
      },
      createBillingEntry: async (input) => {
        await prisma!.billingLedger.create({
          data: {
            organizationId: input.organizationId,
            projectId: input.projectId,
            mode: input.mode,
            provider: input.provider,
            model: input.model,
            units: input.units,
            amountUsd: input.amountUsd,
            metadata: input.metadata
          }
        });
      }
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'forbidden' });

    const projectAfter = await prisma.project.findUnique({
      where: { id: project.id },
      select: { billingMode: true }
    });
    const auditCount = await prisma.auditEvent.count({ where: { projectId: project.id } });
    const ledgerCount = await prisma.billingLedger.count({ where: { projectId: project.id } });

    expect(projectAfter?.billingMode).toBe('managed');
    expect(auditCount).toBe(0);
    expect(ledgerCount).toBe(0);
  });

  (shouldRunContainerTests ? it : it.skip)('allows owner for byok upsert and persists side effects', async () => {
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
        slug: 'protected-routes-org-2',
        name: 'Protected Routes Org 2'
      }
    });

    const project = await prisma.project.create({
      data: {
        organizationId: organization.id,
        name: 'Protected Routes Project 2',
        slug: 'protected-routes-project-2',
        baseLocale: 'en',
        billingMode: 'byok'
      }
    });

    const owner = await prisma.user.create({
      data: {
        clerkUserId: 'clerk-owner-billing-1',
        email: 'owner-billing-1@example.com'
      }
    });

    await prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: owner.id,
        role: 'owner'
      }
    });

    const request = new Request('http://localhost/api/internal/ai/provider-keys', {
      method: 'POST',
      body: JSON.stringify({
        projectId: project.id,
        provider: 'google',
        apiKey: 'test-google-key-1234'
      })
    });

    const response = await handleAiProviderKeysUpsert(request, {
      resolveOwnerAccess: (projectId) =>
        resolveProjectOwnerAccess(projectId, {
          prismaClient: prisma,
          getClerkUserId: async () => 'clerk-owner-billing-1'
        }),
      listByokSecrets: async () => [],
      upsertByokSecret: async (input) => {
        await prisma!.byokSecret.upsert({
          where: {
            organizationId_provider: {
              organizationId: input.organizationId,
              provider: input.provider
            }
          },
          create: {
            organizationId: input.organizationId,
            provider: input.provider,
            encryptedKey: input.encryptedKey,
            keyLastFour: input.keyLastFour
          },
          update: {
            encryptedKey: input.encryptedKey,
            keyLastFour: input.keyLastFour
          }
        });
      },
      deleteByokSecret: async () => false,
      createAuditEvent: async (input) => {
        await prisma!.auditEvent.create({
          data: {
            organizationId: input.organizationId,
            projectId: input.projectId,
            actorUserId: input.actorUserId,
            action: input.action,
            targetType: input.targetType,
            targetId: input.targetId,
            payload: input.payload as never
          }
        });
      },
      createBillingEntry: async (input) => {
        await prisma!.billingLedger.create({
          data: {
            organizationId: input.organizationId,
            projectId: input.projectId,
            mode: input.mode,
            provider: input.provider,
            model: input.model,
            units: input.units,
            amountUsd: input.amountUsd,
            metadata: input.metadata
          }
        });
      },
      encrypt: encryptSecret,
      encryptionKey: '12345678901234567890123456789012'
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      provider: 'google',
      keyLastFour: '1234'
    });

    const secret = await prisma.byokSecret.findUnique({
      where: {
        organizationId_provider: {
          organizationId: organization.id,
          provider: 'google'
        }
      }
    });

    const audit = await prisma.auditEvent.findFirst({
      where: {
        projectId: project.id,
        action: 'ai.byok_key_upserted'
      }
    });

    const ledger = await prisma.billingLedger.findFirst({
      where: {
        projectId: project.id,
        model: 'byok_key_upsert'
      }
    });

    expect(secret?.keyLastFour).toBe('1234');
    expect(secret?.encryptedKey.startsWith('enc:v1:')).toBe(true);
    expect(audit?.actorUserId).toBe(owner.id);
    expect(ledger?.provider).toBe('google');
    expect(ledger?.mode).toBe('byok');
  });
});
