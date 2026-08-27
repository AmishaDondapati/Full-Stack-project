import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { AuthRequest, Role } from '../types';
import {
  sendSuccess, sendCreated, sendBadRequest,
  sendUnauthorized, sendConflict,
} from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { audit, AuditAction } from '../utils/audit';

const BCRYPT_ROUNDS = 12;

// ─── Candidate Registration ───────────────────────────────────────────────────
export async function registerCandidate(req: AuthRequest, res: Response): Promise<void> {
  const { email, password, firstName, lastName } = req.body;
  if (!email || !password || !firstName || !lastName) {
    sendBadRequest(res, 'email, password, firstName, and lastName are required'); return;
  }
  if (password.length < 8) { sendBadRequest(res, 'Password must be at least 8 characters'); return; }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) { sendConflict(res, 'Email already registered'); return; }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: { email, passwordHash, firstName, lastName, role: Role.CANDIDATE, candidate: { create: {} } },
    include: { candidate: true },
  });

  const accessToken  = generateAccessToken({ id: user.id, email: user.email, role: user.role as Role, tenantId: null, candidateId: user.candidate?.id });
  const refreshToken = generateRefreshToken(user.id);
  await prisma.session.create({
    data: { userId: user.id, refreshToken, userAgent: req.headers['user-agent'], ipAddress: req.ip, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  });


  logger.info('Candidate registered', { userId: user.id });
  audit({ actorId: user.id, action: AuditAction.USER_CREATED, entityType: 'User', entityId: user.id, description: `Candidate registered: ${user.email}`, ipAddress: req.ip });
  sendCreated(res, { user: safeUser(user, user.candidate?.id ?? null), tokens: { accessToken, refreshToken } }, 'Registration successful');
}

// ─── Company Registration ─────────────────────────────────────────────────────
export async function registerCompany(req: AuthRequest, res: Response): Promise<void> {
  const { companyName, industry, email, password, firstName, lastName } = req.body;
  if (!companyName || !email || !password || !firstName || !lastName) {
    sendBadRequest(res, 'companyName, email, password, firstName, and lastName are required'); return;
  }
  if (password.length < 8) { sendBadRequest(res, 'Password must be at least 8 characters'); return; }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) { sendConflict(res, 'Email already registered'); return; }

  const slug = companyName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const tenant = await prisma.tenant.create({ data: { name: companyName, slug, industry } });
  const user   = await prisma.user.create({
    data: { email, passwordHash, firstName, lastName, role: Role.COMPANY_ADMIN, tenantId: tenant.id },
  });

  const accessToken  = generateAccessToken({ id: user.id, email: user.email, role: user.role as Role, tenantId: tenant.id, candidateId: null });
  const refreshToken = generateRefreshToken(user.id);
  await prisma.session.create({
    data: { userId: user.id, refreshToken, userAgent: req.headers['user-agent'], ipAddress: req.ip, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  });

  logger.info('Company registered', { tenantId: tenant.id, userId: user.id });
  audit({ actorId: user.id, tenantId: tenant.id, action: AuditAction.COMPANY_CREATED, entityType: 'Company', entityId: tenant.id, description: `Company registered: ${tenant.name}`, ipAddress: req.ip });
  sendCreated(res, { user: safeUser(user, null), tenant, tokens: { accessToken, refreshToken } }, 'Company registered successfully');
}

// ─── Login ────────────────────────────────────────────────────────────────────
export async function login(req: AuthRequest, res: Response): Promise<void> {
  const { email, password } = req.body;
  if (!email || !password) { sendBadRequest(res, 'email and password are required'); return; }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { candidate: { select: { id: true } } },
  });
  if (!user || !user.isActive) { sendUnauthorized(res, 'Invalid credentials'); return; }

  // Google-only accounts have no password — direct them to Google Sign-In
  if (!user.passwordHash) {
    sendUnauthorized(res, 'This account uses Google Sign-In. Please click "Continue with Google".');
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) { sendUnauthorized(res, 'Invalid credentials'); return; }

  const accessToken  = generateAccessToken({ id: user.id, email: user.email, role: user.role as Role, tenantId: user.tenantId, candidateId: user.candidate?.id ?? null });
  const refreshToken = generateRefreshToken(user.id);
  await prisma.session.create({
    data: { userId: user.id, refreshToken, userAgent: req.headers['user-agent'], ipAddress: req.ip, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  });

  logger.info('User logged in', { userId: user.id, role: user.role });
  audit({ actorId: user.id, tenantId: user.tenantId ?? undefined, action: AuditAction.USER_LOGIN, entityType: 'User', entityId: user.id, description: `User logged in: ${user.email}`, ipAddress: req.ip });
  sendSuccess(res, { user: safeUser(user, user.candidate?.id ?? null), tokens: { accessToken, refreshToken } }, 'Login successful');
}

// ─── Refresh token ────────────────────────────────────────────────────────────
export async function refreshToken(req: AuthRequest, res: Response): Promise<void> {
  const { refreshToken: token } = req.body;
  if (!token) { sendBadRequest(res, 'refreshToken is required'); return; }

  try {
    const payload = verifyRefreshToken(token);
    const session = await prisma.session.findUnique({ where: { refreshToken: token } });
    if (!session || session.expiresAt < new Date()) { sendUnauthorized(res, 'Refresh token expired or invalid'); return; }

    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { candidate: { select: { id: true } } } });
    if (!user || !user.isActive) { sendUnauthorized(res, 'User not found'); return; }

    const accessToken = generateAccessToken({ id: user.id, email: user.email, role: user.role as Role, tenantId: user.tenantId, candidateId: user.candidate?.id ?? null });
    sendSuccess(res, { accessToken }, 'Token refreshed');
  } catch {
    sendUnauthorized(res, 'Invalid refresh token');
  }
}

// ─── Logout ───────────────────────────────────────────────────────────────────
export async function logout(req: AuthRequest, res: Response): Promise<void> {
  const { refreshToken: token } = req.body;
  if (token) await prisma.session.deleteMany({ where: { refreshToken: token } });
  sendSuccess(res, null, 'Logged out successfully');
}

// ─── Current user ─────────────────────────────────────────────────────────────
export async function me(req: AuthRequest, res: Response): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      candidate: true,
      tenant:    { select: { id: true, name: true, slug: true, logo: true } },
    },
  });
  if (!user) { sendUnauthorized(res, 'User not found'); return; }
  sendSuccess(res, { ...safeUser(user, user.candidate?.id ?? null), tenant: user.tenant, candidate: user.candidate });
}

function safeUser(user: { id: string; email: string; firstName: string; lastName: string; role: string; tenantId: string | null; isActive: boolean; createdAt: Date }, candidateId: string | null | undefined) {
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, tenantId: user.tenantId, candidateId: candidateId ?? null, isActive: user.isActive, createdAt: user.createdAt };
}

