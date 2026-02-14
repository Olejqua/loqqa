import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

import { createPrismaClient } from '../../../src/lib/db/prisma-client';
import { applyClerkWebhookEvent } from '../../../src/lib/clerk/webhook-events';
import { importLocaleFilesFromPush } from '../../../src/lib/github/import-locale-files';
import { handleAiJobCreate } from '../../../src/app/api/internal/ai/jobs/route';
import { executeAiJob } from '../../../src/lib/ai/jobs/execute-job';
import type { GithubClient } from '../../../src/lib/github/client';

const shouldRunContainerTests = process.env.RUN_CONTAINER_TESTS === '1';
const execFileAsync = promisify(execFile);

describe('postgres container integration', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let prisma: ReturnType<typeof createPrismaClient> | undefined;

  afterAll(async () => {
    if (container) {
      if (prisma) {
        await prisma.$disconnect();
      }
      await container.stop();
    }
  });

  (shouldRunContainerTests ? it : it.skip)(
    'persists organization and project records with prisma',
    async () => {
      container = await new PostgreSqlContainer('postgres:16-alpine')
        .withDatabase('loqqaai')
        .withUsername('postgres')
        .withPassword('postgres')
        .start();

      const testDbUrl = container.getConnectionUri();

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      await execFileAsync(
        'pnpm',
        ['exec', 'prisma', 'db', 'push', '--skip-generate'],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: testDbUrl,
            DIRECT_URL: testDbUrl
          }
        }
      );

      prisma = createPrismaClient();
      const prismaClient = prisma;
      const organization = await prisma.organization.create({
        data: {
          slug: 'acme',
          name: 'Acme Inc'
        }
      });

      const project = await prisma.project.create({
        data: {
          organizationId: organization.id,
          name: 'Web App',
          slug: 'web-app',
          baseLocale: 'en',
          billingMode: 'managed'
        }
      });

      const projectFromDb = await prisma.project.findUnique({
        where: {
          id: project.id
        }
      });

      expect(organization.slug).toBe('acme');
      expect(projectFromDb?.organizationId).toBe(organization.id);
      expect(projectFromDb?.baseLocale).toBe('en');
    }
  );

  (shouldRunContainerTests ? it : it.skip)(
    'syncs clerk webhook user and membership events into prisma models',
    async () => {
      container = await new PostgreSqlContainer('postgres:16-alpine')
        .withDatabase('loqqaai')
        .withUsername('postgres')
        .withPassword('postgres')
        .start();

      const testDbUrl = container.getConnectionUri();

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      await execFileAsync(
        'pnpm',
        ['exec', 'prisma', 'db', 'push', '--skip-generate'],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: testDbUrl,
            DIRECT_URL: testDbUrl
          }
        }
      );

      prisma = createPrismaClient();

      await applyClerkWebhookEvent(prisma, {
        type: 'user.created',
        data: {
          id: 'user_clerk_42',
          first_name: 'Ada',
          last_name: 'Lovelace',
          email_addresses: [{ email_address: 'ada@example.com' }]
        }
      });

      await applyClerkWebhookEvent(prisma, {
        type: 'organizationMembership.created',
        data: {
          role: 'org:reviewer',
          organization: {
            id: 'org_clerk_42',
            slug: 'analytical-engine',
            name: 'Analytical Engine'
          },
          public_user_data: {
            user_id: 'user_clerk_42'
          }
        }
      });

      const user = await prisma.user.findUnique({
        where: {
          clerkUserId: 'user_clerk_42'
        }
      });

      const organization = await prisma.organization.findUnique({
        where: {
          slug: 'analytical-engine'
        }
      });

      const memberships = await prisma.membership.findMany({
        where: {
          organizationId: organization?.id
        }
      });

      expect(user?.email).toBe('ada@example.com');
      expect(organization?.name).toBe('Analytical Engine');
      expect(memberships).toHaveLength(1);
      expect(memberships[0]?.role).toBe('reviewer');
    }
  );

  (shouldRunContainerTests ? it : it.skip)(
    'imports changed locale files from push payload into translation keys',
    async () => {
      container = await new PostgreSqlContainer('postgres:16-alpine')
        .withDatabase('loqqaai')
        .withUsername('postgres')
        .withPassword('postgres')
        .start();

      const testDbUrl = container.getConnectionUri();

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      await execFileAsync(
        'pnpm',
        ['exec', 'prisma', 'db', 'push', '--skip-generate'],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: testDbUrl,
            DIRECT_URL: testDbUrl
          }
        }
      );

      prisma = createPrismaClient();
      const prismaClient = prisma;

      const organization = await prismaClient.organization.create({
        data: {
          slug: 'acme-l10n',
          name: 'Acme L10n'
        }
      });

      const project = await prismaClient.project.create({
        data: {
          organizationId: organization.id,
          name: 'Web App',
          slug: 'web-app',
          baseLocale: 'en',
          billingMode: 'managed'
        }
      });

      const githubClient: Pick<GithubClient, 'listChangedFiles' | 'getFileContent'> = {
        listChangedFiles: async () => ['messages/en/common.json', 'README.md'],
        getFileContent: async () => JSON.stringify({ common: { hello: 'Hello' } })
      };

      const result = await importLocaleFilesFromPush(
        {
          githubClient: githubClient as GithubClient,
          prismaClient: prisma
        },
        {
          projectId: project.id,
          localePathPattern: 'messages/**/*.json',
          repository: {
            owner: 'acme',
            name: 'web-app'
          },
          beforeSha: 'before',
          afterSha: 'after'
        }
      );

      const keys = await prisma.translationKey.findMany({
        where: {
          projectId: project.id
        }
      });

      expect(result.importedFiles).toBe(1);
      expect(result.importedKeys).toBe(1);
      expect(keys).toHaveLength(1);
      expect(keys[0]?.namespace).toBe('en/common');
      expect(keys[0]?.key).toBe('common.hello');
      expect(keys[0]?.sourceText).toBe('Hello');
    }
  );

  (shouldRunContainerTests ? it : it.skip)(
    'creates and executes ai job pipeline with usage and billing persistence',
    async () => {
      container = await new PostgreSqlContainer('postgres:16-alpine')
        .withDatabase('loqqaai')
        .withUsername('postgres')
        .withPassword('postgres')
        .start();

      const testDbUrl = container.getConnectionUri();

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      await execFileAsync(
        'pnpm',
        ['exec', 'prisma', 'db', 'push', '--skip-generate'],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: testDbUrl,
            DIRECT_URL: testDbUrl
          }
        }
      );

      prisma = createPrismaClient();
      const prismaClient = prisma;

      const organization = await prismaClient.organization.create({
        data: {
          slug: 'acme-ai',
          name: 'Acme AI'
        }
      });

      const project = await prismaClient.project.create({
        data: {
          organizationId: organization.id,
          name: 'Web App',
          slug: 'web-app',
          baseLocale: 'en',
          billingMode: 'managed'
        }
      });

      await prismaClient.translationKey.createMany({
        data: [
          {
            projectId: project.id,
            namespace: 'common',
            key: 'welcome',
            sourceText: 'Hello',
            sourceLocale: 'en',
            checksum: 'a'
          },
          {
            projectId: project.id,
            namespace: 'common',
            key: 'bye',
            sourceText: 'Bye',
            sourceLocale: 'en',
            checksum: 'b'
          }
        ]
      });

      const createJobResponse = await handleAiJobCreate(
        new Request('http://localhost/api/internal/ai/jobs', {
          method: 'POST',
          body: JSON.stringify({
            projectId: project.id,
            provider: 'openai',
            model: 'gpt-4.1-mini',
            sourceLocale: 'en',
            targetLocales: ['fr']
          })
        }),
        {
          getProjectForJob: async (projectId) => {
            const projectForJob = await prismaClient.project.findUnique({
              where: { id: projectId },
              select: {
                id: true,
                billingMode: true,
                organizationId: true
              }
            });

            if (!projectForJob) {
              return null;
            }

            return {
              id: projectForJob.id,
              billingMode: projectForJob.billingMode,
              organizationId: projectForJob.organizationId
            };
          },
          createAiJob: async (payload) => {
            const job = await prismaClient.aiJob.create({
              data: {
                projectId: payload.projectId,
                provider: payload.provider,
                model: payload.model,
                sourceLocale: payload.sourceLocale,
                targetLocales: payload.targetLocales,
                initiatedByUserId: payload.initiatedByUserId,
                status: 'queued'
              },
              select: {
                id: true,
                status: true
              }
            });

            return {
              id: job.id,
              status: job.status
            };
          }
        }
      );

      expect(createJobResponse.status).toBe(200);
      const createJobPayload = await createJobResponse.json();
      expect(createJobPayload.ok).toBe(true);

      const execution = await executeAiJob(createJobPayload.jobId as string, {
        getQueuedJob: async (jobId) => {
          const job = await prismaClient.aiJob.findUnique({
            where: { id: jobId },
            select: {
              id: true,
              projectId: true,
              provider: true,
              model: true,
              sourceLocale: true,
              targetLocales: true,
              initiatedByUserId: true,
              status: true,
              project: {
                select: {
                  organizationId: true,
                  billingMode: true
                }
              }
            }
          });

          if (!job || !job.project) {
            return null;
          }

          return {
            id: job.id,
            projectId: job.projectId,
            organizationId: job.project.organizationId,
            initiatedByUserId: job.initiatedByUserId,
            billingMode: job.project.billingMode,
            status: job.status as 'queued' | 'running' | 'failed' | 'completed',
            provider: job.provider as 'openai' | 'anthropic' | 'google',
            model: job.model,
            sourceLocale: job.sourceLocale,
            targetLocales: job.targetLocales
          };
        },
        markRunning: async (jobId) => {
          await prismaClient.aiJob.update({
            where: { id: jobId },
            data: { status: 'running', errorMessage: null }
          });
        },
        getSourceKeys: async (projectId) => {
          return prismaClient.translationKey.findMany({
            where: { projectId },
            select: {
              id: true,
              namespace: true,
              key: true,
              sourceText: true
            },
            orderBy: [{ namespace: 'asc' }, { key: 'asc' }]
          });
        },
        resolveApiKey: async () => 'test-managed-key',
        translateBatch: async () => ({
          rawText: JSON.stringify({
            'common.welcome': 'Bonjour',
            'common.bye': 'Au revoir'
          }),
          inputTokens: 10,
          outputTokens: 5
        }),
        persistDraftTranslations: async (input) => {
          const translated = JSON.parse(input.rawText) as Record<string, string>;

          for (const sourceKey of input.sourceKeys) {
            const value = translated[`${sourceKey.namespace}.${sourceKey.key}`];
            if (!value) continue;

            await prismaClient.translation.upsert({
              where: {
                translationKeyId_language: {
                  translationKeyId: sourceKey.id,
                  language: input.targetLocale
                }
              },
              create: {
                translationKeyId: sourceKey.id,
                language: input.targetLocale,
                value,
                status: 'ai_draft'
              },
              update: {
                value,
                status: 'ai_draft'
              }
            });
          }
        },
        markCompleted: async (input) => {
          await prismaClient.aiJob.update({
            where: { id: input.jobId },
            data: {
              status: 'completed',
              totalInputTokens: input.totalInputTokens,
              totalOutputTokens: input.totalOutputTokens,
              estimatedCostUsd: input.estimatedCostUsd
            }
          });
        },
        createBillingEntry: async (input) => {
          await prismaClient.billingLedger.create({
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
        createAuditEvent: async (input) => {
          await prismaClient.auditEvent.create({
            data: {
              organizationId: input.organizationId,
              projectId: input.projectId,
              actorUserId: input.actorUserId ?? null,
              action: input.action,
              targetType: input.targetType,
              targetId: input.targetId,
              payload: input.payload
            }
          });
        },
        markFailed: async (jobId, errorMessage) => {
          await prismaClient.aiJob.update({
            where: { id: jobId },
            data: {
              status: 'failed',
              errorMessage
            }
          });
        }
      });

      expect(execution).toEqual({
        jobId: createJobPayload.jobId,
        status: 'completed',
        totalInputTokens: 10,
        totalOutputTokens: 5
      });

      const jobFromDb = await prismaClient.aiJob.findUnique({
        where: { id: createJobPayload.jobId }
      });
      const translations = await prismaClient.translation.findMany({
        where: {
          translationKey: {
            projectId: project.id
          },
          language: 'fr'
        },
        include: {
          translationKey: true
        }
      });
      const billing = await prismaClient.billingLedger.findMany({
        where: {
          organizationId: organization.id,
          projectId: project.id
        }
      });
      const audits = await prismaClient.auditEvent.findMany({
        where: {
          organizationId: organization.id,
          projectId: project.id,
          targetType: 'ai_job',
          targetId: createJobPayload.jobId
        },
        orderBy: {
          createdAt: 'asc'
        }
      });

      expect(jobFromDb?.status).toBe('completed');
      expect(jobFromDb?.totalInputTokens).toBe(10);
      expect(jobFromDb?.totalOutputTokens).toBe(5);
      expect(translations).toHaveLength(2);
      expect(translations.every((entry) => entry.status === 'ai_draft')).toBe(true);
      expect(
        translations.find((entry) => entry.translationKey.key === 'welcome')?.value
      ).toBe('Bonjour');
      expect(
        translations.find((entry) => entry.translationKey.key === 'bye')?.value
      ).toBe('Au revoir');
      expect(billing).toHaveLength(1);
      expect(billing[0]?.units).toBe(15);
      expect(billing[0]?.provider).toBe('openai');
      expect(audits).toHaveLength(2);
      expect(audits[0]?.action).toBe('ai_job.started');
      expect(audits[1]?.action).toBe('ai_job.completed');
    }
  );
});
