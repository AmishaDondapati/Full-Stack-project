import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger';
import { AuthRequest } from '../types';

// ─── Request Logging Middleware ───────────────────────────────────────────────
// Assigns a unique requestId to every request.
// Logs: timestamp, method, path, statusCode, responseTime, userId, tenantId.
// Sensitive fields (Authorization header, passwords) are NEVER logged.

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthRequest;

  // Assign request ID — reuse client-provided one if present (for tracing)
  const requestId = (req.headers['x-request-id'] as string) ?? uuidv4();
  authReq.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  const startTime = Date.now();
  const { method, originalUrl } = req;

  // Log request arrival
  logger.debug('→ Incoming request', {
    requestId,
    method,
    path: originalUrl,
  });

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const { statusCode } = res;

    const logData = {
      requestId,
      method,
      path: originalUrl,
      statusCode,
      duration: `${duration}ms`,
      ...(authReq.user?.id && { userId: authReq.user.id }),
      ...(authReq.user?.tenantId && { tenantId: authReq.user.tenantId }),
    };

    if (statusCode >= 500) {
      logger.error('← Response', logData);
    } else if (statusCode >= 400) {
      logger.warn('← Response', logData);
    } else {
      logger.info('← Response', logData);
    }
  });

  next();
}
