import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendCreated, sendBadRequest, sendNotFound, sendForbidden, sendConflict } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { addResumeProcessingJob } from '../queues/producer';
import { broadcastToUser } from '../utils/websocket';

// ─── Apply for a job ──────────────────────────────────────────────────────────
export async function applyForJob(req: AuthRequest, res: Response): Promise<void> {
  const jobId = req.params.jobId as string;
  const { coverLetter } = req.body;
  const candidateId = req.user!.candidateId!;

  if (!candidateId) { sendBadRequest(res, 'Candidate profile not found'); return; }

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.status !== 'PUBLISHED') { sendNotFound(res, 'Job not found or not available'); return; }

  const existing = await prisma.application.findUnique({
    where: { jobId_candidateId: { jobId, candidateId } },
  });
  if (existing) { sendConflict(res, 'You have already applied for this job'); return; }

  const candidate = await prisma.candidate.findUnique({ where: { id: candidateId } });

  const application = await prisma.application.create({
    data: { jobId, candidateId, coverLetter, resumeUrl: candidate?.resumeUrl, resumeKey: candidate?.resumeKey },
    include: { job: { select: { title: true, tenant: { select: { name: true } } } } },
  });

  // Queue AI resume analysis
  try {
    await addResumeProcessingJob({
      applicationId: application.id,
      candidateId,
      jobId: jobId as string,
      resumeUrl: candidate?.resumeUrl ?? null,
    });
  } catch (err) {
    logger.warn('Failed to queue resume analysis', { applicationId: application.id, error: (err as Error).message });
  }

  // Notify recruiters
  const recruiters = await prisma.user.findMany({
    where: { tenantId: job.tenantId, role: { in: ['RECRUITER', 'COMPANY_ADMIN'] } },
    select: { id: true },
  });
  await prisma.notification.createMany({
    data: recruiters.map((r: { id: string }) => ({
      userId: r.id,
      tenantId: job.tenantId,
      title: 'New Application',
      message: 'A new candidate has applied',
      type: 'APPLICATION_SUBMITTED',
      metadata: { applicationId: application.id },
    })),
  });

  logger.info('Application submitted', { applicationId: application.id, jobId, candidateId });
  sendCreated(res, application, 'Application submitted successfully');
}

// ─── Get applications ─────────────────────────────────────────────────────────
export async function getApplications(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, status, jobId } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip     = (pageNum - 1) * limitNum;
  const user     = req.user!;

  const where: Record<string, unknown> = {};
  if (user.role === Role.CANDIDATE) {
    where.candidateId = user.candidateId;
  } else {
    where.job = { tenantId: user.tenantId };
  }
  if (status) where.status = status;
  if (jobId)  where.jobId  = jobId;

  const [applications, total] = await Promise.all([
    prisma.application.findMany({
      where, skip, take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        job: { select: { id: true, title: true, location: true, tenant: { select: { name: true } } } },
        candidate: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
        analysis: { select: { matchScore: true, matchingSkills: true, missingSkills: true, summary: true } },
      },
    }),
    prisma.application.count({ where }),
  ]);

  sendSuccess(res, applications, 'Applications retrieved', 200, {
    total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum),
  });
}

// ─── Get single application ───────────────────────────────────────────────────
export async function getApplicationById(req: AuthRequest, res: Response): Promise<void> {
  const id   = req.params.id as string;
  const user = req.user!;

  const application = await prisma.application.findUnique({
    where: { id },
    include: {
      job: { include: { tenant: { select: { id: true, name: true } } } },
      candidate: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
      analysis: true,
      interviews: { include: { feedbacks: true, panelists: { include: { user: { select: { firstName: true, lastName: true } } } } } },
      statusHistory: true,
    },
  });

  if (!application) { sendNotFound(res, 'Application not found'); return; }

  if (user.role === Role.CANDIDATE && application.candidateId !== user.candidateId) {
    sendForbidden(res, 'Access denied'); return;
  }
  if ([Role.RECRUITER, Role.COMPANY_ADMIN, Role.INTERVIEWER].includes(user.role) && (application.job as any).tenantId !== user.tenantId) {
    sendForbidden(res, 'Access denied'); return;
  }

  sendSuccess(res, application);
}

// ─── Update application status ────────────────────────────────────────────────
export async function updateApplicationStatus(req: AuthRequest, res: Response): Promise<void> {
  const id     = req.params.id as string;
  const { status, note } = req.body;
  const user   = req.user!;

  if (!status) { sendBadRequest(res, 'status is required'); return; }

  const application = await prisma.application.findUnique({
    where: { id },
    include: {
      job:       { select: { tenantId: true } },
      candidate: { select: { userId: true } },
    },
  });
  if (!application) { sendNotFound(res, 'Application not found'); return; }
  if (application.job.tenantId !== user.tenantId) { sendForbidden(res, 'Access denied'); return; }

  const prevStatus = application.status;

  const updated = await prisma.application.update({ where: { id }, data: { status } });
  await prisma.applicationStatusHistory.create({
    data: { applicationId: id, fromStatus: prevStatus, toStatus: status, changedById: user.id, note },
  });

  // Notify candidate
  await prisma.notification.create({
    data: {
      userId:   application.candidate.userId,
      title:    'Application Status Updated',
      message:  `Your application status changed to ${status}`,
      type:     'APPLICATION_STATUS_CHANGED',
      metadata: { applicationId: id, status },
    },
  });

  // Real-time push
  broadcastToUser(application.candidate.userId, 'notification', {
    title:   'Application Status Updated',
    message: `Your application status changed to ${status}`,
    type:    'APPLICATION_STATUS_CHANGED',
    applicationId: id, status,
  });

  sendSuccess(res, updated, 'Application status updated');
}
