import { z } from 'zod';
import { AppError } from '../utils/errors.js';
import { readPdf, MIN_TEXT_CHARS, SCANNED_PDF_MESSAGE } from '../utils/pdfReader.js';
import { dedupeSkills, findTechnologies, normalizeSkill } from '../data/technologies.js';
import { normalizeForMatch } from '../utils/text.js';
import { generateJSON, isAIConfigured } from '../ai/client.js';
import { extractStructurePrompt } from '../ai/prompts/extractStructure.js';
import { logger } from '../config/logger.js';
import { checkResume, NOT_A_RESUME_MESSAGE } from './resumeCheck.js';

export type ResumeProject = { title: string; tech_stack: string[]; description: string };
export type PrivateContact = { name: string | null; email: string | null; phone: string | null; links: string[] };
export type Confidence = 'high' | 'medium' | 'low';

export type ExtractionResult = {
  skills: string[];
  projects: ResumeProject[];
  contact: PrivateContact;
  confidence: Confidence;
  pages: number;
  usedAi: boolean;
};

type SectionName = 'skills' | 'projects' | 'experience' | 'education' | 'summary' | 'other';

const HEADINGS: Array<{ name: SectionName; re: RegExp }> = [
  { name: 'skills', re: /^(?:(?:technical|key|core|professional|it|relevant|programming)\s+)?(?:skills?(?:\s*set)?|technologies|technical\s+expertise|tech\s+stack|core\s+competencies|competencies|areas\s+of\s+expertise|tools(?:\s*(?:&|and)\s*technologies)?|skills?\s*(?:&|and)\s*tools?|technical\s+proficiency)(?:\s+summary)?$/ },
  { name: 'projects', re: /^(?:(?:academic|personal|key|major|mini|technical|side|selected|notable|relevant)\s+)?projects?(?:\s+(?:work|experience|undertaken|details))?$/ },
  { name: 'experience', re: /^(?:(?:work|professional|relevant|industrial|internship)\s+)?(?:experience|employment(?:\s+history)?|history|internships?|work\s+history|training)$/ },
  { name: 'education', re: /^(?:education(?:al)?(?:\s+(?:background|qualifications?|details))?|academic\s+(?:background|qualifications?|profile)|qualifications?)$/ },
  { name: 'summary', re: /^(?:(?:professional|career|personal)\s+)?(?:summary|profile|objective|about\s+me)$|^career\s+objective$/ },
  {
    name: 'other',
    re: /^(?:certifications?|certificates?|licen[cs]es?(?:\s*(?:&|and)\s*certifications?)?|courses?|achievements?|awards?(?:\s*(?:&|and)\s*achievements?)?|honou?rs?|accomplishments|extra.?curricular(?:\s+activities)?|positions?\s+of\s+responsibility|activities|hobbies|interests|languages|declaration|references|publications|volunteer(?:ing)?(?:\s+experience)?|leadership)$/,
  },
];

function headingOf(line: string): SectionName | null {
  const t = line.trim().replace(/[:：]+$/, '').trim();
  if (t.length < 3 || t.length > 45 || /[.@]/.test(t)) return null;
  const norm = t.toLowerCase().replace(/[^a-z& ]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const h of HEADINGS) if (h.re.test(norm)) return h.name;
  return null;
}

export function splitSections(text: string): { header: string[]; sections: Record<SectionName, string[]> } {
  const sections: Record<SectionName, string[]> = { skills: [], projects: [], experience: [], education: [], summary: [], other: [] };
  const header: string[] = [];
  let current: SectionName | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/ /g, ' ').trimEnd();
    const h = headingOf(line);
    if (h) {
      current = h;
      continue;
    }
    if (current) sections[current].push(line);
    else header.push(line);
  }
  return { header, sections };
}

const BULLET = /^\s*(?:[•●▪■◦·○➢➤►▶✓✔*]|[-–—](?=\s)|\d{1,2}[.)](?=\s))\s*/;
const stripBullet = (s: string) => s.replace(BULLET, '').trim();

/* ---------------------------- skills ---------------------------- */

const SKILL_NOISE = /^(?:and|etc\.?|others?|basic|good|knowledge|of|proficient|in)$/i;

export function parseSkills(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    let line = stripBullet(raw);
    if (!line) continue;
    // "Languages: Python, Java" -> keep the list part. Ignore colons far into long sentences.
    const colon = line.indexOf(':');
    if (colon > 0 && colon < 40) line = line.slice(colon + 1);
    // A line may contain several groups: "Databases: MongoDB | Tools: Git, Docker"
    for (const group of line.split('|')) {
      const g = group.includes(':') && group.indexOf(':') < 30 ? group.slice(group.indexOf(':') + 1) : group;
      for (const part of g.split(/[,;•·●▪]|\s{2,}|\s[–—]\s/)) {
        const s = part.replace(/\(.*?\)/g, (m) => (m.length < 30 ? '' : m)).trim();
        if (!s || s.length > 40 || SKILL_NOISE.test(s)) continue;
        if (s.split(/\s+/).length > 4) continue;
        if (/[.!?]$/.test(s) && s.split(' ').length > 2) continue;
        out.push(s);
      }
    }
  }
  return dedupeSkills(out);
}

/* ---------------------------- projects ---------------------------- */

const ACTION_VERBS = new Set(
  `built develop developed developing designed design implemented implement created create used using integrated integrate worked led managed deployed deploy optimized optimised improved added wrote written achieved reduced increased analyzed analysed collaborated engineered architected automated configured contributed conducted coordinated enhanced established executed extracted generated handled identified launched maintained migrated monitored organized organised performed planned presented processed produced provided researched resolved reviewed scraped set shipped simulated solved supported tested trained tracked utilized utilised applied crafted devised leveraged ensured enabled facilitated introduced mentored delivered refactored wired fine-tuned fetched stored displayed allows allowed enables provides featuring includes including`.split(/\s+/),
);
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_RANGE = new RegExp(`(?:\\b${MONTH}\\s*['’]?\\d{2,4}|\\b(?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(?:\\b${MONTH}\\s*['’]?\\d{2,4}|\\b(?:19|20)\\d{2}|present|current|ongoing)`, 'i');
const TECH_LINE = /^\s*(?:[•●▪■◦·\-–—*]\s*)?(?:tech(?:nolog(?:y|ies))?(?:\s+(?:stack|used))?|tools?(?:\s+(?:used|&\s*technologies))?|built\s+with|stack|environment|languages?(?:\s*(?:&|and)\s*tools)?)\s*[:\-–]\s*(.+)$/i;

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function looksLikeTitle(line: string): boolean {
  const t = stripBullet(line);
  if (!t || t.length > 110) return false;
  if (/[.!?]$/.test(t)) return false;
  if (wordCount(t) > 13) return false;
  if (!/^[A-Z0-9"'(\[]/.test(t)) return false;
  const first = t.split(/\s+/)[0]!.toLowerCase().replace(/[^a-z-]/g, '');
  if (ACTION_VERBS.has(first)) return false;
  return true;
}

function splitList(s: string): string[] {
  return s.split(/[,;|•·]|\s\/\s|\band\b/).map((x) => x.replace(/[()]/g, '').trim()).filter((x) => x && x.length <= 40);
}

function parseTitleLine(line: string): { title: string; tech: string[] } {
  let t = stripBullet(line).replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, '').replace(DATE_RANGE, '').trim();
  const tech: string[] = [];
  // "Title | React, Node" or "Title – React, Node"
  const pipe = t.split(/\s*\|\s*/);
  if (pipe.length > 1) {
    t = pipe[0]!;
    for (const p of pipe.slice(1)) tech.push(...splitList(p));
  }
  // "Title (React, Node.js)"
  t = t.replace(/\(([^)]{2,80})\)/g, (_m, inner: string) => {
    if (findTechnologies(inner).length > 0) {
      tech.push(...splitList(inner));
      return '';
    }
    return `(${inner})`;
  });
  t = t.replace(/[\s,:;|\-–—]+$/, '').replace(/\s{2,}/g, ' ').trim();
  return { title: t.slice(0, 120), tech };
}

export function parseProjects(lines: string[]): ResumeProject[] {
  type Draft = { title: string; tech: string[]; desc: string[] };
  const drafts: Draft[] = [];
  let cur: Draft | null = null;
  const start = (line: string): Draft => {
    const { title, tech } = parseTitleLine(line);
    const d: Draft = { title, tech, desc: [] };
    drafts.push(d);
    return d;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const techMatch = TECH_LINE.exec(line);
    if (techMatch) {
      cur ??= start('Project');
      cur.tech.push(...splitList(techMatch[1]!));
      continue;
    }
    const isBullet = BULLET.test(line);
    if (DATE_RANGE.test(line) && wordCount(line) <= 6 && !isBullet) continue; // a bare date line

    if (isBullet) {
      cur ??= start('Project');
      cur.desc.push(stripBullet(line));
      continue;
    }

    if (!cur) {
      cur = start(line);
      continue;
    }
    const hasBody = cur.desc.length > 0 || cur.tech.length > 0;
    if (hasBody && looksLikeTitle(line)) {
      cur = start(line);
    } else {
      cur.desc.push(line);
    }
  }

  const projects: ResumeProject[] = [];
  for (const d of drafts) {
    const description = d.desc.join(' ').replace(/\s+/g, ' ').trim().slice(0, 1500);
    const tech = dedupeSkills([...d.tech, ...findTechnologies(`${d.title} ${description}`)]);
    const title = d.title && d.title !== 'Project' ? d.title : description.split(/[.!?]/)[0]!.slice(0, 80).trim();
    if (!title || (!description && tech.length === 0)) continue;
    projects.push({ title, tech_stack: tech.slice(0, 30), description });
  }
  return projects.slice(0, 20);
}

/* ---------------------------- contact (private) ---------------------------- */

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}/g;
const LINK_RE = /(?:https?:\/\/|www\.)[^\s|,;]+|(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|medium\.com)\/[^\s|,;]+/gi;

export function extractContact(header: string[], fullText: string): PrivateContact {
  const email = EMAIL_RE.exec(fullText)?.[0] ?? null;
  let phone: string | null = null;
  for (const m of fullText.slice(0, 1500).matchAll(PHONE_RE)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 13) {
      phone = m[0].trim();
      break;
    }
  }
  const links = [...new Set([...fullText.matchAll(LINK_RE)].map((m) => m[0].replace(/[.)]+$/, '')))].slice(0, 6);
  let name: string | null = null;
  for (const l of header.slice(0, 6)) {
    const t = l.trim();
    if (!t || /[@\d|/]/.test(t) || t.length > 50) continue;
    const w = wordCount(t);
    if (w >= 2 && w <= 4 && /^[\p{L} .'-]+$/u.test(t)) {
      name = t;
      break;
    }
  }
  return { name, email, phone, links };
}

/* ---------------------------- optional AI assist ---------------------------- */

const aiOutput = z.object({
  skills: z.array(z.string().max(60)).max(80),
  projects: z
    .array(z.object({ title: z.string().max(140), tech_stack: z.array(z.string().max(50)).max(30), description: z.string().max(1500) }))
    .max(20),
});

// A full stop at the end of a word ("...and Docker. Comfortable...") is punctuation, not part of the name. "Node.js" keeps its dot.
const flat = (s: string) => normalizeForMatch(s).replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
const inSource = (source: string, item: string) => {
  const n = flat(item);
  return n.length > 0 && ` ${flat(source)} `.includes(` ${n} `);
};

/** Keep only AI items that really exist in the source text (PRD 11.2 step 5: no invented items). */
export function filterToSource(out: z.infer<typeof aiOutput>, source: string) {
  const skills = out.skills.filter((s) => inSource(source, s));
  const srcWords = new Set(normalizeForMatch(source).split(' '));
  const grounded = (s: string) => {
    const words = normalizeForMatch(s).split(' ').filter(Boolean);
    return words.length === 0 ? 0 : words.filter((w) => srcWords.has(w)).length / words.length;
  };
  const projects = out.projects
    // The title has to come from the resume. AI often tidies spacing, case or a
    // stray bullet, so a title whose words are all in the resume counts too —
    // demanding a character-exact match used to drop real projects.
    .filter((p) => inSource(source, p.title) || grounded(p.title) >= 0.8)
    .map((p) => {
      // Keep the sentences that are grounded instead of blanking the whole
      // description: one tidied-up clause used to wipe out a correct paragraph,
      // which is why descriptions came back empty or half.
      const sentences = p.description.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
      const kept = sentences.filter((s) => grounded(s) >= 0.6);
      const description = (kept.length > 0 ? kept.join(' ') : grounded(p.description) >= 0.6 ? p.description : '').trim();
      return {
        title: p.title,
        tech_stack: p.tech_stack.filter((t) => inSource(source, t)),
        description,
      };
    });
  return { skills, projects };
}

/** Two titles mean the same project when one contains the other, or they share most words. */
export function sameProject(a: string, b: string): boolean {
  const na = normalizeForMatch(a);
  const nb = normalizeForMatch(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const wa = new Set(na.split(' ').filter((w) => w.length > 2));
  const wb = na === nb ? wa : new Set(nb.split(' ').filter((w) => w.length > 2));
  if (wa.size === 0 || wb.size === 0) return false;
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

/**
 * Combine our own reading with the AI reading, keeping the best of each:
 * the longer list decides how many projects there are, and for every project we
 * keep the fuller title, the fuller description and the union of the tech stack.
 * This is what stops a project from losing its title or half its description.
 */
export function mergeProjects(mine: ResumeProject[], ai: ResumeProject[]): ResumeProject[] {
  if (ai.length === 0) return mine;
  if (mine.length === 0) return ai;
  const base = ai.length >= mine.length ? ai : mine;
  const other = base === ai ? mine : ai;
  const used = new Set<number>();
  const merged = base.map((p) => {
    const i = other.findIndex((o, idx) => !used.has(idx) && sameProject(o.title, p.title));
    if (i < 0) return p;
    used.add(i);
    const m = other[i]!;
    const title = p.title.length >= m.title.length ? p.title : m.title;
    return {
      title,
      tech_stack: dedupeSkills([...p.tech_stack, ...m.tech_stack]).slice(0, 30),
      description: p.description.length >= m.description.length ? p.description : m.description,
    };
  });
  // Anything only our own reading found is kept too, so nothing is lost.
  other.forEach((o, idx) => {
    if (!used.has(idx) && !merged.some((p) => sameProject(p.title, o.title))) merged.push(o);
  });
  return merged.slice(0, 20);
}

/**
 * The resume text we may send to AI: everything except the name and contact lines at the top.
 * Emails, phone numbers and links are removed again by the central redaction before sending.
 */
export function textForAi(text: string, contact: PrivateContact): string {
  const hasContactData = (l: string) => EMAIL_RE.test(l) || new RegExp(LINK_RE.source, 'i').test(l) || (l.match(/\d/g) ?? []).length >= 10;
  const lines = text.split(/\r?\n/);
  let seen = 0;
  const kept = lines.filter((raw) => {
    const l = raw.trim();
    if (!l) return true;
    seen += 1;
    if (seen > 8 || headingOf(l)) return true; // only the top of the page is checked
    if (hasContactData(l)) return false;
    if (contact.name && l.toLowerCase() === contact.name.toLowerCase()) return false;
    if (seen === 1 && wordCount(l) <= 4 && /^[\p{L} .'-]+$/u.test(l)) return false; // the name line
    return true;
  });
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function aiAssist(resumeText: string, name: string | null, email: string | null) {
  const { data } = await generateJSON({
    task: 'extractStructure',
    system: extractStructurePrompt.system,
    outputShape: extractStructurePrompt.outputShape,
    data: { resume: resumeText.slice(0, 14000) },
    schema: aiOutput,
    redaction: { name, email },
    maxOutputTokens: 6000,
  });
  return filterToSource(data, resumeText);
}

/* ---------------------------- main pipeline ---------------------------- */

/**
 * True when the projects we parsed look like several projects merged into fewer ones.
 * Typical causes: bulleted project titles, titles without dates, or one long block of text.
 */
export function projectsLookMerged(projects: ResumeProject[], lines: string[]): boolean {
  const body = lines.map((l) => l.trim()).filter(Boolean);
  if (body.length < 4) return false;
  if (projects.length === 0) return true;
  const techLines = body.filter((l) => TECH_LINE.test(l)).length;
  const dateLines = body.filter((l) => DATE_RANGE.test(l) && !BULLET.test(l)).length;
  const urlLines = body.filter((l) => /https?:\/\/|github\.com|www\./i.test(l)).length;
  // Bulleted "Title – description" lines (the first word is not an action verb) are probably project titles.
  const titled = body.filter((l) => {
    const m = /^\s*(?:[•●▪■◦·○➢➤►▶✓✔*]|[-–—]\s|\d{1,2}[.)]\s)\s*([A-Z][^–—:|]{2,50}?)\s*(?:[–—:|]|\s-\s)\s*\S/.exec(l);
    return Boolean(m) && !ACTION_VERBS.has(m![1]!.split(/\s+/)[0]!.toLowerCase().replace(/[^a-z-]/g, ''));
  }).length;
  const markers = Math.max(techLines, dateLines, urlLines, titled >= 2 ? titled : 0);
  if (markers > projects.length) return true;
  if (projects.length <= 2 && body.length >= 8) return true;
  return projects.some((p) => p.description.length > 600);
}

/** A readable fallback title: the first clause of the description, or the tech stack. */
export function titleFromDescription(p: ResumeProject): string {
  const first = p.description.split(/[.;!?]|\s[-–—]\s/)[0]?.trim() ?? '';
  const short = first.split(/\s+/).slice(0, 8).join(' ').replace(/[\s,:;|-]+$/, '');
  if (short.length >= 3) return short;
  return p.tech_stack.length > 0 ? `${p.tech_stack.slice(0, 2).join(' and ')} project` : 'Untitled project';
}

export function scoreConfidence(skills: string[], projects: ResumeProject[]): Confidence {
  if (skills.length >= 3 && projects.length >= 1 && projects.every((p) => p.description.length > 20)) return 'high';
  if (skills.length >= 1 || projects.length >= 1) return 'medium';
  return 'low';
}

export async function extractResume(buffer: Buffer): Promise<ExtractionResult> {
  const { text, pages } = await readPdf(buffer);
  if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) throw new AppError('FILE_INVALID', SCANNED_PDF_MESSAGE);

  // Only resumes are accepted. Any other PDF is rejected before it can poison
  // the skills, roadmap and interview features that read from it.
  const check = checkResume(text);
  if (!check.isResume) {
    logger.info({ score: check.score, reasons: check.reasons }, 'Upload rejected: not a resume');
    throw new AppError('FILE_INVALID', NOT_A_RESUME_MESSAGE);
  }

  const { header, sections } = splitSections(text);
  let skills = parseSkills(sections.skills);
  let projects = parseProjects(sections.projects);
  const contact = extractContact(header, text);
  let confidence = scoreConfidence(skills, projects);
  let usedAi = false;

  // When our own reading is not clearly complete, AI reads the whole resume (not only the sections we recognised)
  // and finds skills and projects itself. Every item must still appear in the resume text.
  const merged = projectsLookMerged(projects, sections.projects);
  const incomplete = confidence !== 'high' || skills.length === 0 || projects.length === 0 || merged;
  if (incomplete && isAIConfigured()) {
    try {
      const ai = await aiAssist(textForAi(text, contact), contact.name, contact.email);
      usedAi = true;
      skills = dedupeSkills([...skills, ...ai.skills]);
      projects = mergeProjects(projects, ai.projects.map((p) => ({ ...p, tech_stack: dedupeSkills(p.tech_stack) })));
      confidence = scoreConfidence(skills, projects);
    } catch (err) {
      // AI is an assist only. The user can still edit manually on the review screen.
      logger.warn({ code: (err as { code?: string }).code }, 'Extraction AI assist unavailable');
    }
  }
  // Last pass: a project without a usable title is given one from its own text,
  // so the review screen never shows a blank or placeholder title.
  projects = projects
    .map((p) => {
      const title = p.title && p.title.toLowerCase() !== 'project' ? p.title : titleFromDescription(p);
      return { ...p, title: title.slice(0, 120), description: p.description.trim() };
    })
    .filter((p) => p.title && (p.description || p.tech_stack.length > 0));

  return { skills, projects, contact, confidence, pages, usedAi };
}

export { normalizeSkill };
