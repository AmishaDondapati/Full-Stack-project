import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendCreated, sendBadRequest, sendNotFound, sendConflict } from '../utils/apiResponse';

// â”€â”€ List users (Platform Admin: all; Company Admin: own tenant) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getUsers(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, search, role } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip     = (pageNum - 1) * limitNum;
  const user     = req.user!;

  const where: Record<string, unknown> = {};
  if (user.role !== Role.PLATFORM_ADMIN) where.tenantId = user.tenantId;
  if (role)   where.role   = role;
  if (search) {
    where.OR = [
      { firstName: { contains: search as string, mode: 'insensitive' } },
      { lastName:  { contains: search as string, mode: 'insensitive' } },
      { email:     { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where, skip, take: limitNum,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, firstName: true, lastName: true, email: true,
        role: true, isActive: true, tenantId: true, createdAt: true,
        tenant: { select: { id: true, name: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  sendSuccess(res, users, 'Users retrieved', 200, {
    total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum),
  });
}

// â”€â”€ Invite / create a team member â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function createUser(req: AuthRequest, res: Response): Promise<void> {
  const { email, firstName, lastName, role, password = 'Welcome@123' } = req.body;
  if (!email || !firstName || !lastName || !role) {
    sendBadRequest(res, 'email, firstName, lastName, role are required'); return;
  }
  const allowed = [Role.RECRUITER, Role.INTERVIEWER];
  if (!allowed.includes(role as Role)) {
    sendBadRequest(res, 'Company Admin can only create RECRUITER or INTERVIEWER users'); return;
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) { sendConflict(res, 'Email already registered'); return; }

  const passwordHash = await bcrypt.hash(password, 12);
  const newUser = await prisma.user.create({
    data: { email, firstName, lastName, role, passwordHash, tenantId: req.user!.tenantId },
    select: { id: true, firstName: true, lastName: true, email: true, role: true, tenantId: true, createdAt: true },
  });
  sendCreated(res, newUser, 'User created. Default password: Welcome@123 â€” ask them to change it.');
}

// â”€â”€ Toggle user active status â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function toggleUserStatus(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const requester = req.user!;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) { sendNotFound(res, 'User not found'); return; }
  if (requester.role !== Role.PLATFORM_ADMIN && target.tenantId !== requester.tenantId) {
    sendNotFound(res, 'User not found'); return;
  }
  const updated = await prisma.user.update({
    where: { id }, data: { isActive: !target.isActive },
    select: { id: true, email: true, isActive: true },
  });
  sendSuccess(res, updated, `User ${updated.isActive ? 'activated' : 'deactivated'}`);
}

// â”€â”€ Company stats (for Company Admin dashboard) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getCompanyStats(req: AuthRequest, res: Response): Promise<void> {
  const tenantId = req.user!.tenantId!;
  const [
    totalJobs, publishedJobs, draftJobs,
    totalApplications, appliedCount, underReviewCount, shortlistedCount,
    interviewCount, selectedCount, rejectedCount,
    totalRecruiters, totalInterviewers,
    upcomingInterviews,
  ] = await Promise.all([
    prisma.job.count({ where: { tenantId } }),
    prisma.job.count({ where: { tenantId, status: 'PUBLISHED' } }),
    prisma.job.count({ where: { tenantId, status: 'DRAFT' } }),
    prisma.application.count({ where: { job: { tenantId } } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'APPLIED' } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'UNDER_REVIEW' } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'SHORTLISTED' } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'INTERVIEW_SCHEDULED' } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'SELECTED' } }),
    prisma.application.count({ where: { job: { tenantId }, status: 'REJECTED' } }),
    prisma.user.count({ where: { tenantId, role: 'RECRUITER' } }),
    prisma.user.count({ where: { tenantId, role: 'INTERVIEWER' } }),
    prisma.interview.count({
      where: {
        status: 'SCHEDULED',
        scheduledAt: { gte: new Date() },
        application: { job: { tenantId } },
      },
    }),
  ]);

  sendSuccess(res, {
    jobs:         { total: totalJobs, published: publishedJobs, draft: draftJobs },
    applications: { total: totalApplications, applied: appliedCount, underReview: underReviewCount, shortlisted: shortlistedCount, interview: interviewCount, selected: selectedCount, rejected: rejectedCount },
    team:         { recruiters: totalRecruiters, interviewers: totalInterviewers },
    interviews:   { upcoming: upcomingInterviews },
  });
}

