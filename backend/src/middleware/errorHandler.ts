import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { AuthRequest } from '../types';

// ─── Custom Application Errors ────────────────────────────────────────────────
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden — insufficient permissions') {
    super(message, 403);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

// ─── 404 handler ─────────────────────────────────────────────────────────────
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

// ─── Global error handler ─────────────────────────────────────────────────────
export function globalErrorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const authReq = req as AuthRequest;
  const requestId = authReq.requestId;

  // Prisma-specific errors
  const prismaMessage = getPrismaErrorMessage(err);
  const isSyntaxError = err instanceof SyntaxError;
  const message = prismaMessage ?? (isSyntaxError ? 'Invalid JSON in request body' : err.message);
  const statusCode = err instanceof AppError ? err.statusCode : (isSyntaxError ? 400 : 500);
  const isOperational = err instanceof AppError ? err.isOperational : isSyntaxError;

  logger.error('Unhandled error', {
    requestId,
    message,
    statusCode,
    // Only include stack trace in development
    ...(env.isDevelopment && { stack: err.stack }),
  });

  // Never expose internal details in production
  res.status(statusCode).json({
    success: false,
    message: isOperational ? message : 'An internal server error occurred',
    ...(env.isDevelopment && !isOperational && { stack: err.stack }),
  });
}

// Map Prisma errors to user-friendly messages
function getPrismaErrorMessage(err: Error): string | null {
  const code = (err as any).code;
  if (!code) return null;

  const prismaMessages: Record<string, string> = {
    P2002: 'A record with this value already exists',
    P2003: 'Referenced record does not exist',
    P2025: 'Record not found',
    P2016: 'Record not found',
  };

  return prismaMessages[code] ?? null;
}
