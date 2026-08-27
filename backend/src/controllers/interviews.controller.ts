import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendCreated, sendBadRequest, sendNotFound, sendForbidden } from '../utils/apiResponse';

// ─── Schedule interview ────────────────────────────────────────────────────────
export async function scheduleInterview(req: AuthRequest, res: Response): Promise<void> {
  const { applicationId, scheduledAt, duration = 60, type = 'VIDEO', location, meetingUrl, notes, panelists = [] } = req.body;
  if (!applicationId || !scheduledAt) { sendBadRequest(res, 'applicationId and scheduledAt are required'); return; }

  const application = await prisma.application.findUnique({
    where: { id: applicationId as string },
    include: { job: { select: { tenantId: true } }, candidate: { select: { userId: true } } },
  });
  if (!application) { sendNotFound(res, 'Application not found'); return; }
  if (application.job.tenantId !== req.user!.tenantId) { sendForbidden(res, 'Access denied'); return; }

  const iv = await prisma.interview.create({
    data: {
      applicationId: applicationId as string,
      duration: Number(duration), type, location, meetingUrl, notes,
      scheduledAt: new Date(scheduledAt as string),
      panelists: (panelists as string[]).length ? {
        create: (panelists as string[]).map((userId: string) => ({ userId })),
      } : undefined,
    },
    include: { panelists: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } },
  });

  await prisma.application.update({ where: { id: applicationId as string }, data: { status: 'INTERVIEW_SCHEDULED' } });
  await prisma.applicationStatusHistory.create({
    data: { applicationId: applicationId as string, fromStatus: application.status, toStatus: 'INTERVIEW_SCHEDULED', changedById: req.user!.id },
  });

  await prisma.notification.create({
    data: { userId: application.candidate.userId, title: 'Interview Scheduled', message: `Interview scheduled for ${new Date(scheduledAt as string).toLocaleString()}`, type: 'INTERVIEW_SCHEDULED', metadata: { interviewId: iv.id, applicationId } },
  });

  if ((panelists as string[]).length) {
    await prisma.notification.createMany({
      data: (panelists as string[]).map((userId: string) => ({
        userId, title: 'Interview Assigned',
        message: `You have been assigned to an interview on ${new Date(scheduledAt as string).toLocaleString()}`,
        type: 'INTERVIEW_ASSIGNED', metadata: { interviewId: iv.id },
      })),
    });
  }

  sendCreated(res, iv, 'Interview scheduled');
}

// ─── Get interviews ────────────────────────────────────────────────────────────
export async function getInterviews(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, status } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip     = (pageNum - 1) * limitNum;
  const user     = req.user!;
  const where: Record<string, unknown> = {};
  if (status) where.status = status;

  if (user.role === Role.CANDIDATE) {
    where.application = { candidate: { userId: user.id } };
  } else if (user.role === Role.INTERVIEWER) {
    where.panelists = { some: { userId: user.id } };
  } else if (user.tenantId) {
    where.application = { job: { tenantId: user.tenantId } };
  }

  const [interviews, total] = await Promise.all([
    prisma.interview.findMany({
      where, skip, take: limitNum, orderBy: { scheduledAt: 'asc' },
      include: {
        application: {
          include: {
            job:       { select: { id: true, title: true, tenant: { select: { name: true } } } },
            candidate: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
          },
        },
        panelists: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        feedbacks: { select: { id: true, rating: true, recommendation: true, userId: true } },
      },
    }),
    prisma.interview.count({ where }),
  ]);

  sendSuccess(res, interviews, 'Interviews retrieved', 200, { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) });
}

// ─── Get single interview ─────────────────────────────────────────────────────
export async function getInterviewById(req: AuthRequest, res: Response): Promise<void> {
  const id   = req.params.id as string;
  const user = req.user!;

  const interview = await prisma.interview.findUnique({
    where: { id },
    include: {
      application: {
        include: {
          job:       { include: { tenant: { select: { id: true, name: true } } } },
          candidate: { include: { user: { select: { firstName: true, lastName: true, email: true } }, education: true, experience: true } },
          analysis:  true,
        },
      },
      panelists: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
      feedbacks: { include: { user: { select: { firstName: true, lastName: true } } } },
    },
  });
  if (!interview) { sendNotFound(res, 'Interview not found'); return; }

  const tenantId       = (interview.application.job as any).tenantId as string;
  const isCandidateOwner = user.role === Role.CANDIDATE && (interview.application.candidate as any).userId === user.id;
  const isPanelist       = interview.panelists.some((p: any) => p.userId === user.id);
  const isTenantMember   = user.tenantId === tenantId;

  if (!isCandidateOwner && !isPanelist && !isTenantMember && user.role !== Role.PLATFORM_ADMIN) {
    sendForbidden(res, 'Access denied'); return;
  }
  if (user.role === Role.CANDIDATE) (interview as any).feedbacks = undefined;

  sendSuccess(res, interview);
}

// ─── Update interview status ──────────────────────────────────────────────────
export async function updateInterviewStatus(req: AuthRequest, res: Response): Promise<void> {
  const id     = req.params.id as string;
  const { status } = req.body;
  if (!status) { sendBadRequest(res, 'status is required'); return; }

  const interview = await prisma.interview.findUnique({
    where: { id },
    include: { application: { include: { job: { select: { tenantId: true } } } } },
  });
  if (!interview) { sendNotFound(res, 'Interview not found'); return; }
  if ((interview.application.job as any).tenantId !== req.user!.tenantId) { sendForbidden(res, 'Access denied'); return; }

  const updated = await prisma.interview.update({ where: { id }, data: { status } });
  if (status === 'COMPLETED') {
    await prisma.application.update({ where: { id: interview.applicationId }, data: { status: 'INTERVIEW_COMPLETED' } });
  }
  sendSuccess(res, updated, 'Interview updated');
}

// ─── Submit feedback ──────────────────────────────────────────────────────────
export async function submitFeedback(req: AuthRequest, res: Response): Promise<void> {
  const interviewId = req.params.id as string;
  const { rating, technicalScore, communicationScore, problemSolvingScore, notes, recommendation } = req.body;
  if (!rating || !notes || !recommendation) { sendBadRequest(res, 'rating, notes, recommendation are required'); return; }

  const interview = await prisma.interview.findUnique({ where: { id: interviewId } });
  if (!interview) { sendNotFound(res, 'Interview not found'); return; }

  const isPanelist = await prisma.interviewPanelist.findUnique({
    where: { interviewId_userId: { interviewId, userId: req.user!.id } },
  });
  if (!isPanelist && req.user!.role !== Role.COMPANY_ADMIN && req.user!.role !== Role.RECRUITER) {
    sendForbidden(res, 'Only assigned panelists can submit feedback'); return;
  }

  const feedback = await prisma.interviewFeedback.upsert({
    where: { interviewId_userId: { interviewId, userId: req.user!.id } },
    create: { interviewId, userId: req.user!.id, rating: Number(rating), technicalScore: technicalScore ? Number(technicalScore) : undefined, communicationScore: communicationScore ? Number(communicationScore) : undefined, problemSolvingScore: problemSolvingScore ? Number(problemSolvingScore) : undefined, notes, recommendation },
    update: { rating: Number(rating), technicalScore: technicalScore ? Number(technicalScore) : undefined, communicationScore: communicationScore ? Number(communicationScore) : undefined, problemSolvingScore: problemSolvingScore ? Number(problemSolvingScore) : undefined, notes, recommendation },
  });
  sendSuccess(res, feedback, 'Feedback submitted');
}
