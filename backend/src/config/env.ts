import dotenv from 'dotenv';
import path from 'path';

// Load .env: try backend-local first, then project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// =============================================================================
// Centralised environment configuration
//
// ALL env vars are accessed through this object — never raw process.env.
// This gives a single place to validate, document and type all config.
//
// Rules:
//   requireEnv()       → ALWAYS required (app throws at startup if missing)
//   productionEnv()    → Required when NODE_ENV=production, optional in dev
//   optionalEnv()      → Has a safe default, never throws
// =============================================================================

const isProduction = (process.env.NODE_ENV ?? 'development') === 'production';

/** Always required — throws immediately at startup with a clear message */
function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val || val.trim() === '') {
    throw new Error(
      `\n❌  Missing required environment variable: ${key}\n` +
      `    Add it to your .env file or ECS Task Definition.\n` +
      `    See .env.example for documentation.\n`,
    );
  }
  return val.trim();
}

/** Required in production — throws only when NODE_ENV=production */
function productionEnv(key: string, devDefault: string): string {
  const val = process.env[key];
  if (isProduction && (!val || val.trim() === '')) {
    throw new Error(
      `\n❌  Missing required PRODUCTION environment variable: ${key}\n` +
      `    This variable is optional in development but REQUIRED in production.\n` +
      `    Add it to your ECS Task Definition or .env.production.\n` +
      `    See .env.example for documentation.\n`,
    );
  }
  return val?.trim() || devDefault;
}

/** Optional — returns the fallback if the variable is absent or empty */
function optionalEnv(key: string, fallback: string): string {
  return process.env[key]?.trim() || fallback;
}

// =============================================================================
// Validate JWT secrets are not left as obvious dev placeholders in production
// =============================================================================
function validateProductionSecrets(): void {
  if (!isProduction) return;

  const weakPatterns = ['dev_', 'change_this', 'change_me', 'your_secret', 'example'];
  const secretKeys   = ['JWT_SECRET', 'REFRESH_TOKEN_SECRET', 'WEBHOOK_SECRET'];

  for (const key of secretKeys) {
    const val = process.env[key] ?? '';
    if (weakPatterns.some(p => val.toLowerCase().includes(p))) {
      throw new Error(
        `\n❌  Weak/placeholder value detected for ${key} in production.\n` +
        `    Generate a strong secret: openssl rand -base64 64\n`,
      );
    }
    if (val.length < 32) {
      throw new Error(
        `\n❌  ${key} must be at least 32 characters in production.\n` +
        `    Current length: ${val.length}.\n`,
      );
    }
  }
}

validateProductionSecrets();

// =============================================================================
// Exported configuration object
// =============================================================================
export const env = {
  // ── Server ──────────────────────────────────────────────────────────────
  PORT:     parseInt(optionalEnv('PORT', '5000'), 10),
  NODE_ENV: optionalEnv('NODE_ENV', 'development'),

  // ── Database ────────────────────────────────────────────────────────────
  DATABASE_URL: requireEnv('DATABASE_URL'),

  // ── JWT ─────────────────────────────────────────────────────────────────
  JWT_SECRET:               requireEnv('JWT_SECRET'),
  JWT_EXPIRES_IN:           optionalEnv('JWT_EXPIRES_IN', '15m'),
  REFRESH_TOKEN_SECRET:     requireEnv('REFRESH_TOKEN_SECRET'),
  REFRESH_TOKEN_EXPIRES_IN: optionalEnv('REFRESH_TOKEN_EXPIRES_IN', '7d'),

  // ── Redis ────────────────────────────────────────────────────────────────
  REDIS_URL: optionalEnv('REDIS_URL', 'redis://localhost:6379'),

  // ── CORS ─────────────────────────────────────────────────────────────────
  FRONTEND_URL:  optionalEnv('FRONTEND_URL', 'http://localhost:3000'),
  CORS_ORIGINS:  optionalEnv('CORS_ORIGINS', 'http://localhost:3000,http://localhost:5000'),

  // ── AI ───────────────────────────────────────────────────────────────────
  AI_API_KEY:  optionalEnv('AI_API_KEY', ''),
  AI_MODEL:    optionalEnv('AI_MODEL', 'gpt-4o-mini'),
  AI_BASE_URL: optionalEnv('AI_BASE_URL', 'https://api.openai.com/v1'),

  // ── File storage ─────────────────────────────────────────────────────────
  UPLOAD_DIR:       optionalEnv('UPLOAD_DIR', './uploads'),
  MAX_FILE_SIZE_MB: parseInt(optionalEnv('MAX_FILE_SIZE_MB', '10'), 10),

  // ── CDN ──────────────────────────────────────────────────────────────────
  CDN_CACHE_MAX_AGE: parseInt(optionalEnv('CDN_CACHE_MAX_AGE', '31536000'), 10),

  // ── AWS ──────────────────────────────────────────────────────────────────
  AWS_REGION:            optionalEnv('AWS_REGION', 'ap-south-1'),
  AWS_ACCESS_KEY_ID:     optionalEnv('AWS_ACCESS_KEY_ID', ''),
  AWS_SECRET_ACCESS_KEY: optionalEnv('AWS_SECRET_ACCESS_KEY', ''),
  AWS_S3_BUCKET:         optionalEnv('AWS_S3_BUCKET', ''),

  // ── Webhooks ──────────────────────────────────────────────────────────────
  WEBHOOK_SECRET: optionalEnv('WEBHOOK_SECRET', 'dev-webhook-secret'),

  // ── Google OAuth ─────────────────────────────────────────────────────────
  GOOGLE_CLIENT_ID:     optionalEnv('GOOGLE_CLIENT_ID', ''),
  GOOGLE_CLIENT_SECRET: optionalEnv('GOOGLE_CLIENT_SECRET', ''),
  GOOGLE_REDIRECT_URI:  optionalEnv('GOOGLE_REDIRECT_URI', 'http://localhost:5000/api/v1/auth/google/callback'),

  // ── Rate limiting ────────────────────────────────────────────────────────
  RATE_LIMIT_WINDOW_MS: parseInt(optionalEnv('RATE_LIMIT_WINDOW_MS', '900000'), 10),
  RATE_LIMIT_MAX:       parseInt(optionalEnv('RATE_LIMIT_MAX_REQUESTS', '100'), 10),

  // ── Convenience flags ────────────────────────────────────────────────────
  isDevelopment: optionalEnv('NODE_ENV', 'development') === 'development',
  isProduction:  optionalEnv('NODE_ENV', 'development') === 'production',
  isTest:        optionalEnv('NODE_ENV', 'development') === 'test',
} as const;
