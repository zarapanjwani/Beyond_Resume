/** Separate, tiny client for the admin area so the normal user session logic is never involved. */
export class AdminError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1/admin${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'fetch', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AdminError('No connection.', 0);
  }
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { message?: string; fields?: Record<string, string> } } | null;
  if (!res.ok) throw new AdminError(json?.error?.message ?? 'Something went wrong.', res.status, json?.error?.fields ?? {});
  return json?.data as T;
}

export const adminApi = {
  get: <T>(p: string) => call<T>('GET', p),
  post: <T>(p: string, b?: unknown) => call<T>('POST', p, b ?? {}),
  put: <T>(p: string, b: unknown) => call<T>('PUT', p, b),
  del: <T>(p: string) => call<T>('DELETE', p),
};

export type Overview = {
  accounts: { real: number; test: number; all: number };
  includeTest: boolean;
  totals: { total: number; new7: number; new30: number; active1: number; active7: number; active30: number; never: number };
  daily: Array<{ day: string; signups: number; active: number }>;
  features: Array<{ type: string; total: number; last30: number; users30: number }>;
  creditsByAction: Array<{ action: string; spent: number; uses: number }>;
  refundsByReason: Array<{ reason: string; n: number }>;
  interviews30: { started: number; completed: number };
};
export type AdminUser = { id: string; name: string; email: string; created_at: string; last_login_at: string | null; last_seen_at: string | null; credits_balance: number; usage: Record<string, number> };
export type ErrorReport = {
  byRoute: Array<{ route: string; code: string; source: string; n: number; users: number; last_at: string; sample: string }>;
  perDay: Array<{ day: string; n: number }>;
  recent: Array<{ source: string; code: string; status: number | null; route: string; message: string; created_at: string }>;
};
export type AuditRow = { event: string; ip: string | null; detail: string | null; created_at: string };

/* job discovery */
export type DiscDashboard = {
  counts: { active: number; expired: number; closed: number; needsReview: number; new24h: number };
  lastRefreshAt: string | null; nextRefreshAt: string | null; runningSince: string | null;
  runs: Array<{ id: number; trigger: string; status: string; started_at: string; finished_at: string | null; sources: number; new_jobs: number; updated_jobs: number; expired_jobs: number; errors: number }>;
  errors: Array<{ created_at: string; message: string; source: string | null }>;
};
export type AdminSource = { id: number; kind: string; name: string; identifier: string; company: string | null; enabled: boolean; last_run_at: string | null; last_success_at: string | null; last_error: string | null; last_count: number | null; active_jobs: number; unavailable: string | null; fixed: boolean };
export type SourceKindInfo = { kind: string; label: string; hint: string; unavailable: string | null };
export type SourceTest = { ok: boolean; message: string; found: number; valid: number; sample: Array<{ title: string; company: string; location: string; workMode: string; skills: string[] }> };
export type AdminJob = { id: string; title: string; company: string; location: string; work_mode: string; employment_type: string; status: string; verification: string; posted_at: string | null; first_seen_at: string; last_checked_at: string; apply_url: string; fingerprint: string; source_name: string; source_kind: string; refs: number };
export type AdminJobFull = Omit<AdminJob, 'refs'> & {
  description: string; role_id: number | null; role_name: string | null; remote_region: string | null; exp_min: number | null; exp_max: number | null; skills: string[];
  salary_min: number | null; salary_max: number | null; salary_currency: string | null; salary_period: string | null; source_url: string; linkedin_url: string | null; source_label: string | null;
  refs: Array<{ source_id: number; source_job_id: string; url: string; seen_at: string; name: string }>;
};
export type AdminRole = { id: number; name: string; category: string; aliases: string[]; skills: string[]; enabled: boolean; active_jobs: number };
