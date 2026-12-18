import type { Logger } from '@fileflow/shared';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

interface ErrorResponse {
  statusCode: number;
  message: string;
}

function toErrorResponse(error: unknown): ErrorResponse {
  if (error instanceof ZodError) {
    return { statusCode: 400, message: error.issues[0]?.message ?? 'Invalid request' };
  }
  if (error instanceof Error && 'statusCode' in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode >= 400 && statusCode < 500) return { statusCode, message: error.message };
  }
  return { statusCode: 500, message: 'Something went wrong' };
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, _req, res, next) => {
    if (res.headersSent) return next(error);

    const { statusCode, message } = toErrorResponse(error);
    if (statusCode === 500) {
      logger.error({ err: error, jobId: res.locals.jobId }, 'Request failed');
    }
    res.status(statusCode).json({ message });
  };
}
