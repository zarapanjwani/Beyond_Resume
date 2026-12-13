import type { Provider, ProviderError } from './types.js';

/**
 * A short "rest" for a key+model that just failed, so the next requests skip it
 * instead of waiting for it to fail again. Memory only: it resets when the server restarts.
 */
const until = new Map<string, number>();

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export const isCoolingDown = (p: Provider, now = Date.now()) => (until.get(p.id ?? '') ?? 0) > now;

export function resetCooldowns() {
  until.clear();
}

/** How long to rest a provider after this error. 0 means do not rest (the request itself was the problem). */
export function cooldownFor(e: ProviderError): number {
  switch (e.kind) {
    case 'rate_limit':
      // Limit reached. Use the provider's hint if given, otherwise try again in 2 minutes.
      return Math.min(Math.max(e.opts.retryAfterMs ?? 2 * MINUTE, 30 * SECOND), 10 * MINUTE);
    case 'server':
    case 'timeout':
      return 20 * SECOND;
    case 'client':
      // Wrong or blocked key (401/403) or unknown model (404): retrying soon will not help.
      return e.opts.status === 401 || e.opts.status === 403 || e.opts.status === 404 ? 30 * MINUTE : 0;
    default:
      return 0;
  }
}

export function restProvider(p: Provider, e: ProviderError): number {
  const ms = cooldownFor(e);
  if (ms > 0 && p.id) until.set(p.id, Date.now() + ms);
  return ms;
}
