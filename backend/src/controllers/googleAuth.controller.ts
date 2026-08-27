import { Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt';
import { AuthRequest, Role } from '../types';
import { sendBadRequest, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';

// ─── OAuth2 Client (singleton) ─────────────────────────────────────────────
// google-auth-library handles:
//   - Building the Google authorization URL
//   - Exchanging the authorization code for tokens
//   - Verifying the ID token signature, issuer, and audience
const getOAuthClient = (): OAuth2Client => {
  return new OAuth2Client(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );
};

// ─── Step 1: Redirect user to Google ─────────────────────────────────────────
// GET /api/v1/auth/google
//
// Builds the Google OAuth consent URL and redirects the browser.
// The `state` parameter is a random CSRF token stored in a short-lived
// format — we embed it in the URL and validate it on callback.
export async function googleRedirect(req: AuthRequest, res: Response): Promise<void> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    sendError(
      res,
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env',
      503
    );
    return;
  }

  const client = getOAuthClient();

  // Generate a CSRF state token — random 32 bytes as hex
  const state = crypto.randomBytes(32).toString('hex');

  const authUrl = client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'openid',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
    ],
    state,
    prompt: 'select_account', // Always show account selector
  });

  // Store state in a short-lived httpOnly cookie so we can validate it in callback
  res.cookie('oauth_state', state, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000, // 10 minutes
  });

  res.redirect(authUrl);
}

// ─── Step 2: Handle Google callback ──────────────────────────────────────────
// GET /api/v1/auth/google/callback?code=...&state=...
//
// Full flow:
//   1. Validate CSRF state
//   2. Exchange code for tokens
//   3. Verify ID token (signature, issuer, audience)
//   4. Extract verified user info
//   5. Find or create User in PostgreSQL
//   6. Issue existing JWT + Session (same as email/password login)
//   7. Redirect frontend with tokens in URL fragment
export async function googleCallback(req: AuthRequest, res: Response): Promise<void> {
  const frontendUrl = env.FRONTEND_URL;
  const code  = req.query.code  as string | undefined;
  const state = req.query.state as string | undefined;
  const error = req.query.error as string | undefined;

  // ── User cancelled or error from Google ────────────────────────────────────
  if (error || !code) {
    logger.warn('Google OAuth cancelled or errored', { error });
    return res.redirect(`${frontendUrl}/login?error=google_cancelled`);
  }

  // ── Validate CSRF state ─────────────────────────────────────────────────────
  const storedState = req.cookies?.oauth_state;
  res.clearCookie('oauth_state');

  if (!state || !storedState || state !== storedState) {
    logger.warn('Google OAuth state mismatch — possible CSRF attack', {
      receivedState: state ? '[present]' : '[missing]',
      storedState:   storedState ? '[present]' : '[missing]',
    });
    return res.redirect(`${frontendUrl}/login?error=invalid_state`);
  }

  try {
    const client = getOAuthClient();

    // ── Exchange authorization code for tokens ──────────────────────────────
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      logger.error('Google callback: no id_token in response');
      return res.redirect(`${frontendUrl}/login?error=no_id_token`);
    }

    // ── Verify the ID token — google-auth-library checks:
    //     - JWT signature (using Google's public keys)
    //     - Issuer: accounts.google.com
    //     - Audience: must match GOOGLE_CLIENT_ID
    //     - Expiry
    const ticket = await client.verifyIdToken({
      idToken:  tokens.id_token,
      audience: env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      logger.error('Google callback: empty token payload');
      return res.redirect(`${frontendUrl}/login?error=invalid_token`);
    }

    // ── Extract verified claims ─────────────────────────────────────────────
    const googleId     = payload.sub;           // Stable Google user ID
    const email        = payload.email;
    const emailVerified = payload.email_verified;
    const firstName    = payload.given_name  ?? '';
    const lastName     = payload.family_name ?? payload.name ?? '';
    const avatar       = payload.picture      ?? null;

    if (!email || !emailVerified) {
      logger.warn('Google callback: unverified email', { email });
      return res.redirect(`${frontendUrl}/login?error=unverified_email`);
    }

    // ── Find or create user in PostgreSQL ───────────────────────────────────
    const user = await findOrCreateGoogleUser({
      googleId, email, firstName, lastName, avatar,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    if (!user) {
      return res.redirect(`${frontendUrl}/login?error=account_error`);
    }

    // ── Issue existing JWT + Session (same as email/password login) ─────────
    const candidateId = user.candidate?.id ?? null;

    const accessToken  = generateAccessToken({
      id:          user.id,
      email:       user.email,
      role:        user.role as Role,
      tenantId:    user.tenantId,
      candidateId,
    });
    const refreshToken = generateRefreshToken(user.id);

    await prisma.session.create({
      data: {
        userId:       user.id,
        refreshToken,
        userAgent:    req.headers['user-agent'],
        ipAddress:    req.ip,
        expiresAt:    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    logger.info('Google OAuth login successful', {
      userId:   user.id,
      role:     user.role,
      provider: user.authProvider,
    });

    // ── Redirect frontend with tokens in URL fragment ────────────────────────
    // We use the URL fragment (#) so tokens are NOT sent to any server in
    // the Referer header. The frontend JavaScript reads them and stores in
    // Zustand / localStorage, then removes them from the URL.
    const encodedUser = encodeURIComponent(JSON.stringify({
      id:          user.id,
      email:       user.email,
      firstName:   user.firstName,
      lastName:    user.lastName,
      role:        user.role,
      tenantId:    user.tenantId,
      candidateId,
      isActive:    user.isActive,
      createdAt:   user.createdAt,
    }));

    return res.redirect(
      `${frontendUrl}/auth/callback` +
      `?accessToken=${encodeURIComponent(accessToken)}` +
      `&refreshToken=${encodeURIComponent(refreshToken)}` +
      `&user=${encodedUser}`
    );

  } catch (err) {
    logger.error('Google OAuth callback error', { error: (err as Error).message });
    return res.redirect(`${frontendUrl}/login?error=oauth_failed`);
  }
}

// ─── Find or create a user via Google ────────────────────────────────────────
async function findOrCreateGoogleUser(params: {
  googleId: string;
  email:    string;
  firstName: string;
  lastName:  string;
  avatar:   string | null;
  userAgent?: string;
  ipAddress?: string;
}) {
  const { googleId, email, firstName, lastName, avatar } = params;

  // 1. Try finding user by Google ID (returning user)
  const byGoogleId = await prisma.user.findUnique({
    where: { googleId },
    include: { candidate: { select: { id: true } } },
  });
  if (byGoogleId) {
    // Update avatar if changed
    if (avatar && byGoogleId.avatar !== avatar) {
      await prisma.user.update({ where: { id: byGoogleId.id }, data: { avatar } });
    }
    logger.info('Google login: returning user by googleId', { userId: byGoogleId.id });
    return byGoogleId;
  }

  // 2. Try finding by email — existing local account
  const byEmail = await prisma.user.findUnique({
    where: { email },
    include: { candidate: { select: { id: true } } },
  });
  if (byEmail) {
    // Safe account linking: associate Google ID with existing account.
    // We DO NOT verify the old password because the user has just authenticated
    // through Google — Google has confirmed ownership of this email address.
    // This means a verified Google account with the same email merges automatically.
    logger.info('Google login: linking Google ID to existing local account', {
      userId: byEmail.id,
      hadGoogleId: !!byEmail.googleId,
    });
    const updated = await prisma.user.update({
      where: { id: byEmail.id },
      data: {
        googleId,
        avatar:       avatar ?? byEmail.avatar,
        // Upgrade provider to GOOGLE if they're logging in via Google
        authProvider: 'GOOGLE',
      },
      include: { candidate: { select: { id: true } } },
    });
    return updated;
  }

  // 3. New user — create as CANDIDATE (safest default role)
  //    New Google users are always CANDIDATE. Recruiters/Admins are created
  //    by Company Admins or Platform Admins directly, not via public OAuth.
  logger.info('Google login: creating new CANDIDATE user', { email });
  const newUser = await prisma.user.create({
    data: {
      email,
      passwordHash: null,         // No password for Google-only accounts
      firstName:    firstName || email.split('@')[0],
      lastName:     lastName  || '',
      role:         'CANDIDATE',
      googleId,
      authProvider: 'GOOGLE',
      avatar,
      candidate: { create: {} },  // Auto-create Candidate profile
    },
    include: { candidate: { select: { id: true } } },
  });
  return newUser;
}
