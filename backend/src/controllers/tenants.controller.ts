import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import {
  sendSuccess, sendCreated, sendBadRequest,
  sendNotFound, sendForbidden
} from '../utils/apiResponse';
import { audit, AuditAction } from '../utils/audit';

// â”€â”€ Platform Admin: list all tenants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getAllTenants(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, search, isActive } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip     = (pageNum - 1) * limitNum;

  const where: Record<string, unknown> = {};
  if (isActive !== undefined) where.isActive = isActive === 'true';
  if (search) {
    where.OR = [
      { name:     { contains: search as string, mode: 'insensitive' } },
      { industry: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const [tenants, total] = await Promise.all([
    prisma.tenant.findMany({
      where, skip, take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { users: true, jobs: true } },
      },
    }),
    prisma.tenant.count({ where }),
  ]);

  sendSuccess(res, tenants, 'Tenants retrieved', 200, {
    total, page: pageNum, limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
}

// â”€â”€ Platform Admin: get one tenant â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getTenantById(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    include: {
      _count: { select: { users: true, jobs: true } },
      users: {
        select: { id: true, firstName: true, lastName: true, email: true, role: true, isActive: true },
        take: 20,
      },
    },
  });
  if (!tenant) { sendNotFound(res, 'Company not found'); return; }
  sendSuccess(res, tenant);
}

// â”€â”€ Company Admin: get own tenant â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getMyTenant(req: AuthRequest, res: Response): Promise<void> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: req.user!.tenantId! },
    include: { _count: { select: { users: true, jobs: true } } },
  });
  if (!tenant) { sendNotFound(res, 'Company not found'); return; }
  sendSuccess(res, tenant);
}

// â”€â”€ Company Admin: update own tenant â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function updateMyTenant(req: AuthRequest, res: Response): Promise<void> {
  const { name, industry, website, logo, description } = req.body;
  const updated = await prisma.tenant.update({
    where: { id: req.user!.tenantId! },
    data: { name, industry, website, logo, description },
  });
  sendSuccess(res, updated, 'Company updated');
}

// â”€â”€ Platform Admin: toggle tenant active â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function toggleTenantStatus(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) { sendNotFound(res, 'Company not found'); return; }
  const updated = await prisma.tenant.update({
    where: { id },
    data:  { isActive: !tenant.isActive },
  });
  sendSuccess(res, updated, `Company ${updated.isActive ? 'activated' : 'suspended'}`);
}

// â”€â”€ Platform Admin: dashboard stats â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getPlatformStats(_req: AuthRequest, res: Response): Promise<void> {
  const [
    totalTenants, activeTenants,
    totalUsers, totalCandidates, totalRecruiters,
    totalJobs, publishedJobs,
    totalApplications, pendingApplications,
    totalInterviews,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.user.count({ where: { role: 'CANDIDATE' } }),
    prisma.user.count({ where: { role: 'RECRUITER' } }),
    prisma.job.count(),
    prisma.job.count({ where: { status: 'PUBLISHED' } }),
    prisma.application.count(),
    prisma.application.count({ where: { status: 'APPLIED' } }),
    prisma.interview.count(),
  ]);

  sendSuccess(res, {
    tenants:      { total: totalTenants,      active: activeTenants, suspended: totalTenants - activeTenants },
    users:        { total: totalUsers,         candidates: totalCandidates, recruiters: totalRecruiters },
    jobs:         { total: totalJobs,          published: publishedJobs },
    applications: { total: totalApplications, pending: pendingApplications },
    interviews:   { total: totalInterviews },
  });
}

// -- Platform Admin: create company
export async function createTenant(req: AuthRequest, res: Response): Promise<void> {
  const { name, industry, website, description } = req.body;
  if (!name) { sendBadRequest(res, 'Company name is required'); return; }
  const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now();
  const existing = await prisma.tenant.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } });
  if (existing) { sendBadRequest(res, 'A company with this name already exists'); return; }
  const tenant = await prisma.tenant.create({
    data: { name, slug, industry, website, description },
    include: { _count: { select: { users: true, jobs: true } } },
  });
  audit({ actorId: req.user!.id, action: AuditAction.COMPANY_CREATED, entityType: 'Company', entityId: tenant.id, description: 'Platform Admin created company: ' + tenant.name });
  sendCreated(res, tenant, 'Company created successfully');
}

// -- Platform Admin: full stats
export async function getPlatformFullStats(_req: AuthRequest, res: Response): Promise<void> {
  const [
    totalTenants, activeTenants,
    totalUsers, totalCandidates, totalRecruiters, totalInterviewers, totalCompanyAdmins,
    totalJobs, publishedJobs, closedJobs,
    totalApplications, pendingApplications, shortlistedApplications, selectedApplications,
    totalInterviews, scheduledInterviews,
    recentCompanies, recentUsers,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.user.count({ where: { role: 'CANDIDATE' } }),
    prisma.user.count({ where: { role: 'RECRUITER' } }),
    prisma.user.count({ where: { role: 'INTERVIEWER' } }),
    prisma.user.count({ where: { role: 'COMPANY_ADMIN' } }),
    prisma.job.count(),
    prisma.job.count({ where: { status: 'PUBLISHED' } }),
    prisma.job.count({ where: { status: 'CLOSED' } }),
    prisma.application.count(),
    prisma.application.count({ where: { status: 'APPLIED' } }),
    prisma.application.count({ where: { status: 'SHORTLISTED' } }),
    prisma.application.count({ where: { status: 'SELECTED' } }),
    prisma.interview.count(),
    prisma.interview.count({ where: { status: 'SCHEDULED' } }),
    prisma.tenant.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, industry: true, isActive: true, createdAt: true } }),
    prisma.user.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, firstName: true, lastName: true, email: true, role: true, createdAt: true, tenant: { select: { name: true } } } }),
  ]);
  sendSuccess(res, {
    tenants:      { total: totalTenants, active: activeTenants, suspended: totalTenants - activeTenants },
    users:        { total: totalUsers, candidates: totalCandidates, recruiters: totalRecruiters, interviewers: totalInterviewers, companyAdmins: totalCompanyAdmins },
    jobs:         { total: totalJobs, published: publishedJobs, closed: closedJobs },
    applications: { total: totalApplications, pending: pendingApplications, shortlisted: shortlistedApplications, selected: selectedApplications },
    interviews:   { total: totalInterviews, scheduled: scheduledInterviews },
    recentCompanies, recentUsers,
  });
}

// -- Audit log retrieval
export async function getAuditLogs(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 50, tenantId: qTenant, entityType, action } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip     = (pageNum - 1) * limitNum;
  const user     = req.user!;
  const where: Record<string, unknown> = {};
  if (user.role !== Role.PLATFORM_ADMIN) { where.tenantId = user.tenantId; }
  else if (qTenant) { where.tenantId = qTenant; }
  if (entityType) where.entityType = entityType;
  if (action)     where.action     = action;
  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({ where, skip, take: limitNum, orderBy: { createdAt: 'desc' } }),
    prisma.auditLog.count({ where }),
  ]);
  sendSuccess(res, logs, 'Audit logs retrieved', 200, { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) });
}
