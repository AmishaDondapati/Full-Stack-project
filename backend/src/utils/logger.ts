import winston from 'winston';
import { env } from '../config/env';

// ─── Winston logger ───────────────────────────────────────────────────────────
// Structured JSON logging in production.
// Colorized, human-readable output in development.
// Sensitive fields (password, token, secret) are never logged.

const sensitiveFields = new Set(['password', 'token', 'secret', 'apiKey', 'authorization']);

function sanitizeLog(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (sensitiveFields.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeLog(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

const developmentFormat = winston.format.combine(
  winston.format.timestamp({ format: 'HH:mm:ss.SSS' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(sanitizeLog(meta as Record<string, unknown>))}` : '';
    return `${timestamp} [${level}] ${message}${metaStr}`;
  })
);

const productionFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

export const logger = winston.createLogger({
  level: env.isDevelopment ? 'debug' : 'info',
  format: env.isDevelopment ? developmentFormat : productionFormat,
  transports: [
    new winston.transports.Console(),
    // In production you'd add file or external transport here
  ],
  exitOnError: false,
});
