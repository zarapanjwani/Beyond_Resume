import { z } from 'zod';

const s = (max = 300) => z.string().trim().min(1).max(max);
const complexity = z.enum(['short', 'medium', 'complex']);

export const aptitudePlanSchema = z.object({
  categories: z.array(z.object({ name: s(60), count: z.number().int().min(1).max(12) })).min(3).max(8),
});
export type AptitudePlan = z.infer<typeof aptitudePlanSchema>;

export const aptitudeQuestionSchema = z.object({
  category: s(60),
  question: s(500),
  options: z.array(s(200)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: s(500),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional().default('intermediate'),
  complexity,
});
export const aptitudeBatchSchema = z.object({ questions: z.array(aptitudeQuestionSchema).min(1).max(20) });
export type AptitudeCandidate = z.infer<typeof aptitudeQuestionSchema>;

export const aptitudeVerifySchema = z.object({
  answers: z.array(z.object({ index: z.number().int().min(0), answerIndex: z.number().int().min(-1).max(3), ambiguous: z.boolean() })).max(40),
});

const dim = z.object({ score: z.number().min(0).max(10), evidence: z.string().trim().max(300) });

export const technicalEvalSchema = z.object({
  answer_text_normalized: z.string().trim().max(2500),
  correctness: dim,
  conceptual: dim,
  practical: dim,
  depth: dim,
  relevance: dim,
  summary: s(400),
  what_went_well: z.array(s(200)).max(4),
  what_was_missing: z.array(s(200)).max(4),
  how_to_improve: z.array(s(200)).max(4),
});

export const hrEvalSchema = z.object({
  answer_text_normalized: z.string().trim().max(2500),
  clarity: dim,
  relevance: dim,
  structure: dim,
  ownership: dim,
  examples: dim,
  decision: dim,
  professionalism: dim,
  summary: s(400),
  what_went_well: z.array(s(200)).max(4),
  what_was_missing: z.array(s(200)).max(4),
  how_to_improve: z.array(s(200)).max(4),
});

const nextSchema = z.object({
  action: z.enum(['follow_up', 'new_topic', 'end']),
  question: z.string().trim().max(300),
  complexity,
  topic: z.string().trim().max(80),
  keyConcepts: z.array(s(60)).max(8),
  expectedPoints: z.array(s(200)).max(6),
  reason: z.string().trim().max(300),
});
export type NextAi = z.infer<typeof nextSchema>;

export const technicalTurnSchema = z.object({ evaluation: technicalEvalSchema, next: nextSchema });
export const hrTurnSchema = z.object({ evaluation: hrEvalSchema, next: nextSchema });

/** First question only (no answer to evaluate yet). */
export const firstQuestionSchema = nextSchema.omit({ action: true });

export const interviewSummarySchema = z.object({
  overview: s(600),
  strengths: z.array(s(200)).max(5),
  weaknesses: z.array(s(200)).max(5),
  improvementAreas: z.array(s(200)).max(5),
  studyTopics: z.array(s(100)).max(8),
  nextSteps: z.array(s(200)).max(5),
});
export type InterviewSummary = z.infer<typeof interviewSummarySchema>;
