import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';
import { createApp } from './app.js';
import { closeBrowser } from './services/pdfService.js';
import { startDiscovery, stopDiscovery } from './discovery/runner.js';

async function main() {
  await runMigrations();
  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info(`Server listening on port ${env.PORT}`));
  // Slightly above the usual 60 s proxy timeout, so proxies never reuse a connection we already closed.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 70_000;
  server.requestTimeout = 120_000;
  // Job discovery runs inside the server on its own schedule, so the website does not need to be open.
  startDiscovery().catch((err) => logger.error({ err }, 'Job discovery could not start'));

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    stopDiscovery();
    server.close(async () => {
      await closeBrowser().catch(() => undefined);
      await pool.end().catch(() => undefined);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled promise rejection'));
// State may be broken after an uncaught exception. Exit and let the host restart us.
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

main().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
