import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AuthRequest, AuthUser, Role } from '../types';
import { sendUnauthorized, sendForbidden } from '../utils/apiResponse';

// ─── JWT Verification middleware ──────────────────────────────────────────────
export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    sendUnauthorized(res, 'Missing or invalid Authorization header');
    return;
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser & { iat: number; exp: number };
    req.user = {
      id: payload.id,
      email: payload.email,
      role: payload.role,
      tenantId: payload.tenantId,
      candidateId: payload.candidateId,
    };
    next();
  } catch {
    sendUnauthorized(res, 'Invalid or expired token');
  }
}

// ─── Optional auth (sets user if token present, continues if not) ─────────────
export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser;
      req.user = payload;
    } catch {
      // Ignore invalid token for optional auth
    }
  }
  next();
}

// ─── Role-based access control ────────────────────────────────────────────────
export function authorize(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }
    if (!roles.includes(req.user.role)) {
      sendForbidden(res, `Role ${req.user.role} does not have access to this resource`);
      return;
    }
    next();
  };
}

// ─── Tenant isolation guard ───────────────────────────────────────────────────
// Ensures req.user.tenantId is set for non-platform-admin routes.
export function requireTenant(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    sendUnauthorized(res);
    return;
  }
  if (req.user.role !== Role.PLATFORM_ADMIN && !req.user.tenantId) {
    sendForbidden(res, 'Tenant context required');
    return;
  }
  next();
}
