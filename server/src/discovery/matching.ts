import { skillKey } from '../data/technologies.js';
import { distanceKm } from './places.js';
import { isInternTitle, isSeniorTitle, roleMatch, type EmploymentType, type RemoteScope, type RoleMatch, type WorkMode } from './normalize.js';

/**
 * Explainable, rule-based matching. No AI and no hidden model: every number comes from the
 * parts listed below, and a part we know nothing about is left out instead of counted as a hit.
 *
 *   Role 30 · Skills 35 · Experience 15 · Location 10 · Work mode 10
 *
 * The score is a guide for sorting, not a chance of being hired. Without the user's skills,
 * or when a posting names no skills we can read, no score is shown at all.
 */

/** Same four levels as the profile. Internships count as Fresher: a student or intern is a fresher here. */
export const EXP_LEVELS = ['fresher', '0-1', '1-3', '3-5', 'any'] as const;
export type ExpLevel = (typeof EXP_LEVELS)[number];
const RANGES: Record<Exclude<ExpLevel, 'any'>, [number, number]> = { fresher: [0, 0], '0-1': [0, 1], '1-3': [1, 3], '3-5': [3, 5] };
/** Saved searches from older versions used finer levels; they map onto the four above. */
const LEGACY_EXP: Record<string, ExpLevel> = { internship: 'fresher', '1-2': '1-3', '2-3': '1-3', '5-8': '3-5', '8+': '3-5' };
export const toExpLevels = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => (typeof x === 'string' && x in LEGACY_EXP ? LEGACY_EXP[x] : x)))] : v);
/** Only these role matches are shown: the job title must be the role the user picked (or another name for it). */
const SHOWN_ROLE_MATCHES: ReadonlySet<RoleMatch> = new Set<RoleMatch>(['exact', 'alias']);
export const WEIGHTS = { role: 30, skills: 35, experience: 15, location: 10, mode: 10 } as const;

export type SearchMode = 'onsite' | 'remote' | 'hybrid';

export type Criteria = {
  role: { name: string; aliases: string[] };
  skills: string[];
  experience: ExpLevel[];
  employmentTypes: EmploymentType[];
  modes: SearchMode[];
  /** Primary city (null for a remote-only search). */
  center: { name: string; lat: number; lon: number } | null;
  radiusKm: number;
  /** Primary city plus the nearby cities the user kept. */
  places: string[];
  includeRestrictedRemote: boolean;
};

export type JobForMatch = {
  title: string;
  cities: string[];
  city: string | null;
  lat: number | null;
  lon: number | null;
  work_mode: WorkMode;
  remote_scope: RemoteScope | null;
  employment_type: EmploymentType;
  exp_min: number | null;
  exp_max: number | null;
  skills: string[];
  preferred_skills: string[];
};

export type Explanation = {
  role: { level: Exclude<RoleMatch, null> };
  skills: { known: boolean; matched: string[]; missing: string[]; preferredMatched: string[]; preferredMissing: string[] };
  experience: { status: 'fits' | 'internship' | 'not_specified' | 'any' };
  location: { status: 'in_city' | 'nearby' | 'remote_india' | 'remote_worldwide' | 'remote_region' | 'remote_unknown' | 'remote_restricted'; city: string | null; km: number | null };
  mode: { status: 'fits' | 'unknown' };
  score: number | null;
  /** One or two plain sentences, for example "Your resume matches React and Node.js. The job also asks for Express, which was not found in your uploaded resume." */
  summary: string;
};

export type Evaluation = { include: false } | { include: true; modeUnknown: boolean; distanceKm: number | null; explanation: Explanation };

const ROLE_VALUE: Record<Exclude<RoleMatch, null>, number> = { exact: 1, alias: 0.95, tokens: 0.8, related: 0.6 };

const isIntern = (j: JobForMatch) => j.employment_type === 'internship' || isInternTitle(j.title);

/** Does the posting's experience fit what the user picked? 'unknown' = the posting does not say. */
export function experienceFit(j: JobForMatch, chosen: ExpLevel[]): 'fits' | 'internship' | 'not_specified' | 'any' | 'no' {
  if (chosen.length === 0 || chosen.includes('any')) return 'any';
  if (isIntern(j)) return chosen.includes('fresher') ? 'internship' : 'no';
  const ranges = chosen.filter((c): c is keyof typeof RANGES => c in RANGES).map((c) => RANGES[c]);
  if (ranges.length === 0) return 'no';
  if (j.exp_min !== null) {
    const lo = j.exp_min;
    const hi = j.exp_max ?? 60;
    return ranges.some(([a, b]) => lo <= b && hi >= a) ? 'fits' : 'no';
  }
  // Unknown experience is never assumed to be fresher-friendly. It is shown as "Not specified",
  // except that a senior title is left out for someone who picked only early-career levels.
  const maxPicked = Math.max(...ranges.map(([, b]) => b));
  if (isSeniorTitle(j.title) && maxPicked <= 2) return 'no';
  return 'not_specified';
}

function locationFit(j: JobForMatch, c: Criteria): Explanation['location'] | null {
  if (j.work_mode === 'remote') {
    if (!c.modes.includes('remote')) return null;
    const scope = j.remote_scope ?? 'unknown';
    if (scope === 'restricted' && !c.includeRestrictedRemote) return null;
    const status = scope === 'india' ? 'remote_india' : scope === 'worldwide' ? 'remote_worldwide' : scope === 'region' ? 'remote_region' : scope === 'restricted' ? 'remote_restricted' : 'remote_unknown';
    return { status, city: null, km: null };
  }
  if (!c.center) return null;
  const keep = new Set(c.places.map((p) => p.toLowerCase()));
  const named = j.cities.filter((x) => keep.has(x.toLowerCase()));
  let km: number | null = null;
  if (j.lat !== null && j.lon !== null) km = Math.round(distanceKm(c.center, { lat: j.lat, lon: j.lon }));
  // A city in the job's list counts even when its first city is elsewhere ("Mumbai / Ahmedabad").
  if (named.length > 0) {
    const inCity = named.some((x) => x.toLowerCase() === c.center!.name.toLowerCase());
    return { status: inCity ? 'in_city' : 'nearby', city: inCity ? c.center.name : named[0]!, km: inCity ? 0 : km };
  }
  return null;
}

const listText = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * widened: the search found nothing for the role itself and now looks at related roles
 * (see related.ts). Then all title words matching is enough, and the job is marked "related".
 */
export function evaluate(j: JobForMatch, c: Criteria, opts: { widened?: boolean } = {}): Evaluation {
  // Only the role the user picked: a Data Analyst search shows Data Analyst jobs, nothing merely similar.
  const found = roleMatch(j.title, c.role);
  if (!found || (!opts.widened && !SHOWN_ROLE_MATCHES.has(found))) return { include: false };
  const role: Exclude<RoleMatch, null> = opts.widened ? 'related' : found;

  const loc = locationFit(j, c);
  if (!loc) return { include: false };

  const modeUnknown = j.work_mode === 'unknown';
  if (!modeUnknown && !c.modes.includes(j.work_mode as SearchMode)) return { include: false };

  const exp = experienceFit(j, c.experience);
  if (exp === 'no') return { include: false };

  // Internships are decided by the experience level (Fresher), not by the job type chips.
  if (c.employmentTypes.length > 0 && !isIntern(j)) {
    const ok = c.employmentTypes.includes(j.employment_type) || j.employment_type === 'unknown';
    if (!ok) return { include: false };
  }

  // Skills: compared on one shared synonym map ("reactjs" = "React").
  const mine = new Set(c.skills.map(skillKey));
  const matched = j.skills.filter((s) => mine.has(skillKey(s)));
  const missing = j.skills.filter((s) => !mine.has(skillKey(s)));
  const preferredMatched = j.preferred_skills.filter((s) => mine.has(skillKey(s)));
  const preferredMissing = j.preferred_skills.filter((s) => !mine.has(skillKey(s)));
  const skillsKnown = j.skills.length + j.preferred_skills.length > 0;

  // Score: only when both sides have skills; parts that are unknown are left out of the total.
  let score: number | null = null;
  if (c.skills.length > 0 && skillsKnown) {
    const parts: Array<[number, number]> = [[WEIGHTS.role, ROLE_VALUE[role]]];
    const need = j.skills.length + 0.5 * j.preferred_skills.length;
    parts.push([WEIGHTS.skills, (matched.length + 0.5 * preferredMatched.length) / need]);
    if (exp === 'fits' || exp === 'internship') parts.push([WEIGHTS.experience, 1]);
    if (loc.status === 'in_city' || loc.status === 'remote_india' || loc.status === 'remote_worldwide') parts.push([WEIGHTS.location, 1]);
    else if (loc.status === 'nearby') parts.push([WEIGHTS.location, loc.km !== null && c.radiusKm > 0 ? Math.max(0.6, 1 - 0.4 * (loc.km / c.radiusKm)) : 0.8]);
    else if (loc.status === 'remote_region') parts.push([WEIGHTS.location, 0.7]);
    else if (loc.status === 'remote_restricted') parts.push([WEIGHTS.location, 0.2]);
    if (!modeUnknown) parts.push([WEIGHTS.mode, 1]);
    const total = parts.reduce((n, [w]) => n + w, 0);
    score = Math.round((100 * parts.reduce((n, [w, v]) => n + w * v, 0)) / total);
  }

  const sentences: string[] = [];
  if (c.skills.length === 0) sentences.push('Add your skills to see which ones this job asks for.');
  else if (!skillsKnown) sentences.push('This posting does not name skills we could read, so no match score is shown.');
  else {
    if (matched.length + preferredMatched.length > 0) sentences.push(`Your resume matches ${listText([...matched, ...preferredMatched].slice(0, 6))}.`);
    else sentences.push('None of the skills this posting names were found in your resume.');
    if (missing.length > 0) sentences.push(`The job also asks for ${listText(missing.slice(0, 5))}, which ${missing.length === 1 ? 'was' : 'were'} not found in your uploaded resume.`);
  }

  return {
    include: true,
    modeUnknown,
    distanceKm: loc.km,
    explanation: {
      role: { level: role },
      skills: { known: skillsKnown, matched, missing, preferredMatched, preferredMissing },
      experience: { status: exp },
      location: loc,
      mode: { status: modeUnknown ? 'unknown' : 'fits' },
      score,
      summary: sentences.join(' '),
    },
  };
}
