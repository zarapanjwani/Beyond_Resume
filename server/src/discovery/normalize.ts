import { createHash } from 'node:crypto';
import { TECH_ENTRIES, findTechnologies, isAmbiguousName } from '../data/technologies.js';
import { placesInText } from './places.js';

/**
 * Turns a listing from any source into one stored shape. Pure functions only (unit tested).
 * Rule throughout: never invent. Anything a posting does not say stays null / 'unknown'.
 */

export const WORK_MODES = ['onsite', 'remote', 'hybrid', 'unknown'] as const;
export const EMPLOYMENT_TYPES = ['full_time', 'internship', 'part_time', 'contract', 'freelance', 'temporary', 'unknown'] as const;
export type WorkMode = (typeof WORK_MODES)[number];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type RemoteScope = 'india' | 'worldwide' | 'region' | 'restricted' | 'unknown';

/** What a connector hands over. Only the fields a source really provides are filled. */
export type RawJob = {
  sourceJobId: string;
  title: string;
  company: string;
  companyUrl?: string | null;
  descriptionHtml?: string | null;
  descriptionText?: string | null;
  location: string;
  extraLocations?: string[];
  /** The source states the work mode itself (Lever, Ashby). */
  workMode?: WorkMode | null;
  /** The whole board lists remote jobs only (Remotive, Jobicy). */
  remoteBoard?: boolean;
  /** Who may apply to a remote job ("Worldwide", "USA only"). */
  remoteRegion?: string | null;
  employmentType?: string | null;
  salary?: { min?: number | null; max?: number | null; currency?: string | null; period?: string | null; text?: string | null } | null;
  postedAt?: string | number | Date | null;
  applyUrl: string;
  sourceUrl: string;
  linkedinUrl?: string | null;
  /** The job board a search API found the posting on ("LinkedIn", "Naukri.com"). */
  publisher?: string | null;
};

export type RoleDef = { id: number; name: string; aliases: string[] };

export type JobRecord = {
  sourceJobId: string;
  fingerprint: string;
  contentHash: string;
  title: string;
  roleId: number | null;
  company: string;
  companyUrl: string | null;
  description: string;
  skills: string[];
  preferredSkills: string[];
  location: string;
  cities: string[];
  city: string | null;
  state: string | null;
  country: string | null;
  lat: number | null;
  lon: number | null;
  workMode: WorkMode;
  remoteScope: RemoteScope | null;
  remoteRegion: string | null;
  employmentType: EmploymentType;
  expMin: number | null;
  expMax: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryText: string | null;
  postedAt: Date | null;
  applyUrl: string;
  sourceUrl: string;
  linkedinUrl: string | null;
  sourceLabel: string | null;
};

/* ------------------------------------------------------------------ text */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', middot: '·' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML to readable plain text with paragraphs and bullets kept. Escaped HTML (Greenhouse) is decoded first. */
export function htmlToText(html: string): string {
  let s = html;
  if (/&lt;\/?[a-z]/i.test(s)) s = decodeEntities(s);
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|h[1-6]|ul|ol|li|tr|section)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  s = decodeEntities(s);
  return s.split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
export const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export function safeUrl(u: unknown): string | null {
  try {
    const x = new URL(String(u ?? '').trim());
    return (x.protocol === 'https:' || x.protocol === 'http:') && x.hostname.includes('.') ? x.toString() : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ experience */

const INTERN_RE = /\b(intern|interns|internship|trainee|apprentice|apprenticeship)\b/i;
const SENIOR_RE = /\b(senior|sr\.?|lead|principal|staff|head|director|vp|vice president|chief|architect|manager)\b/i;
export const isInternTitle = (title: string) => INTERN_RE.test(title);
/** Level numbers that mean experience: "SDE 2", "SDE-II", "Engineer III", "Software Development Engineer 3". */
const LEVEL_RE = /\b(sde|sdet|engineer|developer|analyst|scientist|designer)\s*[-–]?\s*(ii|iii|iv|[2-9])\b/i;
export const isSeniorTitle = (title: string) => (SENIOR_RE.test(title) || LEVEL_RE.test(title)) && !INTERN_RE.test(title);

/**
 * Years of experience a posting asks for, or null when it does not say.
 * "2-4 years of experience", "3+ years", "minimum 5 yrs experience", "freshers can apply".
 */
export function parseExperience(text: string): { min: number; max: number | null } | null {
  const t = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  const ok = (min: number, max: number | null) => min <= 25 && (max === null || (max <= 30 && max >= min));
  const range = /(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)(?:'s)?\b(?:[^.\n]{0,40}?)\b(?:experience|exp)\b/.exec(t);
  if (range && ok(Number(range[1]), Number(range[2]))) return { min: Number(range[1]), max: Number(range[2]) };
  const plus = /(\d{1,2})\s*\+\s*(?:years?|yrs?)\b/.exec(t)
    ?? /(?:minimum|min\.?|at ?least)\s*(?:of\s+)?(\d{1,2})\s*(?:years?|yrs?)\b/.exec(t)
    ?? /\b(\d{1,2})\s*(?:years?|yrs?)(?:'s)?\s+(?:of\s+)?(?:[a-z/&-]+\s+){0,3}?(?:experience|exp)\b/.exec(t);
  if (plus && ok(Number(plus[1]), null)) return { min: Number(plus[1]), max: null };
  if (/\b(freshers?|entry[- ]level|no (prior |previous )?(work )?experience (is )?(required|needed)|0 years)\b/.test(t)) return { min: 0, max: 1 };
  return null;
}

/* ------------------------------------------------------------------ work mode, employment type */

export function detectWorkMode(j: { title: string; location: string; description: string; workMode?: WorkMode | null; remoteBoard?: boolean }): WorkMode {
  if (j.workMode && j.workMode !== 'unknown') return j.workMode;
  if (j.remoteBoard) return 'remote';
  const head = `${j.title} ${j.location}`.toLowerCase();
  if (/\bhybrid\b/.test(head)) return 'hybrid';
  if (/\b(remote|work from home|wfh)\b/.test(head)) return 'remote';
  if (/\b(on-?site|in-office|work from office|wfo)\b/.test(head)) return 'onsite';
  const d = j.description.toLowerCase();
  // "hybrid cloud" is not a work arrangement, so only clear phrases count.
  if (/\bhybrid (work|working|model|role|position|setup|set-up|arrangement|schedule|mode|policy)\b|\b(role|position|job) is hybrid\b|\bwork(ing)? (in )?(a )?hybrid\b/.test(d)) return 'hybrid';
  if (/\b(fully remote|100% remote|remote[- ]first|(role|position|job) is (fully )?remote|remote (role|position|job|opportunity)|work from home)\b/.test(d)) return 'remote';
  if (/\b(on-?site (role|position|job)|(role|position|job) is on-?site|work(ing)? from (the |our )?office|in[- ]office|days a week (from|in) (the |our )?office|work from office)\b/.test(d)) return 'onsite';
  return 'unknown';
}

export function detectEmploymentType(raw: string | null | undefined, title: string): EmploymentType {
  if (INTERN_RE.test(title)) return 'internship';
  const t = (raw ?? '').toLowerCase();
  if (/intern/.test(t)) return 'internship';
  if (/part[\s_-]?time/.test(t)) return 'part_time';
  if (/full[\s_-]?time|permanent|fulltime|regular/.test(t)) return 'full_time';
  if (/freelanc/.test(t)) return 'freelance';
  if (/contract/.test(t)) return 'contract';
  if (/\btemp(orary)?\b/.test(t)) return 'temporary';
  const tl = title.toLowerCase();
  if (/\bcontract(ual)?\b/.test(tl)) return 'contract';
  if (/\bpart[- ]time\b/.test(tl)) return 'part_time';
  if (/\bfreelanc/.test(tl)) return 'freelance';
  return 'unknown';
}

/* ------------------------------------------------------------------ location */

const FOREIGN: Array<[RegExp, string]> = [
  [/\b(united states|usa|u\.s\.a?\.?|us only|us-based|new york|san francisco|seattle|austin|boston|chicago|los angeles|california|texas)\b/i, 'United States'],
  [/\b(united kingdom|uk|london|england|manchester)\b/i, 'United Kingdom'], [/\b(canada|toronto|vancouver|montreal)\b/i, 'Canada'],
  [/\b(germany|berlin|munich)\b/i, 'Germany'], [/\b(france|paris)\b/i, 'France'], [/\b(netherlands|amsterdam)\b/i, 'Netherlands'], [/\b(ireland|dublin)\b/i, 'Ireland'],
  [/\b(spain|madrid|barcelona)\b/i, 'Spain'], [/\b(poland|warsaw|krakow)\b/i, 'Poland'], [/\bsingapore\b/i, 'Singapore'], [/\b(australia|sydney|melbourne)\b/i, 'Australia'],
  [/\b(japan|tokyo)\b/i, 'Japan'], [/\b(brazil|sao paulo|são paulo)\b/i, 'Brazil'], [/\b(mexico)\b/i, 'Mexico'], [/\b(philippines|manila)\b/i, 'Philippines'],
  [/\b(uae|dubai|abu dhabi|united arab emirates)\b/i, 'United Arab Emirates'], [/\b(israel|tel aviv)\b/i, 'Israel'], [/\b(indonesia|jakarta)\b/i, 'Indonesia'], [/\b(malaysia|kuala lumpur)\b/i, 'Malaysia'],
  [/\b(saudi arabia|riyadh)\b/i, 'Saudi Arabia'], [/\b(portugal|lisbon)\b/i, 'Portugal'], [/\b(argentina|colombia|chile|peru)\b/i, 'Latin America'],
];
export const foreignCountry = (text: string): string | null => FOREIGN.find(([re]) => re.test(text))?.[1] ?? null;

export function parseLocation(text: string, extra: string[] = []): Pick<JobRecord, 'location' | 'cities' | 'city' | 'state' | 'country' | 'lat' | 'lon'> {
  const all = [text, ...extra].filter(Boolean).join(' | ');
  const places = placesInText(all);
  const saysIndia = /\bindia\b/i.test(all);
  const foreign = foreignCountry(all);
  const first = places[0] ?? null;
  return {
    location: clip(oneLine(text || extra.join(', ')), 200),
    cities: places.map((p) => p.name),
    city: first?.name ?? null,
    state: first?.state ?? null,
    country: first || saysIndia ? 'India' : foreign,
    lat: first?.lat ?? null,
    lon: first?.lon ?? null,
  };
}

/** Who may apply to a remote job. Never assumes India is allowed. */
export function remoteScope(region: string | null | undefined): { scope: RemoteScope; region: string | null } {
  const t = oneLine(region ?? '');
  if (!t || /^remote$/i.test(t)) return { scope: 'unknown', region: null };
  if (/\bindia\b/i.test(t) || placesInText(t).length > 0) return { scope: 'india', region: t };
  if (/\b(worldwide|anywhere|global|globally|any ?where in the world|world ?wide|all countries)\b/i.test(t)) return { scope: 'worldwide', region: t };
  if (/\b(apac|asia|asia[- ]pacific|south asia)\b/i.test(t)) return { scope: 'region', region: t };
  if (foreignCountry(t) || /\b(emea|europe|eu|americas|latam|north america|cet|est|pst|africa|nordics)\b/i.test(t)) return { scope: 'restricted', region: t };
  return { scope: 'unknown', region: t };
}

/* ------------------------------------------------------------------ skills */

/** Soft skills appear in almost every posting, so they say nothing about fit and are not listed. */
const GENERIC = new Set(['Communication Skills', 'Leadership', 'Teamwork', 'Problem Solving', 'Time Management', 'Public Speaking', 'Agile', 'Git']);
const AMBIGUOUS = TECH_ENTRIES.filter((e) => e.exact).map((e) => e.canonical);
const LIST_SEP = String.raw`(?:,|/|\||;|\band\b|\bor\b|•|\()`;

/** Short names like "Go", "R" or "Express" are words too. They count only in the title or inside a list of skills. */
function ambiguousFound(canonical: string, text: string, title: string): boolean {
  const entry = TECH_ENTRIES.find((e) => e.canonical === canonical);
  if (!entry) return false;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  if (new RegExp(`(?<![A-Za-z0-9+#.])${esc(canonical)}(?![A-Za-z0-9+#])`).test(title)) return true;
  for (const a of entry.aliases) {
    if (a === canonical || a.length < 4) continue;
    if (new RegExp(`(?<![A-Za-z0-9])${esc(a)}(?![A-Za-z0-9])`, 'i').test(text)) return true;
  }
  const c = esc(canonical);
  return new RegExp(`${LIST_SEP}\\s*${c}(?![A-Za-z0-9+#])|(?<![A-Za-z0-9+#.])${c}\\s*${LIST_SEP}`).test(text);
}

export function extractSkills(title: string, description: string): { required: string[]; preferred: string[] } {
  const cut = /\b(nice[- ]to[- ]have|good[- ]to[- ]have|preferred (qualifications|skills|experience)|bonus points?|pluses|it would be (great|nice) if|desirable|what would make you stand out)\b/i.exec(description);
  const head = cut ? description.slice(0, cut.index) : description;
  const tail = cut ? description.slice(cut.index) : '';
  // Case-sensitive names ("Express", "Go") are checked on their own, so "Express.js" or "golang" in any case still count.
  const keep = (text: string) => [...new Set([
    ...findTechnologies(`${title}\n${text}`).filter((s) => !isAmbiguousName(s)),
    ...AMBIGUOUS.filter((s) => ambiguousFound(s, text, title)),
  ])].filter((s) => !GENERIC.has(s));
  const required = keep(head).slice(0, 25);
  const preferred = keep(tail).filter((s) => !required.includes(s)).slice(0, 15);
  return { required, preferred };
}

/* ------------------------------------------------------------------ roles */

/** Title words compared on meaning: developer/engineer/programmer are one word here, punctuation is ignored. */
export function titleKey(s: string): string {
  return ` ${s.toLowerCase()
    .replace(/\.net\b/g, ' dotnet ').replace(/c\+\+/g, ' cplusplus ').replace(/c#/g, ' csharp ')
    .replace(/\b(node|vue|react|next|express)\.?js\b/g, '$1')
    .replace(/\bfront[\s-]?end\b/g, 'frontend').replace(/\bback[\s-]?end\b/g, 'backend').replace(/\bfull[\s-]?stack\b/g, 'fullstack')
    .replace(/\bui\s*\/\s*ux\b|\bux\s*\/\s*ui\b/g, 'ui ux')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .replace(/\b(engineer|engineers|developer|developers|programmer|dev)\b/g, 'eng')
    .replace(/\s+/g, ' ').trim()} `;
}
const STOP = new Set(['and', 'of', 'the', 'in', 'for', 'a', 'an', 'to']);
const tokens = (k: string) => k.trim().split(' ').filter((w) => w && !STOP.has(w));

export type RoleMatch = 'exact' | 'alias' | 'tokens' | 'related' | null;

/** Technical internships count as "related" to each other: an SWE intern search also shows SDE, full-stack, AI and data interns. */
const TECH_WORD_RE = /\b(software|sde|swe|sdet|eng|engineering|frontend|backend|fullstack|web|mobile|android|ios|ai|ml|machine learning|deep learning|genai|llm|data|security|cyber|cloud|devops|qa|testing|research|computer|programming|coding|it)\b/;
const NON_TECH_RE = /\b(sales|marketing|talent|recruit\w*|hr|human resources|people|content|social media|finance|accounting|legal|ops|operations|business|growth|design|product management|customer|support)\b/;
export const isTechInternRole = (role: { name: string }) => INTERN_RE.test(role.name) && TECH_WORD_RE.test(titleKey(role.name)) && !NON_TECH_RE.test(titleKey(role.name));
const isTechInternTitle = (title: string) => INTERN_RE.test(title) && TECH_WORD_RE.test(titleKey(title)) && !NON_TECH_RE.test(titleKey(title));

/** How well a title fits one role. Words must all be present: a vaguely similar title is not a match. */
export function roleMatch(title: string, role: { name: string; aliases: string[] }): RoleMatch {
  const t = titleKey(title);
  if (t.includes(titleKey(role.name))) return 'exact';
  if (role.aliases.some((a) => t.includes(titleKey(a)))) return 'alias';
  const have = new Set(tokens(t));
  for (const term of [role.name, ...role.aliases]) {
    const need = tokens(titleKey(term));
    if (need.length >= 2 && need.every((w) => have.has(w))) return 'tokens';
  }
  if (isTechInternRole(role) && isTechInternTitle(title)) return 'related';
  return null;
}

/**
 * The catalogue role a title belongs to. The longest matching name or alias wins, so
 * "Software Engineer Intern" goes to the intern role, not to "Software Engineer".
 */
export function assignRole(title: string, roles: RoleDef[]): number | null {
  const t = titleKey(title);
  let best: { id: number; len: number; rank: number } | null = null;
  for (const r of roles) {
    if (!roleMatch(title, r)) continue;
    const terms = [{ k: titleKey(r.name), rank: 3 }, ...r.aliases.map((a) => ({ k: titleKey(a), rank: 2 }))].filter((x) => t.includes(x.k));
    const top = terms.sort((a, b) => b.k.length - a.k.length || b.rank - a.rank)[0] ?? { k: '', rank: 1 };
    if (!best || top.k.length > best.len || (top.k.length === best.len && top.rank > best.rank)) best = { id: r.id, len: top.k.length, rank: top.rank };
  }
  return best?.id ?? null;
}

/* ------------------------------------------------------------------ salary, dates */

export function formatSalary(min: number | null, max: number | null, currency: string | null, period: string | null): string | null {
  if (!min && !max) return null;
  const cur = (currency ?? '').toUpperCase();
  const lo = min || max!;
  const hi = max && min && max !== min ? max : null;
  if ((cur === 'INR' || cur === '₹') && (!period || /year|annual/i.test(period))) {
    const lpa = (n: number) => (n >= 100000 ? `${+(n / 100000).toFixed(1)}` : `${+(n / 100000).toFixed(2)}`);
    return `₹${lpa(lo)}${hi ? `–${lpa(hi)}` : ''} LPA`;
  }
  const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const sym = cur === 'USD' ? '$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : cur === 'INR' ? '₹' : cur ? `${cur} ` : '';
  const per = period ? ` / ${period.toLowerCase().replace(/^per[\s_-]?/, '').replace(/ly$/, '').replace(/^annual$/, 'year')}` : '';
  return `${sym}${fmt(lo)}${hi ? `–${fmt(hi)}` : ''}${per}`;
}

export function parseDate(v: unknown, now = Date.now()): Date | null {
  if (v === null || v === undefined || v === '') return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : v instanceof Date ? v : new Date(String(v));
  const ms = d.getTime();
  if (!Number.isFinite(ms) || ms > now + 86_400_000 || ms < Date.UTC(2000, 0, 1)) return null;
  return d;
}

/* ------------------------------------------------------------------ duplicates */

const COMPANY_NOISE = /\b(pvt|private|ltd|limited|llp|inc|llc|corp|corporation|co|company|technologies|technology|tech|solutions|software|services|india|labs|global|group|the)\b/g;
export const normCompany = (s: string) => s.toLowerCase().replace(/[.,&()]/g, ' ').replace(COMPANY_NOISE, ' ').replace(/[^a-z0-9]+/g, '');
export const normTitle = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim();
const sha1 = (s: string) => createHash('sha1').update(s).digest('hex');

/** Same company, same title, same place (or both remote) = probably the same job on two sites. */
export function fingerprintOf(j: { company: string; title: string; workMode: WorkMode; city: string | null; location: string }): string {
  const where = j.workMode === 'remote' ? 'remote' : j.city ? j.city.toLowerCase() : normTitle(j.location);
  return sha1(`${normCompany(j.company)}|${normTitle(j.title)}|${where}`);
}

const words = (s: string) => new Set(s.toLowerCase().slice(0, 3000).split(/[^a-z0-9+#]+/).filter((w) => w.length >= 3));
/** Word overlap of two descriptions, 0 to 1. */
export function similarity(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

/**
 * Two records with the same fingerprint are merged only when their texts agree too,
 * so two different openings with the same title are kept apart. A short text
 * (aggregators often keep only an excerpt) cannot disagree, so it is trusted.
 */
export const looksSame = (a: string, b: string) => a.length < 400 || b.length < 400 || similarity(a, b) >= 0.35;

/* ------------------------------------------------------------------ all together */

export function normalizeJob(raw: RawJob, roles: RoleDef[]): JobRecord | null {
  const title = clip(oneLine(decodeEntities(raw.title ?? '')), 200);
  const applyUrl = safeUrl(raw.applyUrl) ?? safeUrl(raw.sourceUrl);
  const sourceUrl = safeUrl(raw.sourceUrl) ?? applyUrl;
  if (!title || !applyUrl || !sourceUrl || !raw.sourceJobId) return null;
  const company = clip(oneLine(decodeEntities(raw.company ?? '')), 120) || 'Company not listed';
  const description = clip(raw.descriptionText ? raw.descriptionText.trim() : htmlToText(raw.descriptionHtml ?? ''), 20_000);
  const loc = parseLocation(decodeEntities(raw.location ?? ''), raw.extraLocations ?? []);
  const workMode = detectWorkMode({ title, location: loc.location, description, workMode: raw.workMode, remoteBoard: raw.remoteBoard });
  const scope = workMode === 'remote' ? remoteScope(raw.remoteRegion ?? loc.location) : null;
  const exp = isInternTitle(title) ? null : parseExperience(`${title}\n${description}`);
  const skills = extractSkills(title, description);
  const s = raw.salary ?? null;
  const salaryMin = s?.min && s.min > 0 ? Math.round(s.min) : null;
  const salaryMax = s?.max && s.max > 0 ? Math.round(s.max) : null;
  const salaryCurrency = s?.currency ? s.currency.toUpperCase().slice(0, 8) : null;
  const salaryPeriod = s?.period ? s.period.toLowerCase().slice(0, 20) : null;
  const salaryText = formatSalary(salaryMin, salaryMax, salaryCurrency, salaryPeriod) ?? (s?.text ? clip(oneLine(s.text), 80) : null);
  const employmentType = detectEmploymentType(raw.employmentType, title);
  const rec: Omit<JobRecord, 'fingerprint' | 'contentHash'> = {
    sourceJobId: String(raw.sourceJobId).slice(0, 200),
    title,
    roleId: assignRole(title, roles),
    company,
    companyUrl: safeUrl(raw.companyUrl),
    description,
    skills: skills.required,
    preferredSkills: skills.preferred,
    ...loc,
    workMode,
    remoteScope: scope?.scope ?? null,
    remoteRegion: scope?.region ? clip(scope.region, 120) : null,
    employmentType,
    expMin: exp?.min ?? null,
    expMax: exp?.max ?? null,
    salaryMin,
    salaryMax,
    salaryCurrency,
    salaryPeriod,
    salaryText,
    postedAt: parseDate(raw.postedAt),
    applyUrl,
    sourceUrl,
    linkedinUrl: raw.linkedinUrl && /^https:\/\/([a-z]+\.)?linkedin\.com\/jobs\/view\//i.test(raw.linkedinUrl) ? safeUrl(raw.linkedinUrl) : null,
    sourceLabel: raw.publisher ? decodeEntities(raw.publisher).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || null : null,
  };
  return {
    ...rec,
    fingerprint: fingerprintOf(rec),
    contentHash: sha1([rec.title, rec.location, rec.description, rec.applyUrl, rec.employmentType, rec.salaryText ?? '', rec.workMode].join('\u0001')),
  };
}
