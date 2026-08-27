import { Request } from 'express';

// ─── Extended Express Request with auth context ───────────────────────────────
// After the auth middleware runs, every protected request carries user identity.
// Controllers and services read from req.user — never from request body for identity.

export enum Role {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  COMPANY_ADMIN = 'COMPANY_ADMIN',
  RECRUITER = 'RECRUITER',
  INTERVIEWER = 'INTERVIEWER',
  CANDIDATE = 'CANDIDATE',
}

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null; // null only for PLATFORM_ADMIN
  candidateId?: string | null;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
  requestId?: string;
}

// ─── Pagination ───────────────────────────────────────────────────────────────
export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// ─── Application status enum (mirrors Prisma) ────────────────────────────────
export enum ApplicationStatus {
  APPLIED = 'APPLIED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  SHORTLISTED = 'SHORTLISTED',
  INTERVIEW_SCHEDULED = 'INTERVIEW_SCHEDULED',
  INTERVIEW_COMPLETED = 'INTERVIEW_COMPLETED',
  SELECTED = 'SELECTED',
  REJECTED = 'REJECTED',
}

// ─── Job status ───────────────────────────────────────────────────────────────
export enum JobStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  CLOSED = 'CLOSED',
  ARCHIVED = 'ARCHIVED',
}

// ─── Employment type ──────────────────────────────────────────────────────────
export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
  INTERNSHIP = 'INTERNSHIP',
  FREELANCE = 'FREELANCE',
}
