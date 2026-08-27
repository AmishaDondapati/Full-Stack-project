import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { sendTooManyRequests } from '../utils/apiResponse';

// ─── Rate Limiting Middleware ─────────────────────────────────────────────────
// Redis-backed rate limiting for protection against abuse.
// Different limits for different endpoint types.
// NOTE: In Phase 12 we'll switch from in-memory to Redis store.
//       For now we use in-memory (same API — just swap the store option).

function createLimiter(windowMs: number, max: number, message?: string) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      sendTooManyRequests(res, message ?? 'Too many requests, please try again later');
    },
  });
}

// General API rate limit
export const generalLimiter = createLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.RATE_LIMIT_MAX,
  'Too many requests from this IP'
);

// Strict limit for authentication endpoints (brute-force protection)
export const authLimiter = createLimiter(
  15 * 60 * 1000, // 15 minutes
  10,             // 10 attempts per 15 minutes
  'Too many login attempts. Please wait 15 minutes before trying again'
);

// Limit for registration (prevent mass account creation)
export const registrationLimiter = createLimiter(
  60 * 60 * 1000, // 1 hour
  5,              // 5 registrations per hour per IP
  'Too many registration attempts from this IP'
);

// Limit for AI endpoints (expensive — protect costs)
export const aiLimiter = createLimiter(
  60 * 1000, // 1 minute
  10,        // 10 AI requests per minute per IP
  'AI request rate limit exceeded. Please wait before making more AI requests'
);

// Limit for resume uploads
export const uploadLimiter = createLimiter(
  60 * 60 * 1000, // 1 hour
  20,             // 20 uploads per hour per IP
  'Upload limit exceeded. Please wait before uploading again'
);
