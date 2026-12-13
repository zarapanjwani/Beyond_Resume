import { isIP } from 'node:net';
import { env } from '../config/env.js';
import { decodeEntities, htmlToText, type RawJob, type WorkMode } from './normalize.js';
import { allowedByRobots, getJson, getRaw, SourceError, type Fetcher } from './http.js';

/**
 * One connector per kind of source. Every connector has the same shape, so the runner
 * treats them alike and one failing source never stops the others.
 *
 * Sources and their terms (checked December 2026):
 *  - Greenhouse Job Board API: public, no key, for companies that publish a Greenhouse board.
 *  - Lever Postings API: public, no key, for companies that publish a Lever board.
 *  - Ashby Job Posting API: public, no key, for companies that publish an Ashby board.
 *  - SmartRecruiters Posting API: public, no key, for companies that publish a SmartRecruiters career site.
 *    The list has no descriptions, so each new job's details are read once and remembered.
 *  - Workable job widget API: public, no key, the same data a company's Workable careers page shows.
 *  - Remotive: free, no key. Must link to the Remotive URL and credit Remotive. At most ~4 calls a day.
 *    Listings are delayed 24 hours by Remotive.
 *  - Jobicy: free, no key. Must credit Jobicy and send Apply to the original job URL.
 *  - RSS / Atom: any public feed an admin adds. robots.txt is checked first.
 * LinkedIn, Naukri, Indeed and similar sites do not offer a public jobs API and are never scraped.
 */

export const SOURCE_KINDS = ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'remotive', 'jobicy', 'rss', 'manual'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export type SourceRow = { id: number; kind: SourceKind; name: string; identifier: string; company: string | null; enabled: boolean; last_success_at: Date | null };

export type Connector = {
  kind: SourceKind;
  label: string;
  /** The response holds every open job of the board, so a job missing from it has really been taken down. */
  complete: boolean;
  /** Minimum hours between two calls, to stay inside the source's fair-use rules. */
  minIntervalHours: number;
  /** Shown in admin when adding a source. */
  identifierHint: string;
  /** A message when the identifier is not valid for this kind, else null. */
  checkIdentifier(identifier: string): string | null;
  /** A message when the source cannot run (for example a missing key), else null. */
  unavailable(): string | null;
  fetch(s: SourceRow, f: Fetcher): Promise<RawJob[]>;
  /** Asks the source whether one job is still open. null = cannot tell. */
  isOpen?(s: SourceRow, sourceJobId: string, f: Fetcher): Promise<boolean | null>;
};

const slugOk = (id: string) => (/^[a-z0-9][a-z0-9_.-]{0,79}$/i.test(id) ? null : 'Use the board name from the careers URL: letters, numbers, - _ or . only.');
const companyOf = (s: SourceRow, fallback?: string | null) => s.company?.trim() || fallback?.trim() || s.name;
const enc = encodeURIComponent;

/* ------------------------------------------------------------------ Greenhouse */

type GhJob = { id: number; title: string; absolute_url: string; updated_at?: string; first_published?: string; company_name?: string; content?: string; location?: { name?: string }; offices?: Array<{ name?: string; location?: string | null }> };

const greenhouse: Connector = {
  kind: 'greenhouse',
  label: 'Greenhouse',
  complete: true,
  minIntervalHours: 0,
  identifierHint: 'Board name from boards.greenhouse.io/<board>, for example "groww".',
  checkIdentifier: slugOk,
  unavailable: () => null,
  async fetch(s, f) {
    const data = await getJson<{ jobs?: GhJob[] }>(f, `https://boards-api.greenhouse.io/v1/boards/${enc(s.identifier)}/jobs?content=true`);
    if (!Array.isArray(data.jobs)) throw new SourceError('Unexpected response from Greenhouse');
    return data.jobs.map((j) => ({
      sourceJobId: String(j.id),
      title: j.title,
      company: companyOf(s, j.company_name),
      descriptionHtml: j.content ?? '',
      location: j.location?.name ?? '',
      extraLocations: (j.offices ?? []).map((o) => o.location ?? o.name ?? '').filter(Boolean),
      postedAt: j.first_published ?? j.updated_at ?? null,
      applyUrl: j.absolute_url,
      sourceUrl: j.absolute_url,
    }));
  },
  async isOpen(s, id, f) {
    try { await getRaw(f, `https://boards-api.greenhouse.io/v1/boards/${enc(s.identifier)}/jobs/${enc(id)}`, 'application/json', 0); return true; } catch (e) { return e instanceof SourceError && e.status === 404 ? false : null; }
  },
};

/* ------------------------------------------------------------------ Lever */

type LeverJob = {
  id: string; text: string; hostedUrl: string; applyUrl?: string; createdAt?: number; workplaceType?: string; country?: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string; team?: string };
  descriptionPlain?: string; lists?: Array<{ text?: string; content?: string }>; additionalPlain?: string;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
};
const leverMode = (w?: string): WorkMode | null => (w === 'remote' ? 'remote' : w === 'hybrid' ? 'hybrid' : w === 'onsite' || w === 'on-site' ? 'onsite' : null);

const lever: Connector = {
  kind: 'lever',
  label: 'Lever',
  complete: true,
  minIntervalHours: 0,
  identifierHint: 'Company name from jobs.lever.co/<company>, for example "meesho".',
  checkIdentifier: slugOk,
  unavailable: () => null,
  async fetch(s, f) {
    const data = await getJson<LeverJob[]>(f, `https://api.lever.co/v0/postings/${enc(s.identifier)}?mode=json`);
    if (!Array.isArray(data)) throw new SourceError('Unexpected response from Lever');
    return data.map((j) => ({
      sourceJobId: j.id,
      title: j.text,
      company: companyOf(s),
      descriptionText: [j.descriptionPlain ?? '', ...(j.lists ?? []).map((l) => `${l.text ?? ''}\n${htmlToText(l.content ?? '')}`), j.additionalPlain ?? ''].filter((x) => x.trim()).join('\n\n'),
      location: j.categories?.location ?? '',
      extraLocations: [...(j.categories?.allLocations ?? []), j.country === 'IN' ? 'India' : ''].filter(Boolean),
      workMode: leverMode(j.workplaceType),
      employmentType: j.categories?.commitment ?? null,
      salary: j.salaryRange ? { min: j.salaryRange.min, max: j.salaryRange.max, currency: j.salaryRange.currency, period: j.salaryRange.interval?.replace(/-/g, ' ') ?? null } : null,
      postedAt: j.createdAt ?? null,
      applyUrl: j.applyUrl ?? j.hostedUrl,
      sourceUrl: j.hostedUrl,
    }));
  },
  async isOpen(s, id, f) {
    try { await getRaw(f, `https://api.lever.co/v0/postings/${enc(s.identifier)}/${enc(id)}`, 'application/json', 0); return true; } catch (e) { return e instanceof SourceError && e.status === 404 ? false : null; }
  },
};

/* ------------------------------------------------------------------ Ashby */

type AshbyJob = {
  id: string; title: string; location?: string; secondaryLocations?: Array<{ location?: string }>; employmentType?: string; isListed?: boolean; isRemote?: boolean;
  workplaceType?: string; publishedAt?: string; jobUrl: string; applyUrl?: string; descriptionPlain?: string; descriptionHtml?: string;
  address?: { postalAddress?: { addressLocality?: string; addressRegion?: string; addressCountry?: string } };
  compensation?: { scrapeableCompensationSalarySummary?: string | null; compensationTierSummary?: string | null };
};
const ashbyMode = (j: AshbyJob): WorkMode | null => {
  const w = (j.workplaceType ?? '').toLowerCase();
  if (w === 'remote') return 'remote';
  if (w === 'hybrid') return 'hybrid';
  if (w === 'onsite') return 'onsite';
  return j.isRemote ? 'remote' : null;
};

async function ashbyBoard(s: SourceRow, f: Fetcher): Promise<AshbyJob[]> {
  const data = await getJson<{ jobs?: AshbyJob[] }>(f, `https://api.ashbyhq.com/posting-api/job-board/${enc(s.identifier)}?includeCompensation=true`);
  if (!Array.isArray(data.jobs)) throw new SourceError('Unexpected response from Ashby');
  return data.jobs.filter((j) => j.isListed !== false);
}

const ashby: Connector = {
  kind: 'ashby',
  label: 'Ashby',
  complete: true,
  minIntervalHours: 0,
  identifierHint: 'Board name from jobs.ashbyhq.com/<board>, for example "sarvam".',
  checkIdentifier: slugOk,
  unavailable: () => null,
  async fetch(s, f) {
    return (await ashbyBoard(s, f)).map((j) => {
      const a = j.address?.postalAddress;
      return {
        sourceJobId: j.id,
        title: j.title,
        company: companyOf(s),
        descriptionText: j.descriptionPlain ?? null,
        descriptionHtml: j.descriptionHtml ?? null,
        location: j.location ?? '',
        extraLocations: [...(j.secondaryLocations ?? []).map((x) => x.location ?? ''), a?.addressLocality ?? '', a?.addressCountry ?? ''].filter(Boolean),
        workMode: ashbyMode(j),
        employmentType: j.employmentType ?? null,
        salary: j.compensation?.scrapeableCompensationSalarySummary || j.compensation?.compensationTierSummary ? { text: j.compensation.scrapeableCompensationSalarySummary ?? j.compensation.compensationTierSummary } : null,
        postedAt: j.publishedAt ?? null,
        applyUrl: j.applyUrl ?? j.jobUrl,
        sourceUrl: j.jobUrl,
      };
    });
  },
  async isOpen(s, id, f) {
    try { return (await ashbyBoard(s, f)).some((j) => j.id === id); } catch { return null; }
  },
};

/* ------------------------------------------------------------------ SmartRecruiters */

type SrPosting = {
  id: string; name: string; releasedDate?: string; ref?: string; company?: { name?: string };
  location?: { city?: string; region?: string; country?: string; remote?: boolean; hybrid?: boolean; fullLocation?: string };
  typeOfEmployment?: { label?: string }; experienceLevel?: { id?: string; label?: string };
  customField?: Array<{ fieldLabel?: string; valueLabel?: string }>;
};
type SrDetail = { postingUrl?: string; applyUrl?: string; active?: boolean; jobAd?: { sections?: Record<string, { title?: string; text?: string } | undefined> } };

const SR_PAGE = 100;
const SR_MAX_PAGES = 15;
/** New descriptions read per board per run; the rest follow on the next runs. Keeps us polite to the API. */
export const SR_DETAILS_PER_RUN = 250;
/** Descriptions already read, by board and job, with the release date they belong to. Lives for the server's lifetime. */
const srDetails = new Map<string, { released: string; html: string; postingUrl: string | null; applyUrl: string | null }>();

const srBase = (s: SourceRow) => `https://api.smartrecruiters.com/v1/companies/${enc(s.identifier)}/postings`;
/** The employer's written work rule ("Work from Office - 5 Days") wins over the remote/hybrid flags, which some boards set by mistake. */
const srMode = (p: SrPosting): WorkMode | null => {
  const mandate = (p.customField ?? []).find((c) => /work\s*(mandate|mode|place|location type)/i.test(c.fieldLabel ?? ''))?.valueLabel ?? '';
  if (/hybrid/i.test(mandate)) return 'hybrid';
  if (/remote|work from home|wfh/i.test(mandate)) return 'remote';
  if (/office|on[\s-]?site/i.test(mandate)) return 'onsite';
  if (p.location?.hybrid) return 'hybrid';
  if (p.location?.remote) return 'remote';
  return null;
};

async function mapLimit<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]!); }));
}

const smartrecruiters: Connector = {
  kind: 'smartrecruiters',
  label: 'SmartRecruiters',
  complete: true,
  minIntervalHours: 0,
  identifierHint: 'Company name from jobs.smartrecruiters.com/<company>, for example "Swiggy". Only jobs in India are read.',
  checkIdentifier: slugOk,
  unavailable: () => null,
  async fetch(s, f) {
    const postings: SrPosting[] = [];
    for (let page = 0; page < SR_MAX_PAGES; page++) {
      const data = await getJson<{ totalFound?: number; content?: SrPosting[] }>(f, `${srBase(s)}?country=in&limit=${SR_PAGE}&offset=${page * SR_PAGE}`);
      if (!Array.isArray(data.content)) throw new SourceError('Unexpected response from SmartRecruiters');
      postings.push(...data.content);
      if (data.content.length < SR_PAGE || postings.length >= (data.totalFound ?? 0)) break;
    }
    const key = (p: SrPosting) => `${s.identifier.toLowerCase()}:${p.id}`;
    const todo = postings.filter((p) => srDetails.get(key(p))?.released !== (p.releasedDate ?? '')).slice(0, SR_DETAILS_PER_RUN);
    await mapLimit(todo, 4, async (p) => {
      try {
        const d = await getJson<SrDetail>(f, `${srBase(s)}/${enc(p.id)}`);
        const sec = d.jobAd?.sections ?? {};
        const html = ['jobDescription', 'qualifications', 'additionalInformation'].map((k) => sec[k]).filter((x) => x?.text).map((x) => `<h3>${x!.title ?? ''}</h3>${x!.text}`).join('\n');
        srDetails.set(key(p), { released: p.releasedDate ?? '', html, postingUrl: d.postingUrl ?? null, applyUrl: d.applyUrl ?? null });
      } catch { /* one job's details failing is fine: it is listed without a description and tried again next run */ }
    });
    if (srDetails.size > 20_000) srDetails.clear();
    const company = (p: SrPosting) => companyOf(s, p.company?.name && p.company.name !== p.company.name.toUpperCase() ? p.company.name : null);
    return postings.map((p) => {
      const d = srDetails.get(key(p));
      const url = d?.postingUrl ?? `https://jobs.smartrecruiters.com/${enc(s.identifier)}/${enc(p.id)}`;
      const loc = p.location;
      return {
        sourceJobId: p.id,
        title: p.name.trim(),
        company: company(p),
        descriptionHtml: d?.html ?? '',
        location: loc?.fullLocation ?? [loc?.city, loc?.region].filter(Boolean).join(', '),
        extraLocations: [loc?.city ?? '', loc?.country === 'in' ? 'India' : ''].filter(Boolean),
        workMode: srMode(p),
        employmentType: p.experienceLevel?.id === 'internship' ? 'Internship' : p.typeOfEmployment?.label ?? null,
        postedAt: p.releasedDate ?? null,
        applyUrl: d?.applyUrl?.replace(/\?oga=true$/, '') ?? url,
        sourceUrl: url,
      };
    });
  },
  async isOpen(s, id, f) {
    try { const d = await getJson<SrDetail>(f, `${srBase(s)}/${enc(id)}`); return d.active !== false; } catch (e) { return e instanceof SourceError && e.status === 404 ? false : null; }
  },
};

/* ------------------------------------------------------------------ Workable */

type WkJob = {
  title: string; shortcode: string; employment_type?: string; telecommuting?: boolean; url?: string; shortlink?: string; application_url?: string;
  published_on?: string; created_at?: string; country?: string; city?: string; state?: string; description?: string; experience?: string;
  locations?: Array<{ country?: string; city?: string; region?: string | null; hidden?: boolean }>;
};

async function workableBoard(s: SourceRow, f: Fetcher): Promise<{ name?: string; jobs: WkJob[] }> {
  const data = await getJson<{ name?: string; jobs?: WkJob[] }>(f, `https://apply.workable.com/api/v1/widget/accounts/${enc(s.identifier)}?details=true`);
  if (!Array.isArray(data.jobs)) throw new SourceError('Unexpected response from Workable');
  return { name: data.name, jobs: data.jobs };
}

const workable: Connector = {
  kind: 'workable',
  label: 'Workable',
  complete: true,
  minIntervalHours: 0,
  identifierHint: 'Account name from apply.workable.com/<account>, for example "acme".',
  checkIdentifier: slugOk,
  unavailable: () => null,
  async fetch(s, f) {
    const { name, jobs } = await workableBoard(s, f);
    return jobs.map((j) => {
      const url = j.shortlink ?? j.url ?? `https://apply.workable.com/j/${enc(j.shortcode)}`;
      const places = (j.locations ?? []).filter((l) => !l.hidden).map((l) => [l.city, l.region, l.country].filter(Boolean).join(', '));
      return {
        sourceJobId: j.shortcode,
        title: j.title,
        company: companyOf(s, name),
        descriptionHtml: j.description ?? '',
        location: [j.city, j.state, j.country].filter(Boolean).join(', '),
        extraLocations: places,
        workMode: j.telecommuting ? 'remote' : null,
        employmentType: j.employment_type ?? null,
        postedAt: j.published_on ?? j.created_at ?? null,
        applyUrl: j.application_url ?? url,
        sourceUrl: url,
      };
    });
  },
  async isOpen(s, id, f) {
    try { return (await workableBoard(s, f)).jobs.some((j) => j.shortcode === id); } catch { return null; }
  },
};

/* ------------------------------------------------------------------ Remotive */

type RemotiveJob = { id: number; url: string; title: string; company_name?: string; job_type?: string; publication_date?: string; candidate_required_location?: string; salary?: string; description?: string };

const remotive: Connector = {
  kind: 'remotive',
  label: 'Remotive',
  complete: false,
  minIntervalHours: 6,
  identifierHint: 'Leave empty for all categories, or a category slug such as "software-dev".',
  checkIdentifier: (id) => (id === '' || /^[a-z0-9-]{2,40}$/.test(id) ? null : 'Use a Remotive category slug, or leave it empty.'),
  unavailable: () => null,
  async fetch(s, f) {
    const data = await getJson<{ jobs?: RemotiveJob[] }>(f, `https://remotive.com/api/remote-jobs${s.identifier ? `?category=${enc(s.identifier)}` : ''}`);
    if (!Array.isArray(data.jobs)) throw new SourceError('Unexpected response from Remotive');
    return data.jobs.map((j) => ({
      sourceJobId: String(j.id),
      title: j.title,
      company: j.company_name ?? '',
      descriptionHtml: j.description ?? '',
      location: j.candidate_required_location ?? '',
      remoteBoard: true,
      remoteRegion: j.candidate_required_location ?? null,
      employmentType: j.job_type ?? null,
      salary: j.salary ? { text: j.salary } : null,
      postedAt: j.publication_date ? (/(z|[+-]\d\d:?\d\d)$/i.test(j.publication_date) ? j.publication_date : `${j.publication_date}Z`) : null,
      applyUrl: j.url,
      sourceUrl: j.url,
    }));
  },
};

/* ------------------------------------------------------------------ Jobicy */

type JobicyJob = { id: number; url: string; jobTitle: string; companyName?: string; jobGeo?: string; jobType?: string[] | string; jobExcerpt?: string; jobDescription?: string; pubDate?: string; annualSalaryMin?: number | string | null; annualSalaryMax?: number | string | null; salaryCurrency?: string | null };

const jobicy: Connector = {
  kind: 'jobicy',
  label: 'Jobicy',
  complete: false,
  minIntervalHours: 6,
  identifierHint: 'Leave empty for the latest jobs, or a region such as "apac".',
  checkIdentifier: (id) => (id === '' || /^[a-z-]{2,30}$/.test(id) ? null : 'Use a Jobicy region slug, or leave it empty.'),
  unavailable: () => null,
  async fetch(s, f) {
    const data = await getJson<{ jobs?: JobicyJob[] }>(f, `https://jobicy.com/api/v2/remote-jobs?count=100${s.identifier ? `&geo=${enc(s.identifier)}` : ''}`);
    if (!Array.isArray(data.jobs)) throw new SourceError('Unexpected response from Jobicy');
    return data.jobs.map((j) => {
      const min = Number(j.annualSalaryMin ?? 0) || null;
      const max = Number(j.annualSalaryMax ?? 0) || null;
      return {
        sourceJobId: String(j.id),
        title: decodeEntities(j.jobTitle ?? ''),
        company: j.companyName ?? '',
        descriptionHtml: j.jobDescription ?? j.jobExcerpt ?? '',
        location: j.jobGeo ?? '',
        remoteBoard: true,
        remoteRegion: j.jobGeo ?? null,
        employmentType: Array.isArray(j.jobType) ? j.jobType.join(' ') : (j.jobType ?? null),
        salary: min || max ? { min, max, currency: j.salaryCurrency ?? null, period: 'year' } : null,
        postedAt: j.pubDate ?? null,
        applyUrl: j.url,
        sourceUrl: j.url,
      };
    });
  },
};

/* ------------------------------------------------------------------ RSS / Atom */

const tag = (xml: string, name: string): string | null => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  if (!m) return null;
  return m[1]!.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
};
const atomLink = (xml: string) => /<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i.exec(xml)?.[1] ?? /<link[^>]*href=["']([^"']+)["']/i.exec(xml)?.[1] ?? null;

/** Items of an RSS 2.0 or Atom feed. Exported for tests. */
export function parseFeed(xml: string, s: Pick<SourceRow, 'company' | 'name'>): RawJob[] {
  const items = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]!);
  return items.slice(0, 300).map((it) => {
    const rawTitle = decodeEntities(tag(it, 'title') ?? '');
    const link = tag(it, 'link') || atomLink(it) || '';
    // "Backend Developer at Acme" is a common feed title style. The company is read from it only when the source has none set.
    const at = /^(.*?)\s+(?:at|@)\s+([^|–-]{2,80})$/.exec(rawTitle);
    const title = !s.company && at ? at[1]! : rawTitle;
    return {
      sourceJobId: tag(it, 'guid') || tag(it, 'id') || link,
      title,
      company: s.company?.trim() || (at ? at[2]!.trim() : '') || s.name,
      descriptionHtml: tag(it, 'description') ?? tag(it, 'content:encoded') ?? tag(it, 'content') ?? tag(it, 'summary') ?? '',
      location: decodeEntities(tag(it, 'location') ?? tag(it, 'job:location') ?? ''),
      employmentType: tag(it, 'job_type') ?? tag(it, 'jobtype') ?? null,
      postedAt: tag(it, 'pubDate') ?? tag(it, 'published') ?? tag(it, 'updated') ?? null,
      applyUrl: decodeEntities(link),
      sourceUrl: decodeEntities(link),
    };
  });
}

const rss: Connector = {
  kind: 'rss',
  label: 'RSS / Atom feed',
  complete: false,
  minIntervalHours: 1,
  identifierHint: 'The full https:// address of a public job feed. Set Company if the feed is one employer.',
  checkIdentifier: (id) => {
    try {
      const u = new URL(id);
      if (u.protocol !== 'https:' || !u.hostname.includes('.')) return 'Use a full https:// feed address.';
      // The server fetches this address, so refuse IP literals and internal names (cloud metadata, localhost, LAN).
      const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      if (isIP(host) || /(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(host)) return 'Use the public domain name of the feed, not an IP or internal address.';
      if (u.username || u.password || (u.port && u.port !== '443')) return 'Use a plain https:// feed address without a port or login.';
      return null;
    } catch { return 'Use a full https:// feed address.'; }
  },
  unavailable: () => null,
  async fetch(s, f) {
    if (!(await allowedByRobots(f, s.identifier))) throw new SourceError('robots.txt of this site does not allow reading this feed');
    const res = await getRaw(f, s.identifier, 'application/rss+xml, application/atom+xml, application/xml, text/xml');
    const xml = await res.text();
    if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) throw new SourceError('This address is not an RSS or Atom feed');
    return parseFeed(xml.slice(0, 5_000_000), s);
  },
};

/* ------------------------------------------------------------------ manual */

const manual: Connector = {
  kind: 'manual',
  label: 'Added by admin',
  complete: false,
  minIntervalHours: 0,
  identifierHint: '',
  checkIdentifier: () => null,
  unavailable: () => 'Manual jobs are added in the Jobs tab.',
  fetch: async () => [],
};

export const CONNECTORS: Record<SourceKind, Connector> = { greenhouse, lever, ashby, smartrecruiters, workable, remotive, jobicy, rss, manual };

/** Higher wins when the same job is found twice: the employer's own page beats an aggregator. */
export const SOURCE_PRIORITY: Record<SourceKind, number> = { manual: 4, greenhouse: 3, lever: 3, ashby: 3, smartrecruiters: 3, workable: 3, rss: 2, remotive: 1, jobicy: 1 };

/** Added in migration 014 for databases that already had sources; part of the first-start list for new ones. Keep the two in step. */
export const NEW_SOURCES_014: Array<{ kind: SourceKind; name: string; identifier: string; company: string | null }> = [
  { kind: 'smartrecruiters', name: 'Swiggy', identifier: 'Swiggy', company: 'Swiggy' },
  { kind: 'smartrecruiters', name: 'Bosch', identifier: 'BoschGroup', company: 'Bosch' },
  { kind: 'smartrecruiters', name: 'Sutherland', identifier: 'Sutherland', company: 'Sutherland' },
  { kind: 'smartrecruiters', name: 'Wabtec', identifier: 'Wabtec', company: 'Wabtec' },
  { kind: 'smartrecruiters', name: 'Experian', identifier: 'Experian', company: 'Experian' },
  { kind: 'smartrecruiters', name: 'Freshworks', identifier: 'Freshworks', company: 'Freshworks' },
  { kind: 'smartrecruiters', name: 'Continental', identifier: 'Continental', company: 'Continental' },
  { kind: 'greenhouse', name: 'Databricks', identifier: 'databricks', company: 'Databricks' },
  { kind: 'greenhouse', name: 'Zeta Global', identifier: 'zetaglobal', company: 'Zeta Global' },
  { kind: 'greenhouse', name: 'slice', identifier: 'slice', company: 'slice' },
  { kind: 'ashby', name: 'Composio', identifier: 'composio', company: 'Composio' },
  { kind: 'ashby', name: 'Bolna', identifier: 'bolna', company: 'Bolna' },
  { kind: 'lever', name: 'Pocket FM', identifier: 'pocketfm', company: 'Pocket FM' },
];

/** The starting registry. Every board below was checked to be public and listing jobs in India. The admin can change all of it. */
export const DEFAULT_SOURCES: Array<{ kind: SourceKind; name: string; identifier: string; company: string | null }> = [
  { kind: 'remotive', name: 'Remotive (remote jobs)', identifier: '', company: null },
  { kind: 'jobicy', name: 'Jobicy (remote jobs)', identifier: '', company: null },
  { kind: 'greenhouse', name: 'Razorpay', identifier: 'razorpaysoftwareprivatelimited', company: 'Razorpay' },
  { kind: 'greenhouse', name: 'Groww', identifier: 'groww', company: 'Groww' },
  { kind: 'greenhouse', name: 'InMobi', identifier: 'inmobi', company: 'InMobi' },
  { kind: 'greenhouse', name: 'HackerRank', identifier: 'hackerrank', company: 'HackerRank' },
  { kind: 'greenhouse', name: 'Druva', identifier: 'druva', company: 'Druva' },
  { kind: 'greenhouse', name: 'Rubrik', identifier: 'rubrik', company: 'Rubrik' },
  { kind: 'lever', name: 'CRED', identifier: 'cred', company: 'CRED' },
  { kind: 'lever', name: 'Meesho', identifier: 'meesho', company: 'Meesho' },
  { kind: 'lever', name: 'Paytm', identifier: 'paytm', company: 'Paytm' },
  { kind: 'lever', name: 'Zeta', identifier: 'zeta', company: 'Zeta' },
  { kind: 'lever', name: 'Hevo Data', identifier: 'hevodata', company: 'Hevo Data' },
  { kind: 'lever', name: 'Mindtickle', identifier: 'mindtickle', company: 'Mindtickle' },
  { kind: 'lever', name: 'FamPay', identifier: 'fampay', company: 'FamPay' },
  { kind: 'ashby', name: 'Sarvam AI', identifier: 'sarvam', company: 'Sarvam AI' },
  { kind: 'ashby', name: 'Atlan', identifier: 'atlan', company: 'Atlan' },
  ...NEW_SOURCES_014,
];
