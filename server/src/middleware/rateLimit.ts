import rateLimit, { type Options } from 'express-rate-limit';
import type { Request } from 'express';

const MESSAGE = 'Too many requests. Please wait a minute and try again.';

/** Factory so each module can create its own limiter with the standard error shape. */
export function createLimiter(opts: { windowMs: number; limit: number; keyGenerator?: Options['keyGenerator']; message?: string }) {
  return rateLimit({
    windowMs: opts.windowMs,
    limit: opts.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: opts.keyGenerator,
    validate: { keyGeneratorIpFallback: false },
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: opts.message ?? MESSAGE } });
    },
  });
}

/** Safe per-IP key (works with IPv6 as-is). */
export const ipKey = (req: Request) => req.ip ?? 'unknown';

/** Broad safety net for the whole API. Stricter limits are added per route. */
export const globalLimiter = createLimiter({ windowMs: 60_000, limit: 300, keyGenerator: ipKey });
