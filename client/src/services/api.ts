/** Single API client. Cookies for auth, CSRF header on every request, one silent refresh on 401 (PRD 4.1, 7.3). */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
    public details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get refundMessage(): string | null {
    const m = (this.details as { refundMessage?: string | null }).refundMessage;
    return m ?? null;
  }
}

const BASE = '/api/v1';
const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/forgot-reset'];
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

let refreshing: Promise<boolean> | null = null;
let hadSession = false;
export const markSession = (v: boolean) => { hadSession = v; };

async function refresh(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'fetch' } })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: { data?: T; error?: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } | null = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const e = json?.error;
    throw new ApiError(e?.code ?? 'INTERNAL', e?.message ?? 'Something went wrong. Please try again.', res.status, e?.fields ?? {}, e?.details ?? {});
  }
  return (json?.data ?? null) as T;
}

export type RequestOptions = { body?: unknown; form?: FormData; signal?: AbortSignal };

/**
 * When the server is busy (many visitors at once) it answers 503 UNAVAILABLE without having done
 * anything, so the request is sent again after a pause: the visitor sees a longer load, not an error.
 * Reading requests (GET) are also retried after a network blip or a host error (502/504, or a crashed
 * serverless call). Changes (POST etc.) are only retried on UNAVAILABLE, so nothing is done twice.
 */
const RETRY_FOR_MS = 90_000;
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});

async function isServerBusy(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try { return (await res.clone().json())?.error?.code === 'UNAVAILABLE'; } catch { return false; }
}

async function send(method: string, path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { 'X-Requested-With': 'fetch' };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
  const reading = method === 'GET';
  const until = Date.now() + RETRY_FOR_MS;
  for (let wait = 1_000; ; wait = Math.min(wait * 1.6, 8_000)) {
    const delay = wait + Math.random() * 500;
    const canWait = Date.now() + delay < until;
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, { method, headers, body, credentials: 'include', signal: opts.signal });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      if (reading && canWait) { await pause(delay, opts.signal); continue; }
      throw new ApiError('NETWORK', 'We could not finish that just now. Please try again in a moment.', 0);
    }
    const hostError = reading && (res.status === 502 || res.status === 504 || (res.status === 500 && res.headers.has('x-vercel-error')));
    if (canWait && (hostError || (await isServerBusy(res)))) { await pause(delay, opts.signal); continue; }
    return res;
  }
}

export async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(method, path, opts);
  if (res.status === 401 && !AUTH_PATHS.includes(path)) {
    if (await refresh()) res = await send(method, path, opts);
    else if (hadSession) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  return parse<T>(res);
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  del: <T>(path: string, body?: unknown) => request<T>('DELETE', path, { body }),
  upload: <T>(path: string, form: FormData) => request<T>('POST', path, { form }),
  /** Raw response for file downloads and SSE (still sends cookies and the CSRF header). */
  raw: (method: string, path: string, opts: RequestOptions = {}) => send(method, path, opts),
};

export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  let res = await api.raw('GET', path);
  if (res.status === 401 && (await refresh())) res = await api.raw('GET', path);
  if (!res.ok) await parse(res);
  const cd = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
