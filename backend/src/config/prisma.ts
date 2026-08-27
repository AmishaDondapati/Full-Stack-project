import { PrismaClient } from '@prisma/client';
import { env } from './env';
import { logger } from '../utils/logger';

// ─── Prisma client singleton ──────────────────────────────────────────────────
// One PrismaClient instance is shared across the application.
// This avoids exhausting database connection pools.

declare global {
  // Allow global prisma in development to survive hot reloads
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: env.isDevelopment
      ? [
          { emit: 'event', level: 'query' },
          { emit: 'event', level: 'error' },
          { emit: 'event', level: 'warn' },
        ]
      : [{ emit: 'event', level: 'error' }],
  });
}

export const prisma: PrismaClient = globalThis.__prisma ?? createPrismaClient();

if (env.isDevelopment) {
  globalThis.__prisma = prisma;

  // Log slow queries in development
  (prisma as any).$on('query', (e: any) => {
    if (e.duration > 200) {
      logger.warn('Slow Prisma query detected', {
        query: e.query,
        duration: `${e.duration}ms`,
      });
    }
  });

  (prisma as any).$on('error', (e: any) => {
    logger.error('Prisma error', { message: e.message });
  });
}

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  logger.info('PostgreSQL connected via Prisma');
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info('PostgreSQL disconnected');
}
