import type { RequestHandler } from 'express';
import { AppError } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence (PRD 4.1): cookies are SameSite=Lax and every state-changing
 * request must carry a custom header that a cross-site form cannot send.
 */
export const requireCustomHeader: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.get('X-Requested-With') !== 'fetch') {
    return next(new AppError('FORBIDDEN', 'Request rejected.'));
  }
  next();
};
