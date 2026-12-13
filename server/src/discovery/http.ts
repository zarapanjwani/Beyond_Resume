/** Polite HTTP for job sources: timeouts, a small retry with back-off, and robots.txt for web pages. */

export type Fetcher = typeof fetch;
export const USER_AGENT = 'BeyondResume-JobDiscovery/1.0 (self-hosted job search; respects robots.txt)';
const TIMEOUT_MS = 15_000;

export class SourceError extends Error {
  constructor(message: string, public status?: number) { super(message); this.name = 'SourceError'; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with timeout. Retries twice on network errors, 429 and 5xx; never on 4xx (a wrong board name will not fix itself). */
export async function getRaw(f: Fetcher, url: string, accept = 'application/json', retries = 2, extraHeaders: Record<string, string> = {}): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(800 * 2 ** (attempt - 1));
    try {
      const res = await f(url, { headers: { Accept: accept, 'User-Agent': USER_AGENT, ...extraHeaders }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) { last = new SourceError(`HTTP ${res.status}`, res.status); continue; }
      throw new SourceError(res.status === 404 ? 'Not found (check the board name or URL)' : `HTTP ${res.status}`, res.status);
    } catch (err) {
      if (err instanceof SourceError && err.status && err.status < 500 && err.status !== 429) throw err;
      last = err;
    }
  }
  if (last instanceof SourceError) throw last;
  throw new SourceError(last instanceof Error && last.name === 'TimeoutError' ? 'Timed out' : 'Could not connect');
}

export async function getJson<T>(f: Fetcher, url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await getRaw(f, url, 'application/json', 2, headers);
  try {
    return (await res.json()) as T;
  } catch {
    throw new SourceError('The source did not return valid JSON');
  }
}

/* ------------------------------------------------------------------ robots.txt */

const robotsCache = new Map<string, { at: number; rules: Array<{ allow: boolean; path: string }> | 'all' | 'none' }>();

/** Rules for our agent (or *) from a robots.txt body. Exported for tests. */
export function parseRobots(body: string): Array<{ allow: boolean; path: string }> {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
  let cur: { agents: string[]; rules: Array<{ allow: boolean; path: string }> } | null = null;
  let lastWasAgent = false;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const val = m[2]!.trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if ((key === 'allow' || key === 'disallow') && cur) {
      lastWasAgent = false;
      if (val || key === 'allow') cur.rules.push({ allow: key === 'allow', path: val });
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a.length > 2 && a !== '*' && 'beyondresume-jobdiscovery'.includes(a)));
  return (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
}

/** Longest matching rule wins, as in RFC 9309. Supports * and $ in paths. */
export function robotsAllows(rules: Array<{ allow: boolean; path: string }>, path: string): boolean {
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (!r.path) continue;
    const re = new RegExp(`^${r.path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$')}`);
    if (re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length };
  }
  return best ? best.allow : true;
}

export async function allowedByRobots(f: Fetcher, url: string): Promise<boolean> {
  const u = new URL(url);
  const hit = robotsCache.get(u.origin);
  let rules = hit && Date.now() - hit.at < 24 * 3_600_000 ? hit.rules : null;
  if (!rules) {
    try {
      const res = await f(`${u.origin}/robots.txt`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      // No robots.txt means no rules. A server error means "stay away for now".
      rules = res.ok ? parseRobots(await res.text()) : res.status >= 500 ? 'none' : 'all';
    } catch {
      rules = 'none';
    }
    robotsCache.set(u.origin, { at: Date.now(), rules });
  }
  if (rules === 'all') return true;
  if (rules === 'none') return false;
  return robotsAllows(rules, `${u.pathname}${u.search}`);
}
