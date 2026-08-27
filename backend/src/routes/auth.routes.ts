import { Router } from 'express';
import { registerCandidate, registerCompany, login, logout, me, refreshToken } from '../controllers/auth.controller';
import { googleRedirect, googleCallback } from '../controllers/googleAuth.controller';
import { authenticate } from '../middleware/auth';
import { authLimiter, registrationLimiter } from '../middleware/rateLimiter';

const router = Router();

// ── Email / Password auth ─────────────────────────────────────────────────────
router.post('/register',          registrationLimiter, registerCandidate);
router.post('/company/register',  registrationLimiter, registerCompany);
router.post('/login',             authLimiter, login);
router.post('/logout',            logout);
router.post('/refresh',           refreshToken);
router.get('/me',                 authenticate, me);

// ── Google OAuth 2.0 ─────────────────────────────────────────────────────────
// Step 1 — redirect browser to Google consent screen
router.get('/google',             googleRedirect);

// Step 2 — Google redirects back here after user authenticates
// This route must exactly match the Authorized Redirect URI in Google Cloud Console:
//   http://localhost:5000/api/v1/auth/google/callback
router.get('/google/callback',    googleCallback);

export default router;
