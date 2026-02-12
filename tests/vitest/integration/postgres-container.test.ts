import { afterAll, describe, expect, it } from 'vitest';
import { GenericContainer, Wait } from 'testcontainers';

import { createPrismaClient } from '../../../src/lib/db/prisma-client.mjs';

const shouldRunContainerTests = process.env.RUN_CONTAINER_TESTS === '1';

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
    'connects to temporary postgres and runs a heartbeat query',
    async () => {
      container = await new GenericContainer('postgres:16-alpine')
        .withEnvironment({
          POSTGRES_DB: 'ai_localiser',
          POSTGRES_USER: 'postgres',
          POSTGRES_PASSWORD: 'postgres'
        })
        .withExposedPorts(5432)
        .withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections'))
        .start();

      const host = container.getHost();
      const port = container.getMappedPort(5432);
      const testDbUrl = `postgresql://postgres:postgres@${host}:${port}/ai_localiser?schema=public`;

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;

      prisma = createPrismaClient();
      const result = await prisma.$queryRaw`SELECT 1 as ok`;

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(1);
    }
  );
});
