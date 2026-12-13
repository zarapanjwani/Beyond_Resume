import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { createLimiter, ipKey } from '../middleware/rateLimit.js';
import { logError } from '../services/errorLogService.js';
import { verifyAccessToken, ACCESS_COOKIE } from '../utils/tokens.js';

export const clientErrorsRouter = Router();

const limiter = createLimiter({ windowMs: 60_000, limit: 10, keyGenerator: ipKey });
const body = z.object({ message: z.string().trim().min(1).max(300), route: z.string().trim().max(200).default('/'), kind: z.enum(['crash', 'script', 'network']).default('script') }).strict();

/** Browser-side problems (crashes, script errors). Public on purpose, but small, validated and rate limited. */
clientErrorsRouter.post('/', limiter, validate({ body }), h(async (req, res) => {
  const b = req.body as z.infer<typeof body>;
  const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  const userId = token ? verifyAccessToken(token)?.sub : undefined;
  await logError({ source: 'client', code: b.kind.toUpperCase(), route: b.route, message: b.message, userId });
  res.status(204).end();
}));
