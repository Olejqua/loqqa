import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer } from '@testcontainers/postgresql';

import { createPrismaClient } from '../../../src/lib/db/prisma-client';
import { applyClerkWebhookEvent } from '../../../src/lib/clerk/webhook-events';
import { importLocaleFilesFromPush } from '../../../src/lib/github/import-locale-files';

const shouldRunContainerTests = process.env.RUN_CONTAINER_TESTS === '1';
const execFileAsync = promisify(execFile);

describe('postgres container integration', () => {
  let container;
  let prisma;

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
        .withDatabase('ai_localiser')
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
        .withDatabase('ai_localiser')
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
        .withDatabase('ai_localiser')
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

      const organization = await prisma.organization.create({
        data: {
          slug: 'acme-l10n',
          name: 'Acme L10n'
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

      const githubClient = {
        listChangedFiles: async () => ['messages/en/common.json', 'README.md'],
        getFileContent: async () => JSON.stringify({ common: { hello: 'Hello' } })
      };

      const result = await importLocaleFilesFromPush(
        {
          githubClient,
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
});
