import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest } from '../types';
import { sendSuccess, sendBadRequest, sendNotFound, sendForbidden } from '../utils/apiResponse';

// ── Get own candidate profile ─────────────────────────────────────────────────
export async function getMyCandidateProfile(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendNotFound(res, 'Candidate profile not found'); return; }

  const profile = await prisma.candidate.findUnique({
    where: { id: candidateId },
    include: {
      user:       { select: { firstName: true, lastName: true, email: true } },
      education:  { orderBy: { startYear: 'desc' } },
      experience: { orderBy: { startDate: 'desc' } },
    },
  });
  if (!profile) { sendNotFound(res, 'Profile not found'); return; }
  sendSuccess(res, profile);
}

// ── Update own candidate profile ──────────────────────────────────────────────
export async function updateCandidateProfile(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendNotFound(res, 'Candidate profile not found'); return; }

  const { headline, phone, location, skills, bio, linkedIn, github, portfolioUrl } = req.body;

  const updated = await prisma.candidate.update({
    where: { id: candidateId },
    data: {
      ...(headline !== undefined && { headline }),
      ...(phone    !== undefined && { phone }),
      ...(location !== undefined && { location }),
      ...(Array.isArray(skills)  && { skills }),
      ...(bio      !== undefined && { bio }),
      ...(linkedIn !== undefined && { linkedIn }),
      ...(github   !== undefined && { github }),
      ...(portfolioUrl !== undefined && { portfolioUrl }),
    },
    include: { user: { select: { firstName: true, lastName: true, email: true } } },
  });
  sendSuccess(res, updated, 'Profile updated');
}

// ── Add education ─────────────────────────────────────────────────────────────
export async function addEducation(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendNotFound(res, 'Candidate profile not found'); return; }

  const { institution, degree, field, startYear, endYear, isCurrent } = req.body;
  if (!institution || !degree || !startYear) {
    sendBadRequest(res, 'institution, degree, startYear are required'); return;
  }
  const edu = await prisma.education.create({
    data: { candidateId, institution, degree, field, startYear: Number(startYear), endYear: endYear ? Number(endYear) : undefined, isCurrent: Boolean(isCurrent) },
  });
  sendSuccess(res, edu, 'Education added');
}

// ── Delete education ──────────────────────────────────────────────────────────
export async function deleteEducation(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId!;
  const id = req.params.id as string;
  const edu = await prisma.education.findFirst({ where: { id, candidateId: candidateId! } });
  if (!edu) { sendNotFound(res, 'Education not found'); return; }
  await prisma.education.delete({ where: { id } });
  sendSuccess(res, null, 'Education deleted');
}

// ── Add experience ────────────────────────────────────────────────────────────
export async function addExperience(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId;
  if (!candidateId) { sendNotFound(res, 'Candidate profile not found'); return; }

  const { company, title, location, startDate, endDate, isCurrent, description } = req.body;
  if (!company || !title || !startDate) {
    sendBadRequest(res, 'company, title, startDate are required'); return;
  }
  const exp = await prisma.experience.create({
    data: {
      candidateId, company, title, location,
      startDate: new Date(startDate),
      endDate:   endDate ? new Date(endDate) : undefined,
      isCurrent: Boolean(isCurrent), description,
    },
  });
  sendSuccess(res, exp, 'Experience added');
}

// ── Delete experience ─────────────────────────────────────────────────────────
export async function deleteExperience(req: AuthRequest, res: Response): Promise<void> {
  const candidateId = req.user!.candidateId!;
  const id = req.params.id as string;
  const exp = await prisma.experience.findFirst({ where: { id, candidateId: candidateId! } });
  if (!exp) { sendNotFound(res, 'Experience not found'); return; }
  await prisma.experience.delete({ where: { id } });
  sendSuccess(res, null, 'Experience deleted');
}

// ── Recruiter: get a specific candidate (tenant-scoped via application) ───────
export async function getCandidateForRecruiter(req: AuthRequest, res: Response): Promise<void> {
  const id       = req.params.id as string;
  const tenantId = req.user!.tenantId!;

  // Verify candidate has applied to this tenant's job
  const hasApp = await prisma.application.findFirst({
    where: { candidateId: id, job: { tenantId } },
  });
  if (!hasApp) { sendNotFound(res, 'Candidate not found'); return; }

  const candidate = await prisma.candidate.findUnique({
    where: { id },
    include: {
      user:       { select: { firstName: true, lastName: true, email: true } },
      education:  { orderBy: { startYear: 'desc' } },
      experience: { orderBy: { startDate: 'desc' } },
    },
  });
  if (!candidate) { sendNotFound(res, 'Candidate not found'); return; }
  sendSuccess(res, candidate);
}
