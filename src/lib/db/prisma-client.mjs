import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

export function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });
}

export const prisma = globalForPrisma.__prismaClient__ || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__prismaClient__ = prisma;
}
