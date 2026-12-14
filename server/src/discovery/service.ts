import { z } from 'zod';
import { pool } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { recordActivity } from '../services/activityService.js';
import { getLatestResume } from '../services/resumeService.js';
import { dedupeSkills } from '../data/technologies.js';
import { type EmploymentType, type RemoteScope, type WorkMode } from './normalize.js';
import { EXP_LEVELS, evaluate, toExpLevels, type Criteria, type Explanation, type JobForMatch } from './matching.js';
import { findPlace, geocode, nearbyPlaces, suggestPlaces, type Place } from './places.js';
import { CONNECTORS, type SourceKind, type SourceRow } from './connectors.js';
import { nextScheduledRun, runningSince } from './runner.js';
import type { Fetcher } from './http.js';
import { buildSiteLinks } from './siteLinks.js';
import { baseRoleName, CLOSE_SCORE, rankRelatedRoles, type CatalogueRole } from './related.js';

/* ------------------------------------------------------------------ input */

/** Job types a user can pick. Internships are covered by the Fresher level, so they are not a job type here. */
export const SEARCH_TYPES = ['full_time', 'part_time', 'contract', 'freelance'] as const satisfies ReadonlyArray<Exclude<EmploymentType, 'unknown'>>;
/** Saved searches from older versions may hold "internship" or "temporary": those are dropped, not refused. */
const toSearchTypes = (v: unknown) => (Array.isArray(v) ? v.filter((x) => (SEARCH_TYPES as readonly unknown[]).includes(x)) : v);
const MODES = ['onsite', 'remote', 'hybrid'] as const;

/** What the user chose. Shared by search and by the match explanation on a job page. */
export const criteriaSchema = z.object({
  roleId: z.number().int().positive().optional(),
  roleText: z.string().trim().min(2, 'Pick or type a role.').max(80, 'Too long.').optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(80).default([]),
  city: z.string().trim().max(80).default(''),
  radiusKm: z.number().int().min(0).max(150).default(30),
  includeNearby: z.boolean().default(true),
  excludeCities: z.array(z.string().trim().max(80)).max(60).default([]),
  modes: z.array(z.enum(MODES)).min(1, 'Pick at least one work mode.').max(3).default(['onsite', 'remote', 'hybrid']),
  experience: z.preprocess(toExpLevels, z.array(z.enum(EXP_LEVELS)).max(EXP_LEVELS.length)).default([]),
  employmentTypes: z.preprocess(toSearchTypes, z.array(z.enum(SEARCH_TYPES)).max(SEARCH_TYPES.length)).default([]),
  includeRestrictedRemote: z.boolean().default(false),
});

export const searchSchema = criteriaSchema.extend({
  companies: z.array(z.string().trim().max(120)).max(30).default([]),
  sources: z.array(z.string().trim().max(80)).max(20).default([]),
  requiredSkills: z.array(z.string().trim().max(60)).max(10).default([]),
  postedWithinDays: z.number().int().min(1).max(90).optional(),
  maxDistanceKm: z.number().int().min(0).max(150).optional(),
  salaryListed: z.boolean().default(false),
  verifiedOnly: z.boolean().default(false),
  sort: z.enum(['relevant', 'newest', 'oldest', 'updated', 'score', 'company']).default('relevant'),
  view: z.enum(['matches', 'unknown_mode']).default('matches'),
  page: z.number().int().min(1).max(200).default(1),
}).strict().superRefine((v, ctx) => {
  if (!v.roleId && !v.roleText) ctx.addIssue({ code: 'custom', path: ['roleText'], message: 'Pick a role.' });
  const remoteOnly = v.modes.length === 1 && v.modes[0] === 'remote';
  if (!remoteOnly && v.city.trim().length < 2) ctx.addIssue({ code: 'custom', path: ['city'], message: 'Pick a city, or choose Remote only.' });
});
export type SearchInput = z.infer<typeof searchSchema>;
export const explainSchema = criteriaSchema.partial().strict();
export type CriteriaInput = z.infer<typeof criteriaSchema>;

const PAGE_SIZE = 20;
const CANDIDATE_LIMIT = 4000;

/* ------------------------------------------------------------------ shapes sent to the browser */

type Row = {
  id: string; title: string; company: string; location: string; cities: string[]; city: string | null; lat: number | null; lon: number | null;
  work_mode: WorkMode; remote_scope: RemoteScope | null; remote_region: string | null; employment_type: EmploymentType; exp_min: number | null; exp_max: number | null;
  skills: string[]; preferred_skills: string[]; salary_text: string | null; posted_at: Date | null; first_seen_at: Date; last_checked_at: Date; last_updated_at: Date;
  apply_url: string; source_url: string; linkedin_url: string | null; verification: string; status: string; source_label?: string | null; source_kind: SourceKind; source_name: string; also_on: string[] | null;
};

const ROW_SQL = `j.id, j.title, j.company, j.location, j.cities, j.city, j.lat, j.lon, j.work_mode, j.remote_scope, j.remote_region, j.employment_type, j.exp_min, j.exp_max,
  j.skills, j.preferred_skills, j.salary_text, j.posted_at, j.first_seen_at, j.last_checked_at, j.last_updated_at, j.apply_url, j.source_url, j.linkedin_url,
  j.verification, j.status, j.source_label, s.kind AS source_kind, s.name AS source_name,
  (SELECT array_agg(DISTINCT s2.name) FROM job_source_refs r JOIN job_sources s2 ON s2.id = r.source_id WHERE r.job_id = j.id) AS also_on`;

/** "New" = posted (or first found, when the posting has no date) in the last 3 days. "Updated" = changed in the last 7 days. */
export function freshnessOf(r: Pick<Row, 'posted_at' | 'first_seen_at' | 'last_updated_at'>, now = Date.now()): 'new' | 'updated' | null {
  const day = 86_400_000;
  const born = (r.posted_at ?? r.first_seen_at).getTime();
  if (now - born <= 3 * day) return 'new';
  if (r.last_updated_at.getTime() - r.first_seen_at.getTime() > day && now - r.last_updated_at.getTime() <= 7 * day) return 'updated';
  return null;
}

/** What users see as the source: the company's own careers page, never the tool behind it. */
const sourceLabel = (r: Pick<Row, 'source_kind' | 'source_name' | 'source_label'>) => (r.source_label ? r.source_label : ['remotive', 'jobicy'].includes(r.source_kind) ? CONNECTORS[r.source_kind].label : r.source_kind === 'manual' ? 'Added by Beyond Resume' : `${r.source_name} careers`);

function card(r: Row, ev: { explanation: Explanation; distanceKm: number | null } | null, saved: boolean) {
  return {
    id: r.id,
    title: r.title,
    company: r.company,
    location: r.location || null,
    cities: r.cities,
    workMode: r.work_mode,
    remoteScope: r.remote_scope,
    remoteRegion: r.remote_region,
    employmentType: r.employment_type,
    experience: r.exp_min === null ? null : { min: r.exp_min, max: r.exp_max },
    salary: r.salary_text,
    postedAt: r.posted_at,
    firstSeenAt: r.first_seen_at,
    lastCheckedAt: r.last_checked_at,
    lastUpdatedAt: r.last_updated_at,
    skills: r.skills.slice(0, 10),
    source: { name: sourceLabel(r), kind: r.source_kind },
    alsoOn: (r.also_on ?? []).filter(Boolean),
    verification: r.verification,
    status: r.status,
    freshness: freshnessOf(r),
    distanceKm: ev?.distanceKm ?? null,
    match: ev ? { score: ev.explanation.score, matched: ev.explanation.skills.matched.slice(0, 6), missing: ev.explanation.skills.missing.slice(0, 6), role: ev.explanation.role.level } : null,
    applyUrl: r.apply_url,
    saved,
  };
}
export type JobCard = ReturnType<typeof card>;

/* ------------------------------------------------------------------ meta, roles, places */

export async function lastRefresh(): Promise<{ lastRefreshAt: Date | null; nextRefreshAt: Date | null; running: boolean }> {
  const r = await pool.query<{ at: Date | null }>("SELECT max(finished_at) AS at FROM discovery_runs WHERE status IN ('success','partial')");
  return { lastRefreshAt: r.rows[0]?.at ?? null, nextRefreshAt: nextScheduledRun(), running: runningSince() !== null };
}

export async function meta() {
  const [roles, counts, sources, fresh] = await Promise.all([
    pool.query<{ id: number; name: string; category: string; aliases: string[] }>('SELECT id, name, category, aliases FROM job_roles WHERE enabled ORDER BY category, name'),
    pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM jobs WHERE status='active'"),
    pool.query<{ kind: SourceKind; name: string }>("SELECT kind, name FROM job_sources WHERE enabled AND kind <> 'manual' ORDER BY id"),
    lastRefresh(),
  ]);
  const categories = new Map<string, Array<{ id: number; name: string; aliases: string[] }>>();
  for (const r of roles.rows) {
    if (!categories.has(r.category)) categories.set(r.category, []);
    categories.get(r.category)!.push({ id: r.id, name: r.name, aliases: r.aliases });
  }
  return {
    categories: [...categories.entries()].map(([name, items]) => ({ name, roles: items })),
    activeJobs: counts.rows[0]!.n,
    sources: sources.rows.map((s) => (['remotive', 'jobicy'].includes(s.kind) ? CONNECTORS[s.kind].label : s.name)),
    ...fresh,
  };
}

export async function placeSuggestions(q: string): Promise<Array<{ name: string; state: string }>> {
  const local = suggestPlaces(q);
  if (local.length > 0 || q.trim().length < 3) return local.map((p) => ({ name: p.name, state: p.state }));
  const found = await geocode(q);
  return found ? [{ name: found.name, state: found.state }] : [];
}

async function resolveCity(city: string): Promise<Place> {
  const p = findPlace(city) ?? (await geocode(city));
  if (!p) throw new AppError('VALIDATION_ERROR', 'We could not find that city. Check the spelling, or pick one from the list.', { fields: { city: 'City not found.' } });
  return p;
}

export async function nearby(city: string, radiusKm: number) {
  const center = await resolveCity(city);
  return { center: { name: center.name, state: center.state }, nearby: nearbyPlaces(center, radiusKm).map((p) => ({ name: p.name, state: p.state, km: p.km })) };
}

/* ------------------------------------------------------------------ criteria */

type RoleRef = { id: number | null; name: string; aliases: string[]; custom: boolean };

async function resolveRole(input: { roleId?: number; roleText?: string }): Promise<RoleRef> {
  if (input.roleId) {
    const r = await pool.query<{ id: number; name: string; aliases: string[] }>('SELECT id, name, aliases FROM job_roles WHERE id=$1 AND enabled', [input.roleId]);
    if (!r.rows[0]) throw new AppError('VALIDATION_ERROR', 'That role is not available any more. Pick another.', { fields: { roleId: 'Unknown role.' } });
    return { ...r.rows[0], custom: false };
  }
  const text = (input.roleText ?? '').replace(/\s+/g, ' ').trim();
  // A typed role that is really a catalogue role or one of its aliases uses that role's aliases too.
  const known = await pool.query<{ id: number; name: string; aliases: string[] }>(
    'SELECT id, name, aliases FROM job_roles WHERE enabled AND (lower(name)=lower($1) OR EXISTS (SELECT 1 FROM unnest(aliases) a WHERE lower(a)=lower($1))) LIMIT 1', [text]);
  if (known.rows[0]) return { ...known.rows[0], custom: false };
  return { id: null, name: text, aliases: [], custom: true };
}

/** Title words worth a cheap SQL pre-filter. The exact role rules run afterwards in code. */
const GENERIC_WORDS = new Set(['engineer', 'developer', 'executive', 'manager', 'associate', 'analyst', 'intern', 'specialist', 'senior', 'junior', 'lead', 'officer', 'representative', 'and', 'of', 'the', 'in', 'for', 'sr', 'jr']);
export function prefilterPatterns(role: { name: string; aliases: string[] }): string[] {
  const out = new Set<string>();
  for (const term of [role.name, ...role.aliases]) {
    const ws = term.toLowerCase().split(/[^a-z0-9+#.]+/).map((w) => w.replace(/\.js$/, '').replace(/^\.+|\.+$/g, '')).filter((w) => w.length >= 2);
    const strong = ws.filter((w) => !GENERIC_WORDS.has(w));
    for (const w of strong.length ? strong : ws) out.add(`%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  }
  return [...out];
}

async function buildCriteria(input: CriteriaInput, role: RoleRef): Promise<{ criteria: Criteria; center: Place | null; near: Array<{ name: string; state: string; km: number; included: boolean }> }> {
  const remoteOnly = input.modes.length === 1 && input.modes[0] === 'remote';
  const center = input.city && !remoteOnly ? await resolveCity(input.city) : input.city ? (findPlace(input.city) ?? null) : null;
  const excluded = new Set(input.excludeCities.map((c) => c.toLowerCase()));
  const near = center && input.includeNearby && input.radiusKm > 0
    ? nearbyPlaces(center, input.radiusKm).map((p) => ({ name: p.name, state: p.state, km: p.km, included: !excluded.has(p.name.toLowerCase()) }))
    : [];
  return {
    center,
    near,
    criteria: {
      role: { name: role.name, aliases: role.aliases },
      skills: dedupeSkills(input.skills),
      experience: input.experience,
      employmentTypes: input.employmentTypes,
      modes: input.modes,
      center: center ? { name: center.name, lat: center.lat, lon: center.lon } : null,
      radiusKm: input.radiusKm,
      places: center ? [center.name, ...near.filter((n) => n.included).map((n) => n.name)] : [],
      includeRestrictedRemote: input.includeRestrictedRemote,
    },
  };
}

/* ------------------------------------------------------------------ browse: trusted companies and their openings */

/** Employers whose own careers pages we read. Aggregators are left out of the browse view. */
const EMPLOYER_KINDS = ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'manual'];
/** Jobs a person in India can take: located in India, or remote and open to India. */
const INDIA_SQL = `(j.country = 'India' OR (j.work_mode = 'remote' AND j.remote_scope IN ('india','worldwide')))`;
const BROWSE_PAGE = 24;
const TOP_COMPANIES = 20;

/** The public careers page of a board, for the "Go to careers page" link. */
export function careersUrl(kind: string, identifier: string): string | null {
  const id = encodeURIComponent(identifier);
  switch (kind) {
    case 'greenhouse': return `https://job-boards.greenhouse.io/${id}`;
    case 'lever': return `https://jobs.lever.co/${id}`;
    case 'ashby': return `https://jobs.ashbyhq.com/${id}`;
    case 'smartrecruiters': return `https://careers.smartrecruiters.com/${id}`;
    case 'workable': return `https://apply.workable.com/${id}/`;
    default: return null;
  }
}

export const browseSchema = z.object({
  company: z.string().trim().max(120).default(''),
  page: z.coerce.number().int().min(1).max(200).default(1),
});

/**
 * The top companies (most open jobs for people in India right now) and their latest openings,
 * straight from each company's own careers page. Apply opens the company's page.
 */
export async function browse(userId: string, input: z.infer<typeof browseSchema>) {
  const [companies, list] = await Promise.all([
    pool.query<{ name: string; n: number; kind: string; identifier: string }>(
      `SELECT DISTINCT ON (company) company AS name, total AS n, kind, identifier FROM (
         SELECT j.company, s.kind, s.identifier, COUNT(*) OVER (PARTITION BY j.company)::int AS total, COUNT(*) OVER (PARTITION BY j.company, s.id) AS per_source
         FROM jobs j JOIN job_sources s ON s.id = j.source_id
         WHERE j.status = 'active' AND s.enabled AND s.kind = ANY($1) AND ${INDIA_SQL}
       ) x ORDER BY company, per_source DESC`,
      [EMPLOYER_KINDS],
    ),
    pool.query<Row & { total: number }>(
      `SELECT ${ROW_SQL}, COUNT(*) OVER ()::int AS total FROM jobs j JOIN job_sources s ON s.id = j.source_id
       WHERE j.status = 'active' AND s.enabled AND s.kind = ANY($1) AND ${INDIA_SQL} AND ($2 = '' OR lower(j.company) = lower($2))
       ORDER BY COALESCE(j.posted_at, j.first_seen_at) DESC, j.id
       LIMIT ${BROWSE_PAGE} OFFSET $3`,
      [EMPLOYER_KINDS, input.company, (input.page - 1) * BROWSE_PAGE],
    ),
  ]);
  const top = companies.rows.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, TOP_COMPANIES);
  const ids = list.rows.map((r) => r.id);
  const saved = ids.length
    ? new Set((await pool.query<{ job_id: string }>('SELECT job_id FROM saved_jobs WHERE user_id=$1 AND job_id = ANY($2::uuid[])', [userId, ids])).rows.map((x) => x.job_id))
    : new Set<string>();
  return {
    companies: top.map((c) => ({ name: c.name, openJobs: c.n, careersUrl: careersUrl(c.kind, c.identifier) })),
    items: list.rows.map((r) => card(r, null, saved.has(r.id))),
    total: list.rows[0]?.total ?? 0,
    page: input.page,
    pageSize: BROWSE_PAGE,
    company: input.company,
  };
}

/* ------------------------------------------------------------------ search */

const time = (d: Date | null) => (d ? d.getTime() : 0);

type Hit = { r: Row; ev: Extract<ReturnType<typeof evaluate>, { include: true }> };
type RoleTerms = { name: string; aliases: string[] };

/** Jobs that fit the criteria for any of the roles. Roles are tried in order, so a job counts for the closest one. */
async function collect(roles: RoleTerms[], criteria: Criteria, widened: boolean): Promise<Hit[]> {
  const patterns = [...new Set(roles.flatMap(prefilterPatterns))];
  if (patterns.length === 0) return [];
  const { rows } = await pool.query<Row>(
    `SELECT ${ROW_SQL} FROM jobs j JOIN job_sources s ON s.id = j.source_id
     WHERE j.status='active' AND s.enabled AND lower(j.title) LIKE ANY($1::text[])
     ORDER BY COALESCE(j.posted_at, j.first_seen_at) DESC LIMIT ${CANDIDATE_LIMIT}`,
    [patterns],
  );
  const out: Hit[] = [];
  for (const r of rows) {
    for (const role of roles) {
      const ev = evaluate(r as JobForMatch, { ...criteria, role }, { widened });
      if (ev.include) { out.push({ r, ev }); break; }
    }
  }
  return out;
}

/** Which roles a widened search used. null = the role itself had jobs. */
export type Widened = { step: 'related' | 'top'; roles: string[] } | null;

/**
 * No jobs for the role itself: look at related roles, then at the 5 nearest roles (see related.ts).
 * Every filter the user chose (city, level, work mode, job type) still applies.
 */
async function widen(role: RoleRef, criteria: Criteria): Promise<{ hits: Hit[]; widened: Widened }> {
  const catalogue = (await pool.query<CatalogueRole>('SELECT id, name, category, aliases, skills FROM job_roles WHERE enabled')).rows;
  const ranked = rankRelatedRoles(role, catalogue);
  const lower = (s: string) => s.toLowerCase();
  const base = baseRoleName(role.name);
  const baseRole = base ? (catalogue.find((r) => lower(r.name) === lower(base) || r.aliases.some((a) => lower(a) === lower(base))) ?? { name: base, aliases: [] }) : null;

  const close: RoleTerms[] = [];
  const seen = new Set<string>([lower(role.name)]);
  const add = (r: RoleTerms, list: RoleTerms[]) => { if (!seen.has(lower(r.name))) { seen.add(lower(r.name)); list.push({ name: r.name, aliases: r.aliases }); } };
  if (baseRole) add(baseRole, close);
  for (const r of ranked.filter((x) => x.score >= CLOSE_SCORE).slice(0, 3)) add(r, close);

  // Step 2: the role with looser title matching, its name without "Junior" etc., and up to 3 close roles.
  const step2 = await collect([{ name: role.name, aliases: role.aliases }, ...close], criteria, true);
  if (step2.length > 0) return { hits: step2, widened: { step: 'related', roles: close.map((r) => r.name) } };

  // Step 3: the 5 nearest roles.
  const top = ranked.slice(0, 5);
  if (top.length === 0) return { hits: [], widened: null };
  const step3 = await collect(top, criteria, true);
  return { hits: step3, widened: step3.length > 0 ? { step: 'top', roles: top.map((r) => r.name) } : null };
}

export async function search(userId: string, input: SearchInput) {
  const role = await resolveRole(input);
  const { criteria, center, near } = await buildCriteria(input, role);

  let all = await collect([{ name: role.name, aliases: role.aliases }], criteria, false);
  let widened: Widened = null;
  if (all.length === 0) ({ hits: all, widened } = await widen(role, criteria));

  // Facets come from everything the main choices allowed, before the refine filters.
  const count = (keys: string[]) => {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, n]) => ({ name, n }));
  };
  const facets = {
    companies: count(all.map((x) => x.r.company)).slice(0, 30),
    sources: count(all.map((x) => sourceLabel(x.r))),
    skills: count(all.flatMap((x) => x.r.skills)).slice(0, 25),
  };

  const since = input.postedWithinDays ? Date.now() - input.postedWithinDays * 86_400_000 : null;
  const companies = new Set(input.companies.map((c) => c.toLowerCase()));
  const sources = new Set(input.sources);
  const needSkills = input.requiredSkills.map((s) => s.toLowerCase());
  const refined = all.filter(({ r, ev }) =>
    (companies.size === 0 || companies.has(r.company.toLowerCase()))
    && (sources.size === 0 || sources.has(sourceLabel(r)))
    && needSkills.every((s) => r.skills.some((k) => k.toLowerCase() === s) || r.preferred_skills.some((k) => k.toLowerCase() === s))
    && (since === null || time(r.posted_at ?? r.first_seen_at) >= since)
    && (input.maxDistanceKm === undefined || r.work_mode === 'remote' || (ev.distanceKm ?? 0) <= input.maxDistanceKm)
    && (!input.salaryListed || Boolean(r.salary_text))
    && (!input.verifiedOnly || r.verification === 'admin' || ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'manual'].includes(r.source_kind)));

  const known = refined.filter((x) => !x.ev.modeUnknown);
  const unknown = refined.filter((x) => x.ev.modeUnknown);
  const list = input.view === 'unknown_mode' ? unknown : known;

  const born = (r: Row) => time(r.posted_at ?? r.first_seen_at);
  const roleRank = { exact: 3, alias: 2, tokens: 1, related: 0 } as const;
  const sorters: Record<SearchInput['sort'], (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
    relevant: (a, b) => (b.ev.explanation.score ?? -1) - (a.ev.explanation.score ?? -1) || roleRank[b.ev.explanation.role.level] - roleRank[a.ev.explanation.role.level] || born(b.r) - born(a.r),
    score: (a, b) => (b.ev.explanation.score ?? -1) - (a.ev.explanation.score ?? -1) || born(b.r) - born(a.r),
    newest: (a, b) => born(b.r) - born(a.r),
    oldest: (a, b) => born(a.r) - born(b.r),
    updated: (a, b) => time(b.r.last_updated_at) - time(a.r.last_updated_at),
    company: (a, b) => a.r.company.localeCompare(b.r.company) || born(b.r) - born(a.r),
  };
  list.sort(sorters[input.sort]);

  const pageRows = list.slice((input.page - 1) * PAGE_SIZE, input.page * PAGE_SIZE);
  const savedIds = pageRows.length
    ? new Set((await pool.query<{ job_id: string }>('SELECT job_id FROM saved_jobs WHERE user_id=$1 AND job_id = ANY($2::uuid[])', [userId, pageRows.map((x) => x.r.id)])).rows.map((x) => x.job_id))
    : new Set<string>();

  if (input.page === 1) {
    await recordActivity(userId, 'JOB_SEARCH', `Searched jobs: ${role.name}`, { modes: input.modes.join(','), hasCity: Boolean(center), hasSkills: criteria.skills.length > 0 });
  }

  return {
    items: pageRows.map(({ r, ev }) => card(r, ev, savedIds.has(r.id))),
    page: input.page,
    pageSize: PAGE_SIZE,
    total: list.length,
    counts: { matches: known.length, unknownMode: unknown.length },
    widened,
    facets,
    context: {
      role: { id: role.id, name: role.name, custom: role.custom },
      center: center ? { name: center.name, state: center.state } : null,
      nearby: near,
      radiusKm: input.radiusKm,
      matchAvailable: criteria.skills.length > 0,
    },
    siteLinks: buildSiteLinks({ role: role.name, city: center?.name ?? '', remoteOnly: input.modes.length === 1 && input.modes[0] === 'remote', internship: input.experience.length > 0 && input.experience.every((e) => e === 'fresher') }),
    ...(await lastRefresh()),
  };
}

/* ------------------------------------------------------------------ one job */

async function loadRow(id: string, includeDescription = false) {
  const { rows } = await pool.query<Row & { description: string; company_url: string | null; source_id: number; source_job_id: string; source_identifier: string; role_name: string | null }>(
    `SELECT ${ROW_SQL}, j.description, j.company_url, j.source_id, j.source_job_id, s.identifier AS source_identifier, r.name AS role_name
     FROM jobs j JOIN job_sources s ON s.id = j.source_id LEFT JOIN job_roles r ON r.id = j.role_id
     WHERE j.id=$1 AND j.status <> 'needs_review'`,
    [id],
  );
  if (!rows[0]) throw notFound('This job is not available.');
  if (!includeDescription) rows[0].description = '';
  return rows[0];
}

export async function jobDetail(userId: string, id: string) {
  const r = await loadRow(id, true);
  const [saved, refs] = await Promise.all([
    pool.query('SELECT 1 FROM saved_jobs WHERE user_id=$1 AND job_id=$2', [userId, id]),
    pool.query<{ name: string; kind: SourceKind; url: string }>('SELECT s.name, s.kind, r.url FROM job_source_refs r JOIN job_sources s ON s.id=r.source_id WHERE r.job_id=$1 ORDER BY s.name', [id]),
  ]);
  return {
    ...card(r, null, (saved.rowCount ?? 0) > 0),
    description: r.description,
    preferredSkills: r.preferred_skills,
    allSkills: r.skills,
    companyUrl: r.company_url,
    sourceUrl: r.source_url,
    linkedinUrl: r.linkedin_url,
    roleName: r.role_name,
    canRecheck: Boolean(CONNECTORS[r.source_kind].isOpen),
    otherSources: refs.rows.map((x) => ({ name: sourceLabel({ source_kind: x.kind, source_name: x.name }), url: x.url })),
  };
}

/**
 * Why this job fits (or does not). Uses the choices from the user's last search when the
 * browser sends them; otherwise the job's own role and the skills from the user's resume.
 */
export async function explainJob(userId: string, id: string, input: z.infer<typeof explainSchema>) {
  const r = await loadRow(id);
  let skills = input.skills;
  if (!skills) skills = (await getLatestResume(userId))?.skills ?? [];
  const ownRole: RoleRef = r.role_name ? await resolveRole({ roleText: r.role_name }) : { id: null, name: r.title, aliases: [], custom: true };
  const role = input.roleId || input.roleText ? await resolveRole(input) : ownRole;
  const filled = criteriaSchema.parse({ ...input, skills, modes: input.modes ?? ['onsite', 'remote', 'hybrid'] });
  let built: Awaited<ReturnType<typeof buildCriteria>> | null = null;
  try { built = await buildCriteria(filled, role); } catch { built = await buildCriteria({ ...filled, city: '' }, role); }
  // Explanation must describe the job even when it is outside the user's filters, so filters are relaxed here.
  const relaxed: Criteria = {
    ...built.criteria,
    experience: [],
    employmentTypes: [],
    modes: ['onsite', 'remote', 'hybrid'],
    includeRestrictedRemote: true,
    places: built.criteria.places.length ? [...built.criteria.places, ...r.cities] : r.cities,
    center: built.criteria.center ?? (r.lat !== null && r.lon !== null ? { name: r.city ?? '', lat: r.lat, lon: r.lon } : null),
  };
  const forRole = evaluate(r as JobForMatch, relaxed);
  // A saved job opened after searching for another role is still explained, against its own title.
  const ev = forRole.include ? forRole : evaluate(r as JobForMatch, { ...relaxed, role: { name: r.title, aliases: [] } });
  const strict = evaluate(r as JobForMatch, built.criteria);
  return {
    usedResume: !input.skills,
    hasSkills: relaxed.skills.length > 0,
    explanation: ev.include ? ev.explanation : null,
    roleMatches: forRole.include,
    searchedRole: role.name,
    fitsSearch: strict.include,
    experienceLabel: r.exp_min === null ? null : { min: r.exp_min, max: r.exp_max },
  };
}

const lastRecheck = new Map<string, number>();
/**
 * Asks the employer board whether the job is still listed. A board that answers "not found"
 * is reliable evidence, so the job is closed. Any other answer changes nothing.
 * At most once an hour per job.
 */
export async function recheckJob(id: string, f: Fetcher = fetch) {
  const r = await loadRow(id);
  const c = CONNECTORS[r.source_kind];
  const recent = Date.now() - r.last_checked_at.getTime() < 3_600_000 || Date.now() - (lastRecheck.get(id) ?? 0) < 3_600_000;
  if (!c.isOpen || recent || r.status !== 'active') return { status: r.status, lastCheckedAt: r.last_checked_at, checked: false };
  lastRecheck.set(id, Date.now());
  if (lastRecheck.size > 5000) lastRecheck.delete(lastRecheck.keys().next().value as string);
  const src: SourceRow = { id: r.source_id, kind: r.source_kind, name: r.source_name, identifier: r.source_identifier, company: null, enabled: true, last_success_at: null };
  const open = await c.isOpen(src, r.source_job_id, f);
  if (open === false) {
    const u = await pool.query<{ last_checked_at: Date }>("UPDATE jobs SET status='closed', last_checked_at=now() WHERE id=$1 RETURNING last_checked_at", [id]);
    return { status: 'closed', lastCheckedAt: u.rows[0]!.last_checked_at, checked: true };
  }
  if (open === true) {
    const u = await pool.query<{ last_checked_at: Date }>('UPDATE jobs SET last_checked_at=now() WHERE id=$1 RETURNING last_checked_at', [id]);
    return { status: 'active', lastCheckedAt: u.rows[0]!.last_checked_at, checked: true };
  }
  return { status: r.status, lastCheckedAt: r.last_checked_at, checked: false };
}

/* ------------------------------------------------------------------ saved jobs */

const MAX_SAVED = 300;

export async function listSaved(userId: string) {
  const { rows } = await pool.query<Row>(
    `SELECT ${ROW_SQL} FROM saved_jobs sv JOIN jobs j ON j.id = sv.job_id JOIN job_sources s ON s.id = j.source_id
     WHERE sv.user_id=$1 AND j.status <> 'needs_review' ORDER BY sv.created_at DESC LIMIT ${MAX_SAVED}`,
    [userId],
  );
  return { items: rows.map((r) => card(r, null, true)) };
}

export async function saveJob(userId: string, id: string) {
  await loadRow(id);
  const n = await pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM saved_jobs WHERE user_id=$1', [userId]);
  if (n.rows[0]!.n >= MAX_SAVED) throw new AppError('VALIDATION_ERROR', `You can save up to ${MAX_SAVED} jobs. Remove some first.`);
  await pool.query('INSERT INTO saved_jobs (user_id, job_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, id]);
  return { saved: true };
}

export async function unsaveJob(userId: string, id: string) {
  await pool.query('DELETE FROM saved_jobs WHERE user_id=$1 AND job_id=$2', [userId, id]);
  return { saved: false };
}
