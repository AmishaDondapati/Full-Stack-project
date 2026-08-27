import { Router, Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { getRedisClient } from '../config/redis';
import { logger } from '../utils/logger';

const router = Router();

// ─── GET /health ──────────────────────────────────────────────────────────────
// Full health report: API + database + redis.
// Used by ops dashboards and monitoring alerts.
// Returns 200 when healthy, 503 when any dependency is down.
router.get('/', async (_req: Request, res: Response) => {
  const services: Record<string, string> = {
    api:      'OK',
    database: 'UNKNOWN',
    redis:    'UNKNOWN',
  };
  let status = 200;

  try {
    await prisma.$queryRaw`SELECT 1`;
    services.database = 'OK';
  } catch (err) {
    services.database = 'ERROR';
    status = 503;
    logger.error('Health check — database error', { error: (err as Error).message });
  }

  try {
    const redis = getRedisClient();
    await redis.ping();
    services.redis = 'OK';
  } catch (err) {
    services.redis = 'ERROR';
    status = 503;
    logger.warn('Health check — Redis not available', { error: (err as Error).message });
  }

  res.status(status).json({
    success:   status === 200,
    status:    status === 200 ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime:    `${Math.floor(process.uptime())}s`,
    services,
  });
});

// ─── GET /health/live ─────────────────────────────────────────────────────────
// Liveness probe — confirms the Node process is alive.
// Used by Docker HEALTHCHECK and ECS container health checks.
// Lightweight: no DB/Redis calls — just returns 200.
// If this fails, ECS/Docker restarts the container.
router.get('/live', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'alive', uptime: `${Math.floor(process.uptime())}s` });
});

// ─── GET /health/ready ────────────────────────────────────────────────────────
// Readiness probe — confirms the app is ready to accept production traffic.
// Used by the AWS ALB target group health check and ECS rolling deployments.
// Returns 503 until all critical dependencies are reachable.
// Load balancers only route traffic to tasks that return 200 here.
router.get('/ready', async (_req: Request, res: Response) => {
  const checks: Record<string, string> = {};
  let ready = true;

  // Database is mandatory — cannot serve requests without it
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ready';
  } catch (err) {
    checks.database = 'not_ready';
    ready = false;
    logger.warn('Readiness check — database not ready', { error: (err as Error).message });
  }

  // Redis is mandatory for rate-limiting and queue operations
  try {
    const redis = getRedisClient();
    await redis.ping();
    checks.redis = 'ready';
  } catch (err) {
    checks.redis = 'not_ready';
    ready = false;
    logger.warn('Readiness check — Redis not ready', { error: (err as Error).message });
  }

  const httpStatus = ready ? 200 : 503;
  res.status(httpStatus).json({
    ready,
    checks,
    timestamp: new Date().toISOString(),
  });
});

export default router;
