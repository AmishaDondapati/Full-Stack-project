import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendCreated, sendBadRequest, sendNotFound, sendForbidden, sendError } from '../utils/apiResponse';
import { getRedisClient } from '../config/redis';
import { logger } from '../utils/logger';
import { audit, AuditAction } from '../utils/audit';

const CACHE_TTL = 300; // 5 minutes

// â”€â”€â”€ Create Job â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function createJob(req: AuthRequest, res: Response): Promise<void> {
  const { title, description, location, employmentType, skills, experienceRequired, salaryMin, salaryMax, currency } = req.body;
  if (!title || !description || !location || !employmentType) {
    sendBadRequest(res, 'title, description, location, and employmentType are required'); return;
  }
  const tenantId = req.user!.tenantId!;
  const job = await prisma.job.create({
    data: {
      title, description, location, employmentType,
      skills: skills ?? [], experienceRequired, salaryMin, salaryMax, currency,
      tenantId, createdById: req.user!.id,
    },
    include: { tenant: { select: { name: true } } },
  });

  await invalidateJobCache(tenantId);
  audit({ actorId: req.user!.id, tenantId, action: AuditAction.JOB_CREATED, entityType: 'Job', entityId: job.id, description: `Job created: ${job.title}` });
  logger.info('Job created', { jobId: job.id, tenantId });
  sendCreated(res, job, 'Job created successfully');
}

// â”€â”€â”€ Get Jobs (public + tenant filtered) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getJobs(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, search, status, location, employmentType, tenantId: queryTenantId } = req.query;
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  // Tenant isolation: non-platform-admins only see their tenant's jobs
  const user = req.user;
  let tenantFilter: string | undefined;
  if (user?.tenantId) {
    tenantFilter = user.tenantId;
  } else if (!user || user.role === Role.PLATFORM_ADMIN) {
    tenantFilter = queryTenantId as string | undefined;
  }

  // For public (no auth) â€” only published jobs
  const statusFilter = (!user) ? 'PUBLISHED' : (status as string | undefined);

  const where: Record<string, unknown> = {};
  if (tenantFilter) where.tenantId = tenantFilter;
  if (statusFilter) where.status = statusFilter;
  if (location) where.location = { contains: location as string, mode: 'insensitive' };
  if (employmentType) where.employmentType = employmentType;
  if (search) {
    where.OR = [
      { title: { contains: search as string, mode: 'insensitive' } },
      { description: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const cacheKey = `jobs:${JSON.stringify(where)}:${skip}:${limitNum}`;

  // Try cache first (only for published job lists)
  if (!user) {
    try {
      const redis = getRedisClient();
      const cached = await redis.get(cacheKey);
      if (cached) {
        res.json(JSON.parse(cached)); return;
      }
    } catch { /* Redis unavailable â€” continue to DB */ }
  }

  const [jobs, total] = await Promise.all([
    prisma.job.findMany({
      where, skip, take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        tenant: { select: { name: true } },
        _count: { select: { applications: true } },
      },
    }),
    prisma.job.count({ where }),
  ]);

  const result = {
    success: true, message: 'Jobs retrieved',
    data: jobs,
    meta: { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) },
  };

  // Cache public results
  if (!user) {
    try {
      const redis = getRedisClient();
      await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(result));
    } catch { /* ignore */ }
  }

  res.json(result);
}

// â”€â”€â”€ Get single job â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getJobById(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const job = await prisma.job.findUnique({
    where: { id },
    include: { tenant: { select: { id: true, name: true, logo: true } }, _count: { select: { applications: true } } },
  });
  if (!job) { sendNotFound(res, 'Job not found'); return; }

  // Tenant isolation for private jobs
  if (job.status !== 'PUBLISHED' && req.user?.tenantId !== job.tenantId && req.user?.role !== Role.PLATFORM_ADMIN) {
    sendNotFound(res, 'Job not found'); return;
  }
  sendSuccess(res, job);
}

// â”€â”€â”€ Update Job â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function updateJob(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) { sendNotFound(res, 'Job not found'); return; }
  if (job.tenantId !== req.user!.tenantId) { sendForbidden(res, 'Cannot update another tenant\'s job'); return; }

  const updated = await prisma.job.update({
    where: { id },
    data: req.body,
    include: { tenant: { select: { name: true } } },
  });
  await invalidateJobCache(job.tenantId);
  audit({ actorId: req.user!.id, tenantId: job.tenantId, action: AuditAction.JOB_UPDATED, entityType: 'Job', entityId: job.id, description: `Job updated: ${job.title}`, metadata: { status: (req.body as any).status } });
  sendSuccess(res, updated, 'Job updated');
}

// â”€â”€â”€ Delete Job â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function deleteJob(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) { sendNotFound(res, 'Job not found'); return; }
  if (job.tenantId !== req.user!.tenantId) { sendForbidden(res, 'Access denied'); return; }
  await prisma.job.delete({ where: { id } });
  await invalidateJobCache(job.tenantId);
  sendSuccess(res, null, 'Job deleted');
}

async function invalidateJobCache(tenantId: string): Promise<void> {
  try {
    const redis = getRedisClient();
    const keys = await redis.keys(`jobs:*${tenantId}*`);
    if (keys.length) await redis.del(...keys);
  } catch { /* ignore */ }
}


