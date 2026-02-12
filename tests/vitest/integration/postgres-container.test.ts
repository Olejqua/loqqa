import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer } from '@testcontainers/postgresql';

import { createPrismaClient } from '../../../src/lib/db/prisma-client.mjs';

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
});
