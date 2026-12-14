import { titleKey } from './normalize.js';

/**
 * Related roles, for when a search finds nothing for the exact role. Pure functions (unit tested).
 *
 * The search widens in steps, and the page always says which step it is on:
 *   1. the role itself (exact title or another name for it)
 *   2. related roles: the same role without "Junior"/"Senior" etc., plus up to 3 close roles
 *   3. the top 5 roles nearest to it
 * Closeness is rule-based and explainable: shared title words, shared typical skills,
 * the same category, and a short list of known neighbours (web -> frontend, full stack ...).
 */

export type CatalogueRole = { id: number; name: string; category: string; aliases: string[]; skills: string[] };
export type RankedRole = { id: number; name: string; aliases: string[]; score: number };

/** Words that say how senior a job is, not what the job is. "Junior Web Developer" is a Web Developer job. */
const LEVEL_WORDS = /\b(junior|jr|senior|sr|trainee|fresher|freshers|graduate|entry[\s-]?level|associate|lead|principal|staff|i|ii|iii|iv|1|2|3)\b\.?/gi;

/** The role name without level words, or null when nothing was removed. */
export function baseRoleName(name: string): string | null {
  const base = name.replace(LEVEL_WORDS, ' ').replace(/\s+/g, ' ').trim();
  return base && base.toLowerCase() !== name.trim().toLowerCase() && base.split(' ').length >= 1 && base.length >= 2 ? base : null;
}

/** Title words that say nothing about the kind of work. "eng" is developer/engineer/programmer (see titleKey). */
const WEAK = new Set(['eng', 'and', 'of', 'the', 'in', 'for', 'a', 'an', 'to', 'executive', 'specialist', 'associate', 'analyst', 'manager', 'officer', 'intern', 'junior', 'senior', 'jr', 'sr', 'lead', 'trainee']);
const words = (s: string) => titleKey(s).trim().split(' ').filter((w) => w && !WEAK.has(w));

/** Known neighbours for words that no catalogue role contains, or whose neighbours share few words. */
const NEIGHBOURS: Record<string, string[]> = {
  web: ['Frontend Developer', 'Full Stack Developer', 'React Developer', 'PHP Developer', 'MERN Stack Developer', 'Backend Developer', 'Node.js Developer'],
  website: ['Frontend Developer', 'Full Stack Developer', 'PHP Developer', 'React Developer'],
  wordpress: ['PHP Developer', 'Frontend Developer', 'Full Stack Developer'],
  javascript: ['Frontend Developer', 'Full Stack Developer', 'React Developer', 'Node.js Developer'],
  js: ['Frontend Developer', 'Full Stack Developer', 'React Developer', 'Node.js Developer'],
  frontend: ['React Developer', 'Full Stack Developer', 'Angular Developer', 'Vue.js Developer'],
  backend: ['Node.js Developer', 'Java Developer', 'Python Developer', 'Full Stack Developer'],
  fullstack: ['MERN Stack Developer', 'Frontend Developer', 'Backend Developer', 'React Developer'],
  software: ['Software Engineer', 'Software Developer', 'Full Stack Developer', 'Backend Developer'],
  programmer: ['Software Developer', 'Software Engineer'],
  app: ['Mobile App Developer', 'Android Developer', 'iOS Developer'],
  mobile: ['Mobile App Developer', 'Android Developer', 'iOS Developer'],
  flutter: ['Mobile App Developer', 'Android Developer', 'iOS Developer'],
  ai: ['AI Engineer', 'Machine Learning Engineer', 'Generative AI Engineer', 'Data Scientist'],
  ml: ['Machine Learning Engineer', 'AI Engineer', 'Data Scientist'],
  data: ['Data Analyst', 'Data Scientist', 'Data Engineer', 'Business Intelligence Analyst'],
  analytics: ['Data Analyst', 'Business Intelligence Analyst', 'Data Scientist'],
  cloud: ['DevOps Engineer', 'Site Reliability Engineer'],
  testing: ['QA Engineer', 'Software Engineer'],
  qa: ['QA Engineer', 'Software Engineer'],
  ui: ['UI/UX Designer', 'Frontend Developer'],
  ux: ['UI/UX Designer', 'Product Designer'],
};

const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a.map((s) => s.toLowerCase()));
  const B = new Set(b.map((s) => s.toLowerCase()));
  if (A.size === 0 || B.size === 0) return 0;
  let both = 0;
  for (const x of A) if (B.has(x)) both += 1;
  return both / (A.size + B.size - both);
};

/**
 * Catalogue roles ordered by how close they are to the searched role, closest first.
 * The searched role itself is left out. Roles with nothing in common are left out.
 */
export function rankRelatedRoles(searched: { name: string; aliases: string[] }, catalogue: CatalogueRole[]): RankedRole[] {
  const lower = (s: string) => s.trim().toLowerCase();
  const self = catalogue.find((r) => lower(r.name) === lower(searched.name) || r.aliases.some((a) => lower(a) === lower(searched.name)));
  const mine = new Set([searched.name, ...searched.aliases, ...(self?.aliases ?? [])].flatMap(words));
  const hinted = new Map<string, number>();
  for (const w of mine) (NEIGHBOURS[w] ?? []).forEach((n, i) => hinted.set(lower(n), Math.max(hinted.get(lower(n)) ?? 0, 4 - Math.min(i, 3) * 0.5)));

  // First pass on words and neighbours finds an anchor, whose skills and category then refine the order.
  const first = catalogue
    .filter((r) => r !== self)
    .map((r) => {
      const theirs = new Set([r.name, ...r.aliases].flatMap(words));
      let shared = 0;
      for (const w of mine) if (theirs.has(w)) shared += 1;
      return { r, base: 3 * shared + (hinted.get(lower(r.name)) ?? 0) };
    });
  const anchor = self ?? first.filter((x) => x.base > 0).sort((a, b) => b.base - a.base)[0]?.r ?? null;
  const anchorSkills = anchor?.skills ?? [];

  return first
    .map(({ r, base }) => {
      const skill = 4 * jaccard(anchorSkills, r.skills);
      const sameCategory = anchor && r.category === anchor.category ? 1 : 0;
      // Category alone is not closeness: a role needs shared words, a known neighbour or shared skills.
      const score = base + skill > 0 ? base + skill + sameCategory : 0;
      return { id: r.id, name: r.name, aliases: r.aliases, score: Math.round(score * 100) / 100 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

/** Score from which a role counts as closely related (step 2). Below it a role can still be in the top 5 (step 3). */
export const CLOSE_SCORE = 3;
