/**
 * Keeps a serverless function alive until `work` finishes, even after the response was sent.
 * On Vercel this is the platform's waitUntil (the same lookup @vercel/functions does).
 * On a normal server the process stays up anyway, so it does nothing extra.
 */
type Ctx = { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined };

export function keepAlive(work: Promise<unknown>): void {
  const safe = work.catch(() => undefined);
  const ctx = (globalThis as unknown as Record<symbol, Ctx | undefined>)[Symbol.for('@vercel/request-context')];
  ctx?.get?.()?.waitUntil?.(safe);
}
