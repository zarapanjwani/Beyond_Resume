import { describe, it, expect } from 'vitest';
import { cronAuthorized } from '../src/routes/cron.js';
import { keepAlive } from '../src/utils/keepAlive.js';

describe('cron endpoint secret (Vercel Cron)', () => {
  const secret = 'a-long-random-cron-secret-123456';
  it('accepts only the exact bearer secret', () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized(secret, secret)).toBe(false);
    expect(cronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(cronAuthorized(undefined, secret)).toBe(false);
  });
  it('is switched off when no secret is set, even for an empty header', () => {
    expect(cronAuthorized('Bearer ', '')).toBe(false);
    expect(cronAuthorized(undefined, '')).toBe(false);
  });
});

describe('keepAlive', () => {
  const KEY = Symbol.for('@vercel/request-context');
  const g = globalThis as unknown as Record<symbol, unknown>;
  it('hands the work to Vercel waitUntil when running on Vercel', async () => {
    const seen: Promise<unknown>[] = [];
    g[KEY] = { get: () => ({ waitUntil: (p: Promise<unknown>) => seen.push(p) }) };
    keepAlive(Promise.resolve(1));
    expect(seen).toHaveLength(1);
    delete g[KEY];
  });
  it('does nothing elsewhere and never throws on a failed job', async () => {
    expect(() => keepAlive(Promise.reject(new Error('boom')))).not.toThrow();
  });
});
