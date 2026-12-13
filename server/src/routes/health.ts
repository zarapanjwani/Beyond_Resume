import { Router } from 'express';
import { checkDatabase } from '../db/pool.js';
import { env } from '../config/env.js';

export const healthRouter = Router();

/** Health check. Never returns secrets or configuration. */
healthRouter.get('/health', async (_req, res) => {
  const database = await checkDatabase();
  res.status(database ? 200 : 503).json({ data: { status: database ? 'ok' : 'degraded', database } });
});

/** Public settings the website needs: only the owner's contact links, which users are meant to see anyway. */
healthRouter.get('/config', (_req, res) => {
  res.json({ data: { contactLinkedinUrl: env.CONTACT_LINKEDIN_URL || null, contactEmail: env.CONTACT_EMAIL || null, registrationOpen: env.ALLOW_REGISTRATION } });
});
