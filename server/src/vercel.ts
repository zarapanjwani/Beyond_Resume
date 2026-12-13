import type { IncomingMessage, ServerResponse } from 'node:http';
import { logger } from './config/logger.js';
import { runMigrations } from './db/migrate.js';
import { closeStaleRuns, seedDiscovery } from './discovery/runner.js';
import { createApp } from './app.js';

/**
 * Entry point for Vercel (serverless). Used by api/index.js at the project root.
 * Each new instance applies pending migrations and seeds the job sources once, then serves
 * the same Express app as the normal server. There is no in-process scheduler here:
 * job refresh comes from /api/v1/cron/discovery (Vercel Cron).
 */
const app = createApp();
let ready: Promise<void> | null = null;

function init(): Promise<void> {
  ready ??= (async () => {
    await runMigrations();
    await seedDiscovery();
    await closeStaleRuns(10); // a Vercel function lives at most 5 minutes
  })().catch((err) => {
    ready = null; // try again on the next request
    // The reason goes in the message itself: Vercel's log viewer folds the err object away.
    // Any connection string is blanked so a password can never reach the logs.
    const e = err as { code?: string; message?: string };
    const reason = `${e?.code ?? ''} ${e?.message ?? String(err)}`.replace(/postgres(ql)?:\/\/\S+/gi, '[database url]').trim();
    logger.error({ err }, `Startup on Vercel failed: ${reason}`);
    throw err;
  });
  return ready;
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled promise rejection'));

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await init();
  } catch {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'The service is starting. Try again in a moment.' } }));
    return;
  }
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
