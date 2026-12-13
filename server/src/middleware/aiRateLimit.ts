import { createLimiter, ipKey } from './rateLimit.js';

const userKey = (req: { user?: { id: string }; ip?: string }) => req.user?.id ?? ipKey(req as never);

/** Per-user limits for AI-backed endpoints, so free-tier quotas are shared fairly. */
export const aiPerMinute = createLimiter({ windowMs: 60_000, limit: 12, keyGenerator: userKey as never });
export const aiPerDay = createLimiter({
  windowMs: 24 * 3600_000,
  limit: 300,
  keyGenerator: userKey as never,
  message: 'You have reached the daily AI limit. Please try again tomorrow.',
});
export const aiLimits = [aiPerMinute, aiPerDay];

export const chatPerMinute = createLimiter({ windowMs: 60_000, limit: 15, keyGenerator: userKey as never });
export const chatPerDay = createLimiter({
  windowMs: 24 * 3600_000,
  limit: 200,
  keyGenerator: userKey as never,
  message: 'You have reached the daily chat limit. Please try again tomorrow.',
});

export const uploadPerHour = createLimiter({
  windowMs: 3600_000,
  limit: 10,
  keyGenerator: userKey as never,
  message: 'Too many uploads. Please try again in an hour.',
});

/** PDF creation runs a real browser, so it is limited per user. */
export const pdfLimiter = createLimiter({ windowMs: 60_000, limit: 10, keyGenerator: userKey as never });
