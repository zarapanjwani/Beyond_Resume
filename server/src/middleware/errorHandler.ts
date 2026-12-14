import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { zodFields } from './validate.js';
import { logger } from '../config/logger.js';
import { logError } from '../services/errorLogService.js';
import { isBusyError } from '../db/pool.js';

/** Problems users actually hit. Plain validation mistakes and sign-in noise are left out. */
const LOGGED_CODES = new Set(['INSUFFICIENT_CREDITS', 'DAILY_LIMIT_REACHED', 'FILE_INVALID', 'NO_RESUME', 'RATE_LIMITED', 'AI_UNAVAILABLE', 'AI_INVALID_OUTPUT', 'BUSY', 'CONFLICT']);

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 'Route not found.'));
};

/**
 * One place that turns every error into the standard response shape.
 * Internal details (stack traces, SQL errors) are logged, never sent to the client.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof ZodError) {
    const fields = zodFields(err);
    return void res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: Object.values(fields)[0] ?? 'Invalid request.', fields },
    });
  }

  if (err instanceof AppError) {
    if ((err.status >= 500 || LOGGED_CODES.has(err.code)) && !req.originalUrl.startsWith('/api/v1/admin')) {
      void logError({ source: 'server', code: err.code, status: err.status, route: req.originalUrl, message: err.message, userId: req.user?.id });
    }
    return void res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }), ...(err.details && { details: err.details }) },
    });
  }

  // Malformed JSON body, payload too large, etc. (thrown by body-parser)
  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status && status >= 400 && status < 500) {
    return void res.status(status).json({
      error: { code: 'VALIDATION_ERROR', message: status === 413 ? 'Request is too large.' : 'Invalid request.' },
    });
  }

  // Database still full after waiting (see db/pool.ts). Nothing was saved, so the browser may safely
  // send the request again: it waits and retries on UNAVAILABLE instead of showing an error.
  if (isBusyError(err)) {
    logger.warn({ method: req.method, url: req.originalUrl }, 'Database busy after waiting');
    res.setHeader('Retry-After', '3');
    return void res.status(503).json({ error: { code: 'UNAVAILABLE', message: 'Many people are using the app right now. Please try again in a minute.' } });
  }

  logger.error({ err, method: req.method, url: req.originalUrl }, 'Unhandled error');
  void logError({ source: 'server', code: 'INTERNAL', status: 500, route: req.originalUrl, message: 'Unhandled server error', userId: req.user?.id });
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
};
