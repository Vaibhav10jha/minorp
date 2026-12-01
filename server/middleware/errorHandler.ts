import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../utils/apiResponse';

export class AppError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.message, err.statusCode, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    sendError(res, details[0]?.message || 'Validation failed', 400, details);
    return;
  }

  const anyErr = err as any;
  if (anyErr?.code === 11000) {
    const field = Object.keys(anyErr.keyPattern || {})[0] || 'record';
    sendError(res, `Duplicate ${field} already exists.`, 409);
    return;
  }

  if (anyErr?.name === 'CastError') {
    sendError(res, 'Invalid resource identifier.', 400);
    return;
  }

  console.error('[MaterialX Error]', err);
  sendError(res, 'Internal server error', 500);
}
