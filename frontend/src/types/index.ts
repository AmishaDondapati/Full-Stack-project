// ─── Shared frontend types ───────────────────────────────────────────────────
// Mirror backend types to ensure consistency without coupling codebases.

export type Role = 'PLATFORM_ADMIN' | 'COMPANY_ADMIN' | 'RECRUITER' | 'INTERVIEWER' | 'CANDIDATE';

export type ApplicationStatus =
  | 'APPLIED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW_SCHEDULED'
  | 'INTERVIEW_COMPLETED'
  | 'SELECTED'
  | 'REJECTED';

export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE';

// ── Auth types ────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  tenantId: string | null;
  candidateId?: string | null;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
}

// ── Tenant / Company ──────────────────────────────────────────────────────────
export interface Tenant {
  id: string;
  name: string;
  slug: string;
  industry?: string;
  website?: string;
  logo?: string;
  isActive: boolean;
  createdAt: string;
}

// ── Job ───────────────────────────────────────────────────────────────────────
export interface Job {
  id: string;
  title: string;
  description: string;
  location: string;
  employmentType: EmploymentType;
  experienceRequired?: string;
  skills: string[];
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  status: JobStatus;
  tenantId: string;
  tenant?: { name: string };
  createdAt: string;
  updatedAt: string;
  _count?: { applications: number };
}

// ── Candidate ─────────────────────────────────────────────────────────────────
export interface Candidate {
  id: string;
  userId: string;
  headline?: string;
  phone?: string;
  location?: string;
  skills: string[];
  bio?: string;
  linkedIn?: string;
  github?: string;
  portfolioUrl?: string;
  resumeUrl?: string;
  createdAt: string;
}

// ── Application ───────────────────────────────────────────────────────────────
export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  status: ApplicationStatus;
  coverLetter?: string;
  resumeUrl?: string;
  job?: Job;
  candidate?: Candidate & { user: Pick<User, 'firstName' | 'lastName' | 'email'> };
  analysis?: ResumeAnalysis;
  createdAt: string;
  updatedAt: string;
}

// ── AI Analysis ───────────────────────────────────────────────────────────────
export interface ResumeAnalysis {
  id: string;
  applicationId: string;
  skills: string[];
  experience: string;
  education: string;
  summary: string;
  matchingSkills: string[];
  missingSkills: string[];
  matchScore: number;
  feedback: string;
  createdAt: string;
}

// ── Interview ─────────────────────────────────────────────────────────────────
export interface Interview {
  id: string;
  applicationId: string;
  scheduledAt: string;
  duration: number;
  type: string;
  location?: string;
  meetingUrl?: string;
  status: string;
  notes?: string;
  application?: Application;
  feedbacks?: InterviewFeedback[];
  createdAt: string;
}

export interface InterviewFeedback {
  id: string;
  interviewId: string;
  rating: number;
  technicalScore?: number;
  communicationScore?: number;
  problemSolvingScore?: number;
  notes: string;
  recommendation: string;
  createdAt: string;
}

// ── Notification ──────────────────────────────────────────────────────────────
export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// ── Pagination ────────────────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
