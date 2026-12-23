import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError(
      404,
      'ROUTE_NOT_FOUND',
      `Endpoint ${req.method} ${req.originalUrl} does not exist.`
    )
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      message: err.message,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 10 MB size limit.'
        : err.message;
    res.status(400).json({
      message,
      error: {
        code: 'UPLOAD_ERROR',
        message,
      },
    });
    return;
  }

  const dbErr = err as { code?: string; detail?: string; meta?: unknown; message?: string };
  if (dbErr?.code === '23505' || dbErr?.code === 'P2002') {
    res.status(409).json({
      message: 'A record with these unique details already exists.',
      error: {
        code: 'DUPLICATE_CONFLICT',
        message: 'A record with these unique details already exists.',
        ...(env.NODE_ENV !== 'production' ? { detail: dbErr.detail ?? dbErr.meta } : {}),
      },
    });
    return;
  }

  if (dbErr?.code === 'P2025') {
    res.status(404).json({
      message: 'Requested record was not found.',
      error: {
        code: 'NOT_FOUND',
        message: 'Requested record was not found.',
      },
    });
    return;
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err instanceof Error
        ? err.message
        : 'Unexpected server error.';

  if (env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  res.status(500).json({
    message,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
  });
}
