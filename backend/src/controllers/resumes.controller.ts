import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendBadRequest, sendNotFound, sendForbidden } from '../utils/apiResponse';
import { addResumeProcessingJob } from '../queues/producer';
import { logger } from '../utils/logger';
import { env } from '../config/env';
import multer from 'multer';

// ── Multer config (local disk storage) ───────────────────────────────────────
const uploadDir = path.resolve(env.UPLOAD_DIR);
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const ALLOWED_MIME  = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_SIZE_BYTES = env.MAX_FILE_SIZE_MB * 1024 * 1024;

export const resumeUpload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF and Word documents are allowed'));
  },
});

// ── Upload / replace resume ────────────────────────────────────────────────────
export async function uploadResume(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendBadRequest(res, 'Candidate profile not found'); return; }
  if (!req.file)    { sendBadRequest(res, 'No file uploaded'); return; }

  const resumeKey = req.file.filename;
  // resumeUrl is now an authenticated API path — not a direct static file URL
  const resumeUrl = `/api/v1/resumes/file/${resumeKey}`;

  // Delete old file if exists
  const existing = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { resumeKey: true },
  });
  if (existing?.resumeKey) {
    const oldPath = path.join(uploadDir, existing.resumeKey);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  const candidate = await prisma.candidate.update({
    where: { id: candidateId },
    data:  { resumeUrl, resumeKey },
    select: { id: true, resumeUrl: true, resumeKey: true },
  });

  // Queue re-analysis for active applications
  const apps = await prisma.application.findMany({
    where: { candidateId, status: { in: ['APPLIED', 'UNDER_REVIEW'] } },
    select: { id: true, jobId: true },
  });
  for (const app of apps) {
    try {
      await addResumeProcessingJob({
        applicationId: app.id, candidateId, jobId: app.jobId, resumeUrl,
      });
    } catch (err) {
      logger.warn('Failed to queue re-analysis', { appId: app.id });
    }
  }

  logger.info('Resume uploaded', { candidateId, filename: resumeKey });
  sendSuccess(res, candidate, 'Resume uploaded successfully');
}

// ── Delete resume ──────────────────────────────────────────────────────────────
export async function deleteResume(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendBadRequest(res, 'Candidate profile not found'); return; }

  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { resumeKey: true },
  });
  if (!candidate?.resumeKey) { sendNotFound(res, 'No resume found'); return; }

  const filePath = path.join(uploadDir, candidate.resumeKey);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  await prisma.candidate.update({
    where: { id: candidateId },
    data:  { resumeUrl: null, resumeKey: null },
  });
  sendSuccess(res, null, 'Resume deleted');
}

// ── Serve resume file (authenticated + authorised) ────────────────────────────
// This is the ONLY way to access a resume file.
// - Candidate can access their own resume
// - Recruiter/CompanyAdmin can access resumes of candidates who applied to their tenant's jobs
// - No public /uploads URL — that route is removed from app.ts
export async function serveResumeFile(req: AuthRequest, res: Response): Promise<void> {
  const filename = req.params.filename as string;
  const user     = req.user!;

  // Find who owns this file
  const candidate = await prisma.candidate.findFirst({
    where: { resumeKey: filename },
    select: { id: true, userId: true },
  });

  if (!candidate) {
    sendNotFound(res, 'Resume not found'); return;
  }

  // Access control
  if (user.role === Role.CANDIDATE) {
    // Candidate can only access their own resume
    if (candidate.userId !== user.id) {
      sendForbidden(res, 'Access denied'); return;
    }
  } else if (user.role === Role.RECRUITER || user.role === Role.COMPANY_ADMIN || user.role === Role.INTERVIEWER) {
    // Recruiter/admin can access resumes of candidates who applied to their tenant's jobs
    const hasApplication = await prisma.application.findFirst({
      where: {
        candidateId: candidate.id,
        job: { tenantId: user.tenantId! },
      },
    });
    if (!hasApplication) {
      sendForbidden(res, 'Access denied — candidate has not applied to your company'); return;
    }
  } else if (user.role !== Role.PLATFORM_ADMIN) {
    sendForbidden(res, 'Access denied'); return;
  }

  // Stream the file
  const filePath = path.join(uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    sendNotFound(res, 'Resume file not found on disk'); return;
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = ext === '.pdf' ? 'application/pdf'
    : ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : 'application/octet-stream';

  // Security headers: prevent caching of private documents
  res.set({
    'Content-Type':        contentType,
    'Content-Disposition': `inline; filename="resume${ext}"`,
    'Cache-Control':       'private, no-store, no-cache, must-revalidate',
    'Pragma':              'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });

  logger.info('Resume accessed', { candidateId: candidate.id, accessedBy: user.id, role: user.role });
  res.sendFile(filePath);
}
