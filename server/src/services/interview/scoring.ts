import { clamp, containsPhrase, normalizeForMatch, round1, round2, similarity, stem, tokens } from '../../utils/text.js';

/** Pure scoring, timer and flow rules for the interview (PRD 16.5 to 16.10). No database, no AI. */

export type RubricDim = { key: string; label: string; max: number };

export const TECH_RUBRIC: RubricDim[] = [
  { key: 'correctness', label: 'Correctness', max: 3.5 },
  { key: 'conceptual', label: 'Conceptual understanding', max: 2.5 },
  { key: 'practical', label: 'Practical application', max: 1.5 },
  { key: 'depth', label: 'Depth', max: 1.5 },
  { key: 'relevance', label: 'Relevance', max: 1.0 },
];
export const HR_RUBRIC: RubricDim[] = [
  { key: 'clarity', label: 'Clarity', max: 2.0 },
  { key: 'relevance', label: 'Relevance', max: 1.5 },
  { key: 'structure', label: 'Structure (STAR)', max: 2.0 },
  { key: 'ownership', label: 'Ownership', max: 1.5 },
  { key: 'examples', label: 'Specific examples', max: 1.5 },
  { key: 'decision', label: 'Decision-making and problem solving', max: 1.0 },
  { key: 'professionalism', label: 'Professionalism', max: 0.5 },
];

export const QUESTION_MARKS = 10;
export const BASIC_SCORE_CAP = 0.6;
export const MAX_ANSWER_CHARS = 2000;
export const GRACE_MS = 5000;

export const DURATION_BY_COMPLEXITY = { short: 30, medium: 40, complex: 60 } as const;
export type Complexity = keyof typeof DURATION_BY_COMPLEXITY;
export const durationFor = (c: Complexity): number => DURATION_BY_COMPLEXITY[c] ?? 40;

export const LIMITS = {
  technical: { min: 5, max: 8 },
  hr: { min: 3, max: 5 },
} as const;
export const MAX_FOLLOWUPS_PER_TOPIC = 3;
export const APTITUDE_TOTAL = 30;

/* ------------------------------ timers ------------------------------ */

/** Server accepts an answer up to 5 seconds after the deadline. */
export function isWithinGrace(deadline: Date, now: Date = new Date()): boolean {
  return now.getTime() <= deadline.getTime() + GRACE_MS;
}
export const isExpired = (deadline: Date, now: Date = new Date()): boolean => now.getTime() > deadline.getTime() + GRACE_MS;
export const secondsLeft = (deadline: Date, now: Date = new Date()): number => Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / 1000));

/** Sessions with no activity for 24 hours are abandoned (done lazily). */
export const ABANDON_AFTER_MS = 24 * 60 * 60 * 1000;
export const isAbandoned = (lastActivity: Date, now: Date = new Date()): boolean => now.getTime() - lastActivity.getTime() > ABANDON_AFTER_MS;

/* ---------------------------- evidence check ---------------------------- */

/** The evidence quote must exist in the candidate's answer (normalised). Quotes of fewer than 2 words are not accepted. */
export function verifyEvidence(quote: string, ...answers: Array<string | null | undefined>): boolean {
  const q = normalizeForMatch(quote ?? '');
  if (q.split(' ').filter(Boolean).length < 2) return false;
  const words = q.split(' ');
  const trimmed = words.length > 25 ? words.slice(0, 25).join(' ') : q; // quotes are meant to be <= 20 words; be tolerant
  return answers.some((a) => !!a && normalizeForMatch(a).includes(trimmed));
}

export type DimResult = { key: string; label: string; score: number; max: number; evidence: string; status: 'scored' | 'insufficient_evidence' };
export type QuestionScore = { score: number | null; maxScore: number; mode: 'ai' | 'insufficient'; dimensions: DimResult[] };

/**
 * Turn the AI rubric into a score out of 10.
 * - Each dimension is clamped to its max.
 * - A dimension that earns marks needs an evidence quote found in the answer, otherwise it is excluded
 *   from numerator AND denominator. A 0 mark needs no quote (nothing is claimed).
 * - Question is scaled to 10. If nothing is scorable the question is "insufficient evidence" (score null).
 */
export function scoreRubric(rubric: RubricDim[], raw: Record<string, { score: number; evidence: string }>, answerOriginal: string, answerNormalized?: string | null): QuestionScore {
  const dimensions: DimResult[] = rubric.map((d) => {
    const r = raw[d.key];
    const score = clamp(Number.isFinite(r?.score) ? r!.score : 0, 0, d.max);
    const evidence = (r?.evidence ?? '').trim();
    const ok = score === 0 || verifyEvidence(evidence, answerOriginal, answerNormalized);
    return { key: d.key, label: d.label, score: ok ? round2(score) : 0, max: d.max, evidence: ok ? evidence : '', status: ok ? 'scored' : 'insufficient_evidence' };
  });
  const scored = dimensions.filter((d) => d.status === 'scored');
  const denom = scored.reduce((a, d) => a + d.max, 0);
  // If marks were claimed without verifiable quotes and nothing verified remains, we cannot score honestly.
  const hasEvidence = scored.some((d) => d.score > 0);
  const anyUnverified = dimensions.some((d) => d.status === 'insufficient_evidence');
  if (denom === 0 || (!hasEvidence && anyUnverified)) return { score: null, maxScore: QUESTION_MARKS, mode: 'insufficient', dimensions };
  const num = scored.reduce((a, d) => a + d.score, 0);
  return { score: round2((num / denom) * QUESTION_MARKS), maxScore: QUESTION_MARKS, mode: 'ai', dimensions };
}

export const EMPTY_ANSWER_TEXT = 'No answer';
export const isEmptyAnswer = (t: string | null | undefined): boolean => !t || t.trim().length === 0;

/* ----------------------------- basic scoring ----------------------------- */

const SYNONYMS: Record<string, string[]> = {
  database: ['db', 'datastore'],
  api: ['endpoint', 'rest'],
  function: ['method', 'procedure'],
  optimize: ['optimise', 'improve performance'],
  authentication: ['auth', 'login'],
  responsibility: ['ownership', 'accountable'],
};

/** Share of key concepts covered, capped at 60% of the marks (PRD 16.9.1 step 4). */
export function basicScore(answer: string, keyConcepts: string[]): { score: number; covered: string[]; missed: string[] } {
  if (isEmptyAnswer(answer) || keyConcepts.length === 0) return { score: 0, covered: [], missed: [...keyConcepts] };
  const answerStems = new Set(tokens(answer).map(stem));
  const covered: string[] = [];
  const missed: string[] = [];
  for (const concept of keyConcepts) {
    const variants = [concept, ...(SYNONYMS[normalizeForMatch(concept)] ?? [])];
    const hit = variants.some((v) => {
      if (containsPhrase(answer, v)) return true;
      const ts = tokens(v).map(stem);
      return ts.length > 0 && ts.every((t) => answerStems.has(t));
    });
    (hit ? covered : missed).push(concept);
  }
  const share = covered.length / keyConcepts.length;
  return { score: round2(share * BASIC_SCORE_CAP * QUESTION_MARKS), covered, missed };
}

/* ---------------------------- round and overall ---------------------------- */

/** Round score = sum / (10 x scored questions) x 100. Insufficient-evidence questions (null) are excluded. */
export function roundScore(questionScores: Array<number | null>): number | null {
  const scored = questionScores.filter((s): s is number => s !== null);
  if (scored.length === 0) return null;
  return round1((scored.reduce((a, b) => a + b, 0) / (QUESTION_MARKS * scored.length)) * 100);
}

export const aptitudeScore = (correct: number, total = APTITUDE_TOTAL): number => round1((correct / total) * 100);

/** Overall = average of COMPLETED rounds only. Incomplete, failed and not-attempted rounds are never counted as zero. */
export function overallScore(rounds: Array<{ status: string; score: number | null }>): number | null {
  const done = rounds.filter((r) => r.status === 'completed' && r.score !== null).map((r) => r.score as number);
  if (done.length === 0) return null;
  return round1(done.reduce((a, b) => a + b, 0) / done.length);
}

/* ------------------------------ round flow ------------------------------ */

export type FlowState = { asked: number; followUpsOnTopic: number; topics: string[] };

/** Server-enforced limits on what the AI asked for (PRD 16.8 step 3). */
export function enforceAction(requested: 'follow_up' | 'new_topic' | 'end', round: 'technical' | 'hr', st: FlowState): 'follow_up' | 'new_topic' | 'end' {
  const { min, max } = LIMITS[round];
  if (st.asked >= max) return 'end';
  if (requested === 'end') return st.asked < min ? (st.followUpsOnTopic >= MAX_FOLLOWUPS_PER_TOPIC ? 'new_topic' : 'follow_up') : 'end';
  if (requested === 'follow_up' && st.followUpsOnTopic >= MAX_FOLLOWUPS_PER_TOPIC) return 'new_topic';
  // Technical: make sure at least 2 different topics are covered once 3 questions are done.
  if (round === 'technical' && requested === 'follow_up' && st.asked >= 3 && new Set(st.topics).size < 2) return 'new_topic';
  return requested;
}

/** Validation of an AI-proposed next question (PRD 16.8 step 8). Returns an error message or null. */
export function validateNextQuestion(q: { question: string; topic: string }, previous: string[], allowedTopics: string[] | null): string | null {
  const text = q.question.trim();
  if (!text) return 'The question is empty.';
  if (text.length > 300) return 'The question is longer than 300 characters.';
  if (previous.some((p) => similarity(p, text) >= 0.8)) return 'The question repeats an earlier question.';
  if (allowedTopics && allowedTopics.length > 0) {
    const topicStems = new Set([...tokens(q.topic)].map(stem));
    const ok =
      topicStems.size > 0 &&
      allowedTopics.some((a) => {
        const n = normalizeForMatch(a);
        if (!n) return false;
        if (containsPhrase(q.topic, a) || containsPhrase(a, q.topic)) return true;
        // Shared meaningful word, for example "database design" and "Database Systems".
        return tokens(a).map(stem).some((w) => topicStems.has(w));
      });
    if (!ok) return 'The topic does not match the role or the candidate skills.';
  }
  return null;
}

/** Aptitude plan: counts must add up to 30 and names must be unique. */
export function validatePlan(categories: Array<{ name: string; count: number }>): string | null {
  const sum = categories.reduce((a, c) => a + c.count, 0);
  if (sum !== APTITUDE_TOTAL) return `Category counts add up to ${sum}, they must add up to exactly ${APTITUDE_TOTAL}.`;
  const names = categories.map((c) => normalizeForMatch(c.name));
  if (new Set(names).size !== names.length) return 'Category names must be unique.';
  return null;
}

/* ------------------------- aptitude question picking ------------------------- */

export type Mcq = { category: string; question: string; options: string[]; correctIndex: number; explanation: string; complexity: Complexity };

/** Structural checks on one MCQ: 4 distinct options, valid key. */
export function isValidMcq(q: Mcq): boolean {
  if (q.options.length !== 4) return false;
  const opts = q.options.map((o) => normalizeForMatch(o));
  if (new Set(opts).size !== 4) return false;
  if (opts.some((o) => /^(all|none) of the above$/.test(o))) return false;
  return q.correctIndex >= 0 && q.correctIndex <= 3;
}

/** Keep only questions where the independent solver agrees and nothing is ambiguous. */
export function applyVerification<T extends Mcq>(candidates: T[], verdicts: Array<{ index: number; answerIndex: number; ambiguous: boolean }>): T[] {
  const byIndex = new Map(verdicts.map((v) => [v.index, v]));
  return candidates.filter((c, i) => {
    const v = byIndex.get(i);
    return !!v && !v.ambiguous && v.answerIndex === c.correctIndex && isValidMcq(c);
  });
}

export function dedupeQuestions<T extends { question: string }>(list: T[], threshold = 0.8): T[] {
  const out: T[] = [];
  for (const q of list) if (!out.some((o) => similarity(o.question, q.question) >= threshold)) out.push(q);
  return out;
}

/** Choose exactly `plan` counts per category (case-insensitive). Returns null when a category is short. */
export function selectByPlan<T extends { category: string }>(pool: T[], plan: Array<{ name: string; count: number }>): { picked: T[]; shortBy: number } {
  const picked: T[] = [];
  const used = new Set<T>();
  for (const c of plan) {
    const key = normalizeForMatch(c.name);
    const matches = pool.filter((q) => normalizeForMatch(q.category) === key && !used.has(q)).slice(0, c.count);
    matches.forEach((m) => used.add(m));
    picked.push(...matches);
  }
  // Top-up from any other remaining questions so a slightly mislabelled category does not fail the round.
  const target = plan.reduce((a, c) => a + c.count, 0);
  if (picked.length < target) {
    for (const q of pool) {
      if (picked.length >= target) break;
      if (!used.has(q)) { picked.push(q); used.add(q); }
    }
  }
  return { picked, shortBy: Math.max(0, target - picked.length) };
}

/** Shuffle question order and option order, remap the key (PRD 16.7 step 4). */
export function shuffleMcq<T extends Mcq>(q: T, rand: () => number = Math.random): T {
  const idx = [0, 1, 2, 3];
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  return { ...q, options: idx.map((i) => q.options[i]!), correctIndex: idx.indexOf(q.correctIndex) };
}

export const scoreMcq = (selected: number | null | undefined, correct: number): 0 | 1 => (selected === correct ? 1 : 0);
