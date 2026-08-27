import { prisma } from '../config/prisma';
import { logger } from './logger';

// ─── Audit Log Actions ─────────────────────────────────────────────────────────
export const AuditAction = {
  // User events
  USER_CREATED:           'USER_CREATED',
  USER_UPDATED:           'USER_UPDATED',
  USER_LOGIN:             'USER_LOGIN',
  USER_LOGOUT:            'USER_LOGOUT',
  USER_GOOGLE_LOGIN:      'USER_GOOGLE_LOGIN',
  USER_ACTIVATED:         'USER_ACTIVATED',
  USER_DEACTIVATED:       'USER_DEACTIVATED',
  // Company events
  COMPANY_CREATED:        'COMPANY_CREATED',
  COMPANY_UPDATED:        'COMPANY_UPDATED',
  COMPANY_ACTIVATED:      'COMPANY_ACTIVATED',
  COMPANY_SUSPENDED:      'COMPANY_SUSPENDED',
  // Job events
  JOB_CREATED:            'JOB_CREATED',
  JOB_UPDATED:            'JOB_UPDATED',
  JOB_PUBLISHED:          'JOB_PUBLISHED',
  JOB_CLOSED:             'JOB_CLOSED',
  JOB_DELETED:            'JOB_DELETED',
  // Application events
  APPLICATION_CREATED:    'APPLICATION_CREATED',
  APPLICATION_STATUS_CHANGED: 'APPLICATION_STATUS_CHANGED',
  // Interview events
  INTERVIEW_CREATED:      'INTERVIEW_CREATED',
  INTERVIEW_UPDATED:      'INTERVIEW_UPDATED',
  INTERVIEW_CANCELLED:    'INTERVIEW_CANCELLED',
  INTERVIEW_COMPLETED:    'INTERVIEW_COMPLETED',
  FEEDBACK_SUBMITTED:     'FEEDBACK_SUBMITTED',
  // Resume events
  RESUME_UPLOADED:        'RESUME_UPLOADED',
  RESUME_DELETED:         'RESUME_DELETED',
} as const;

export type AuditActionType = typeof AuditAction[keyof typeof AuditAction];

interface CreateAuditLogParams {
  actorId?:    string;
  tenantId?:   string;
  action:      AuditActionType | string;
  entityType:  string;
  entityId?:   string;
  description: string;
  metadata?:   Record<string, unknown>;
  ipAddress?:  string;
}

// ─── Create audit log entry (non-blocking) ────────────────────────────────────
// Fire-and-forget: audit logging must never block or fail a request
export function audit(params: CreateAuditLogParams): void {
  prisma.auditLog.create({
    data: {
      actorId:     params.actorId    ?? null,
      tenantId:    params.tenantId   ?? null,
      action:      params.action,
      entityType:  params.entityType,
      entityId:    params.entityId   ?? null,
      description: params.description,
      metadata:    (params.metadata as any) ?? null,
      ipAddress:   params.ipAddress  ?? null,
    },
  }).catch(err => {
    logger.warn('Audit log write failed (non-critical)', { error: err.message });
  });
}
