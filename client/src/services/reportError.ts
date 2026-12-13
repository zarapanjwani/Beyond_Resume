/** Sends browser-side problems to the server so the founder can see them. No personal data: a short message and the page pattern only. */
let sent = 0;
const MAX_PER_PAGE_LOAD = 5;
const seen = new Set<string>();
const IGNORED = /ResizeObserver loop|^Script error\.?$|Loading chunk|Failed to fetch dynamically imported module|AbortError/i;

export function reportError(message: string, kind: 'crash' | 'script' = 'script'): void {
  try {
    const msg = String(message || '').slice(0, 280);
    if (!msg || IGNORED.test(msg) || sent >= MAX_PER_PAGE_LOAD || seen.has(msg)) return;
    seen.add(msg);
    sent++;
    void fetch('/api/v1/client-errors', {
      method: 'POST',
      keepalive: true,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify({ message: msg, route: window.location.pathname, kind }),
    }).catch(() => undefined);
  } catch {
    /* reporting must never throw */
  }
}

export function installGlobalErrorReporting(): void {
  window.addEventListener('error', (e) => reportError(e.message || 'Script error'));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason instanceof Error ? e.reason.message : String(e.reason ?? 'Unhandled rejection')));
}
