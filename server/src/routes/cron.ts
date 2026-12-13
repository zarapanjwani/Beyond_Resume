import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { runDiscovery } from '../discovery/runner.js';
import { keepAlive } from '../utils/keepAlive.js';

export const cronRouter = Router();

const digest = (s: string) => createHash('sha256').update(s).digest();
/** Constant-time check of "Authorization: Bearer <CRON_SECRET>". */
export function cronAuthorized(header: string | undefined, secret: string): boolean {
  if (!secret) return false;
  return timingSafeEqual(digest(header ?? ''), digest(`Bearer ${secret}`));
}

/**
 * Job refresh for serverless hosting (Vercel Cron, or a free pinger such as cron-job.org).
 * Answers at once with 202 and keeps collecting in the background, so short pinger timeouts do not matter.
 * Looks like any unknown path (404) when CRON_SECRET is not set or the secret is wrong.
 */
cronRouter.get('/discovery', (req, res) => {
  if (!cronAuthorized(req.get('authorization'), env.CRON_SECRET)) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
    return;
  }
  if (!env.DISCOVERY_ENABLED) { res.status(200).json({ data: { started: false, reason: 'disabled' } }); return; }
  const r = runDiscovery('schedule');
  r.done
    .then((s) => logger.info({ runId: s.runId, status: s.status, newJobs: s.newJobs }, 'Cron job discovery finished'))
    .catch((err) => logger.error({ err: err instanceof Error ? err.message : err }, 'Cron job discovery failed'));
  keepAlive(r.done);
  res.status(202).json({ data: { started: r.started } });
});
