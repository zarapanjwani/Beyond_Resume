import { generateJSON } from '../../ai/client.js';
import {
  firstQuestionSchema, hrTurnSchema, technicalTurnSchema, type NextAi,
} from '../../ai/schemas/interview.js';
import { hrFirstPrompt, hrTurnPrompt, technicalFirstPrompt, technicalTurnPrompt } from '../../ai/prompts/interview.js';
import { AppError } from '../../utils/errors.js';
import { getFallbackHr, getFallbackTechnical, type FallbackQuestion } from '../../data/fallbackLoader.js';
import {
  enforceAction, HR_RUBRIC, isEmptyAnswer, scoreRubric, TECH_RUBRIC, validateNextQuestion, type Complexity, type FlowState, type QuestionScore,
} from './scoring.js';
import type { InterviewCtx } from './aptitude.js';

export type RoundKind = 'technical' | 'hr';

export type PlannedQuestion = {
  text: string; complexity: Complexity; topic: string; keyConcepts: string[]; expectedPoints: string[];
  isFallback: boolean; fallbackRef: string | null; parentQuestionId: string | null;
};

export type TranscriptItem = { question: string; topic: string | null; answer: string; score: number | null };

export type TurnEvaluation = {
  normalized: string;
  summary: string;
  whatWentWell: string[];
  whatWasMissing: string[];
  howToImprove: string[];
  scored: QuestionScore;
};

const isAiError = (e: unknown) => e instanceof AppError && (e.code === 'AI_UNAVAILABLE' || e.code === 'AI_INVALID_OUTPUT');
export const isAiFailure = isAiError;

export function allowedTopicsFor(ctx: InterviewCtx): string[] {
  return [ctx.role, ...ctx.resume.skills, ...ctx.resume.projects.flatMap((p) => [p.title, ...p.techStack])];
}

const baseData = (ctx: InterviewCtx) => ({
  role: ctx.role,
  difficulty: ctx.difficulty,
  candidateLevel: ctx.level,
  resumeSkills: ctx.resume.skills.slice(0, 30),
  resumeProjects: ctx.resume.projects.slice(0, 5).map((p) => ({ title: p.title, tech: p.techStack, description: p.description.slice(0, 300) })),
});

/** Opening question. AI first (Gemini then Groq inside the client), then the built-in question, else null. */
export async function firstQuestion(round: RoundKind, ctx: InterviewCtx): Promise<PlannedQuestion | null> {
  const prompt = round === 'technical' ? technicalFirstPrompt : hrFirstPrompt;
  try {
    const { data } = await generateJSON({
      task: `${round}First`,
      system: prompt.system,
      outputShape: prompt.outputShape,
      data: baseData(ctx),
      schema: firstQuestionSchema,
      semanticCheck: (v) => validateNextQuestion(v, [], round === 'technical' ? allowedTopicsFor(ctx) : null),
      redaction: ctx.redaction,
      temperature: 0.7,
      maxOutputTokens: 600,
    });
    return { text: data.question, complexity: data.complexity, topic: data.topic || (round === 'hr' ? 'Behavioural' : ctx.role), keyConcepts: data.keyConcepts, expectedPoints: data.expectedPoints, isFallback: false, fallbackRef: null, parentQuestionId: null };
  } catch (err) {
    if (!isAiError(err)) throw err;
  }
  return fallbackFirst(round, ctx.role);
}

function fromFallback(f: FallbackQuestion, round: RoundKind, role: string, ref: string, text: string, parent: string | null): PlannedQuestion {
  return { text, complexity: f.complexity, topic: round === 'hr' ? 'Behavioural' : role, keyConcepts: f.keyConcepts, expectedPoints: [], isFallback: true, fallbackRef: ref, parentQuestionId: parent };
}

export function fallbackFirst(round: RoundKind, role: string): PlannedQuestion | null {
  const list = round === 'hr' ? getFallbackHr() : getFallbackTechnical(role);
  const f = list[0];
  return f ? fromFallback(f, round, role, f.id, f.question, null) : null;
}

/**
 * Next built-in question when AI cannot produce one (PRD 16.9.1): fixed follow-up of the current built-in
 * question first, otherwise the next unused built-in question. Null when nothing is left.
 */
export function fallbackNext(round: RoundKind, role: string, current: { id: string; fallbackRef: string | null }, usedRefs: string[]): PlannedQuestion | null {
  const list = round === 'hr' ? getFallbackHr() : getFallbackTechnical(role);
  if (current.fallbackRef) {
    const baseId = current.fallbackRef.split('#')[0]!;
    const base = list.find((f) => f.id === baseId);
    if (base) {
      for (let i = 0; i < base.followUps.length; i++) {
        const ref = `${base.id}#${i}`;
        if (!usedRefs.includes(ref)) return fromFallback(base, round, role, ref, base.followUps[i]!, current.id);
      }
    }
  }
  const next = list.find((f) => !usedRefs.includes(f.id) && !usedRefs.some((r) => r.startsWith(`${f.id}#`)));
  return next ? fromFallback(next, round, role, next.id, next.question, null) : null;
}

export type TurnResult = { evaluation: TurnEvaluation | null; next: NextAi; provider: string };

/**
 * ONE AI call that evaluates the latest answer and proposes the next question (PRD 16.8 step 2).
 * `evaluateOnly` is used when ending early (the proposed next question is ignored).
 */
export async function runTurn(args: {
  round: RoundKind;
  ctx: InterviewCtx;
  transcript: TranscriptItem[];
  question: { text: string; topic: string | null; keyConcepts: string[] };
  answer: string;
  flow: FlowState;
  previousQuestions: string[];
  evaluateOnly?: boolean;
}): Promise<TurnResult> {
  const { round, ctx, answer } = args;
  const rubric = round === 'technical' ? TECH_RUBRIC : HR_RUBRIC;
  const prompt = round === 'technical' ? technicalTurnPrompt : hrTurnPrompt;
  const schema = round === 'technical' ? technicalTurnSchema : hrTurnSchema;
  const empty = isEmptyAnswer(answer);

  const { data, provider } = await generateJSON({
    task: `${round}Turn`,
    system: prompt.system,
    outputShape: prompt.outputShape,
    data: {
      ...baseData(ctx),
      transcript: args.transcript.slice(-8),
      currentQuestion: { text: args.question.text, topic: args.question.topic, expectedConcepts: args.question.keyConcepts },
      latestAnswer: empty ? '(no answer was given)' : answer,
      limits: { questionsAskedSoFar: args.flow.asked, followUpsOnCurrentTopic: args.flow.followUpsOnTopic },
    },
    schema: schema as never,
    semanticCheck: (v: unknown) => {
      const t = v as { evaluation: Record<string, { score: number; evidence: string }> & { answer_text_normalized: string }; next: NextAi };
      if (!empty) {
        const sc = scoreRubric(rubric, t.evaluation, answer, t.evaluation.answer_text_normalized);
        if (sc.mode === 'insufficient') return 'Each dimension that has a score above 0 needs an evidence quote copied word for word from the candidate answer (at least 2 words).';
      }
      if (args.evaluateOnly) return null;
      const action = enforceAction(t.next.action, round, args.flow);
      if (action === 'end') return null;
      return validateNextQuestion(t.next, args.previousQuestions, round === 'technical' && action === 'new_topic' ? allowedTopicsFor(ctx) : null);
    },
    redaction: ctx.redaction,
    temperature: 0.3,
    maxOutputTokens: 1800,
  });

  const d = data as unknown as { evaluation: Record<string, unknown> & { answer_text_normalized: string; summary: string; what_went_well: string[]; what_was_missing: string[]; how_to_improve: string[] }; next: NextAi };
  const scored = empty
    ? ({ score: 0, maxScore: 10, mode: 'ai', dimensions: [] } as QuestionScore)
    : scoreRubric(rubric, d.evaluation as never, answer, d.evaluation.answer_text_normalized);
  return {
    provider,
    next: d.next,
    evaluation: {
      normalized: d.evaluation.answer_text_normalized,
      summary: d.evaluation.summary,
      whatWentWell: d.evaluation.what_went_well,
      whatWasMissing: d.evaluation.what_was_missing,
      howToImprove: d.evaluation.how_to_improve,
      scored,
    },
  };
}
