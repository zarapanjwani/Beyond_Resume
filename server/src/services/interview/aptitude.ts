import { generateJSON } from '../../ai/client.js';
import { aptitudeBatchSchema, aptitudePlanSchema, aptitudeVerifySchema, type AptitudeCandidate } from '../../ai/schemas/interview.js';
import { aptitudeGeneratePrompt, aptitudePlanPrompt, aptitudeVerifyPrompt } from '../../ai/prompts/interview.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../config/logger.js';
import type { RedactionContext } from '../redactionService.js';
import { shuffle } from '../../utils/text.js';
import {
  APTITUDE_TOTAL, applyVerification, dedupeQuestions, durationFor, isValidMcq, selectByPlan, shuffleMcq, validatePlan, type Complexity,
} from './scoring.js';

export const APTITUDE_UNAVAILABLE = 'Aptitude round is unavailable right now. Please try again later.';

export type InterviewCtx = {
  role: string;
  roleCategory: 'technical' | 'non_technical';
  difficulty: string;
  level: string;
  resume: { skills: string[]; projects: Array<{ title: string; techStack: string[]; description: string }> };
  redaction: RedactionContext;
};

export type PreparedMcq = {
  category: string; question: string; options: string[]; correctIndex: number; explanation: string; complexity: Complexity; durationSec: number;
};

const isAiError = (e: unknown) => e instanceof AppError && (e.code === 'AI_UNAVAILABLE' || e.code === 'AI_INVALID_OUTPUT');

/** Fallback category plan when the AI plan call fails but generation is still possible. Always sums to 30. */
export function defaultPlan(category: 'technical' | 'non_technical', role: string): Array<{ name: string; count: number }> {
  return category === 'technical'
    ? [{ name: `${role} fundamentals`, count: 6 }, { name: 'Logical reasoning', count: 6 }, { name: 'Mathematical aptitude', count: 6 }, { name: 'Analytical problem solving', count: 6 }, { name: 'Programming fundamentals', count: 6 }]
    : [{ name: 'Verbal ability', count: 5 }, { name: 'Logical reasoning', count: 5 }, { name: 'Quantitative aptitude', count: 5 }, { name: 'Situational judgement', count: 5 }, { name: 'Data interpretation', count: 5 }, { name: 'Role basics', count: 5 }];
}

async function getPlan(ctx: InterviewCtx): Promise<Array<{ name: string; count: number }>> {
  try {
    const { data } = await generateJSON({
      task: 'aptitudePlan',
      system: aptitudePlanPrompt.system,
      outputShape: aptitudePlanPrompt.outputShape,
      data: { role: ctx.role, roleType: ctx.roleCategory, difficulty: ctx.difficulty, candidateSkills: ctx.resume.skills.slice(0, 25) },
      schema: aptitudePlanSchema,
      semanticCheck: (v) => validatePlan(v.categories),
      redaction: ctx.redaction,
      cacheTtlMs: 10 * 60_000,
      maxOutputTokens: 500,
    });
    return data.categories;
  } catch (err) {
    if (!isAiError(err)) throw err;
    logger.warn('Aptitude plan failed, using default categories');
    return defaultPlan(ctx.roleCategory, ctx.role);
  }
}

async function generateBatch(ctx: InterviewCtx, wanted: Array<{ category: string; count: number }>): Promise<AptitudeCandidate[]> {
  const total = wanted.reduce((a, w) => a + w.count, 0);
  if (total === 0) return [];
  try {
    const { data } = await generateJSON({
      task: 'aptitudeGenerate',
      system: aptitudeGeneratePrompt.system,
      outputShape: aptitudeGeneratePrompt.outputShape,
      data: { role: ctx.role, difficulty: ctx.difficulty, candidateLevel: ctx.level, candidateSkills: ctx.resume.skills.slice(0, 20), write: wanted },
      schema: aptitudeBatchSchema,
      semanticCheck: (v) => (v.questions.some((q) => !isValidMcq({ ...q, complexity: q.complexity })) ? 'Every question needs 4 different options, no "all/none of the above", and a valid correctIndex.' : null),
      redaction: ctx.redaction,
      temperature: 0.6,
      maxOutputTokens: 6000,
    });
    return data.questions;
  } catch (err) {
    if (!isAiError(err)) throw err;
    return [];
  }
}

/** Second, independent solve of the questions WITHOUT the answers (PRD 16.7 step 2). */
async function verify(ctx: InterviewCtx, list: AptitudeCandidate[]): Promise<AptitudeCandidate[]> {
  const kept: AptitudeCandidate[] = [];
  for (let i = 0; i < list.length; i += 18) {
    const chunk = list.slice(i, i + 18);
    try {
      const { data } = await generateJSON({
        task: 'aptitudeVerify',
        system: aptitudeVerifyPrompt.system,
        outputShape: aptitudeVerifyPrompt.outputShape,
        data: { questions: chunk.map((q, index) => ({ index, question: q.question, options: q.options })) },
        schema: aptitudeVerifySchema,
        redaction: ctx.redaction,
        temperature: 0,
        maxOutputTokens: 1500,
      });
      kept.push(...applyVerification(chunk, data.answers));
    } catch (err) {
      if (!isAiError(err)) throw err;
      // An unverified question is never used.
    }
  }
  return kept;
}

/**
 * Exactly 30 verified questions, shuffled, with the key stored after shuffling.
 * At most 2 attempts (initial + one top-up). Throws AI_UNAVAILABLE with the PRD message otherwise: no credits are taken.
 */
export async function prepareAptitude(ctx: InterviewCtx): Promise<PreparedMcq[]> {
  const plan = await getPlan(ctx);
  const planNames = plan.map((p) => ({ name: p.name, count: p.count }));

  let pool: AptitudeCandidate[] = [];
  // Attempt 1: about 36 candidates in 3 smaller requests.
  const parts = [0, 1, 2].map(() =>
    plan.map((p) => ({ category: p.name, count: Math.ceil((p.count * 1.2) / 3) })),
  );
  const batches = await Promise.all(parts.map((w) => generateBatch(ctx, w)));
  pool = dedupeQuestions(batches.flat());
  let verified = await verify(ctx, pool);
  let sel = selectByPlan(verified, planNames);

  // Attempt 2: one top-up request for what is missing.
  if (sel.picked.length < APTITUDE_TOTAL) {
    const have = new Map<string, number>();
    for (const q of sel.picked) have.set(q.category.toLowerCase(), (have.get(q.category.toLowerCase()) ?? 0) + 1);
    const need = plan
      .map((p) => ({ category: p.name, count: Math.max(0, p.count - (have.get(p.name.toLowerCase()) ?? 0)) }))
      .filter((n) => n.count > 0)
      .map((n) => ({ ...n, count: n.count + 2 }));
    const extra = dedupeQuestions([...verified, ...(await generateBatch(ctx, need))]);
    const newOnes = extra.filter((q) => !verified.includes(q));
    const newVerified = await verify(ctx, newOnes);
    verified = dedupeQuestions([...verified, ...newVerified]);
    sel = selectByPlan(verified, planNames);
  }

  if (sel.picked.length < APTITUDE_TOTAL) {
    logger.warn({ got: sel.picked.length }, 'Aptitude preparation failed to reach 30 questions');
    throw new AppError('AI_UNAVAILABLE', APTITUDE_UNAVAILABLE);
  }
  const final = shuffle(sel.picked.slice(0, APTITUDE_TOTAL)).map((q) => {
    const m = shuffleMcq({ category: q.category, question: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, complexity: q.complexity as Complexity });
    return { ...m, durationSec: durationFor(m.complexity) };
  });
  return final;
}
