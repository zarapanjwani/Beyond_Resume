import { findTechnologies, skillKey } from '../data/technologies.js';
import { normalizeForMatch } from '../utils/text.js';

/**
 * No-fabrication check (PRD 12.2 step 5). The AI may only rewrite what the user gave it.
 * Every technology, number/percentage/date and organisation placeholder in the output
 * must already exist in the input. Pure functions, unit tested.
 */

export type FactSource = {
  /** Everything the user wrote that was sent to AI, joined into one string. */
  text: string;
  /** Organisation placeholders that were sent, for example "[ORG1]". */
  placeholders: string[];
};

const NUMBER = /\d[\d,]*(?:\.\d+)?\s?(?:%|k\b|m\b|x\b|\+)?/gi;
const MONTH = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/gi;
const PLACEHOLDER = /\[ORG\d+\]/g;
const CAP_WORD = /(?<![.!?]\s)(?<!^)\b[A-Z][a-z]{2,}\b/g;

const numKey = (s: string) => s.toLowerCase().replace(/[,\s]/g, '').replace(/\+$/, '');

export function buildFactSource(parts: string[], placeholders: string[]): FactSource {
  return { text: parts.join('\n'), placeholders };
}

/** Returns a list of human-readable violations. Empty list means the text is clean. */
export function findFabrications(rawOutput: string, src: FactSource, opts: { checkProperNouns?: boolean } = {}): string[] {
  const out: string[] = [];
  // Placeholders such as [ORG1] contain digits, so they are removed before looking at numbers and words.
  const output = rawOutput.replace(PLACEHOLDER, ' ');
  const inputText = src.text.replace(PLACEHOLDER, ' ');
  const inputNorm = ` ${normalizeForMatch(inputText)} `;
  const inputTech = new Set(findTechnologies(inputText).map(skillKey));
  const inputNums = new Set([...inputText.matchAll(NUMBER)].map((m) => numKey(m[0])));
  const inputNumsBare = new Set([...inputNums].map((n) => n.replace(/[%kmx]$/i, '')));

  for (const tech of findTechnologies(output)) {
    if (!inputTech.has(skillKey(tech))) out.push(`technology "${tech}" is not in the input`);
  }
  for (const m of output.matchAll(NUMBER)) {
    const k = numKey(m[0]);
    if (!inputNums.has(k) && !inputNumsBare.has(k.replace(/[%kmx]$/i, ''))) out.push(`number "${m[0].trim()}" is not in the input`);
  }
  const inputMonths = new Set([...inputText.matchAll(MONTH)].map((m) => m[0].toLowerCase().slice(0, 3)));
  for (const m of output.matchAll(MONTH)) {
    const mm = m[0].toLowerCase().slice(0, 3);
    // "may" is also an ordinary word, so only capitalised use counts as a date.
    if (mm === 'may' && m[0] !== 'May') continue;
    if (!inputMonths.has(mm)) out.push(`date "${m[0]}" is not in the input`);
  }
  for (const ph of rawOutput.match(PLACEHOLDER) ?? []) {
    if (!src.placeholders.includes(ph)) out.push(`organisation "${ph}" is not in the input`);
  }
  if (opts.checkProperNouns) {
    for (const m of output.matchAll(CAP_WORD)) {
      const w = m[0].toLowerCase();
      if (!inputNorm.includes(` ${w}`) && findTechnologies(m[0]).length === 0 && !COMMON_CAPS.has(w)) out.push(`name "${m[0]}" is not in the input`);
    }
  }
  return [...new Set(out)];
}

/** Capitalised words that are fine in the middle of a sentence. */
const COMMON_CAPS = new Set(['the', 'and', 'for', 'with', 'using', 'built', 'developed', 'team', 'agile', 'scrum']);
