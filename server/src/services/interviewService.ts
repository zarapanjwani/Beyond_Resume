import type pg from 'pg';
import { isExperienced } from '../schemas/profile.js';
import { pool, withTransaction } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { logger } from '../config/logger.js';
import { CREDIT_COSTS, type CreditAction } from '../config/credits.js';
import { generateJSON } from '../ai/client.js';
import { interviewSummarySchema } from '../ai/schemas/interview.js';
import { interviewSummaryPrompt } from '../ai/prompts/interview.js';
import { assertCanAfford, chargeCredits, refundCharge, spendableNow, type RefundResult } from './creditsService.js';
import { aiResumeContext, getLatestResume, NO_RESUME_MESSAGE, resumeHasContent, resumeSnapshot } from './resumeService.js';
import { getLatestRecommendations, validateRole } from './careerService.js';
import { getProfile } from './profileService.js';
import { recordActivity } from './activityService.js';
import { basicSummary, breakdownFor, missedConcepts, type QLite } from './interview/breakdown.js';
import { prepareAptitude, type InterviewCtx, type PreparedMcq } from './interview/aptitude.js';
import { fallbackNext, firstQuestion, isAiFailure, runTurn, type PlannedQuestion, type RoundKind } from './interview/turns.js';
import {
  ABANDON_AFTER_MS, aptitudeScore, basicScore, enforceAction, isAbandoned, isEmptyAnswer, isExpired, LIMITS, MAX_ANSWER_CHARS, overallScore, roundScore,
  scoreMcq, secondsLeft, durationFor, type Complexity, type FlowState,
} from './interview/scoring.js';

export type RoundType = 'aptitude' | 'technical' | 'hr';
export const ROUND_ORDER: RoundType[] = ['aptitude', 'technical', 'hr'];

/**
 * Which rounds a role gets. Technical (IT) roles can use all three rounds.
 * Other roles (for example content writer, AI creator) get one role interview only. More rounds can be added here later.
 */
export function roundsForCategory(category: 'technical' | 'non_technical', requested: RoundType[]): RoundType[] {
  if (category === 'non_technical') return ['technical'];
  return ROUND_ORDER.filter((r) => requested.includes(r));
}
const ACTION_FOR: Record<RoundType, CreditAction> = { aptitude: 'INTERVIEW_APTITUDE', technical: 'INTERVIEW_TECHNICAL', hr: 'INTERVIEW_HR' };
export const ESTIMATED_MINUTES: Record<RoundType, [number, number]> = { aptitude: [15, 25], technical: [8, 12], hr: [6, 10] };
const UNAVAILABLE: Record<RoundType, string> = {
  aptitude: 'Aptitude round is unavailable right now. Please try again later.',
  technical: 'Technical round is unavailable right now. Please try again later.',
  hr: 'HR round is unavailable right now. Please try again later.',
};

/* ------------------------------------------------------------------ rows */

export type SessionRow = {
  id: string; user_id: string; resume_id: string | null; resume_label: string; role: string; role_category: 'technical' | 'non_technical';
  difficulty: string; candidate_level: string; selected_rounds: RoundType[]; status: string; resume_context: InterviewCtx['resume'];
  started_at: Date | null; ended_at: Date | null; last_activity_at: Date; duration_sec: number | null; overall_score: string | null; created_at: Date;
};
export type RoundRow = {
  id: string; session_id: string; type: RoundType; order_no: number; status: string; score: string | null; score_mode: string | null;
  charge_tx_id: string | null; started_at: Date | null; ended_at: Date | null; summary_json: unknown;
};
export type QRow = {
  id: string; round_id: string; order_no: number; kind: 'mcq' | 'open'; category: string | null; topic: string | null; parent_question_id: string | null;
  text: string; options_json: string[] | null; correct_index: number | null; explanation: string | null; key_concepts: string[]; expected_points: string[];
  complexity: Complexity; duration_sec: number; is_fallback: boolean; fallback_ref: string | null; timer_started_at: Date | null; deadline_at: Date | null; status: string;
  a_id: string | null; a_original: string | null; a_normalized: string | null; a_selected: number | null; a_mode: string | null; a_draft_text: string | null; a_draft_index: number | null;
  a_submitted_at: Date | null; a_submitted_by: string | null; a_score: string | null; a_max: string | null; a_eval: AnswerEval | null; a_eval_mode: string | null; a_provider: string | null;
};
export type AnswerEval = {
  dimensions?: unknown[]; summary?: string; whatWentWell?: string[]; whatWasMissing?: string[]; howToImprove?: string[];
  missingConcepts?: string[]; coveredConcepts?: string[];
};

const SESSION_COLS = 'id, user_id, resume_id, resume_label, role, role_category, difficulty, candidate_level, selected_rounds, status, resume_context, started_at, ended_at, last_activity_at, duration_sec, overall_score, created_at';
const ROUND_COLS = 'id, session_id, type, order_no, status, score, score_mode, charge_tx_id, started_at, ended_at, summary_json';
const Q_SELECT = `SELECT q.id, q.round_id, q.order_no, q.kind, q.category, q.topic, q.parent_question_id, q.text, q.options_json, q.correct_index, q.explanation, q.key_concepts, q.expected_points,
  q.complexity, q.duration_sec, q.is_fallback, q.fallback_ref, q.timer_started_at, q.deadline_at, q.status,
  a.id AS a_id, a.answer_text_original AS a_original, a.answer_text_normalized AS a_normalized, a.selected_index AS a_selected, a.input_mode AS a_mode,
  a.draft_text AS a_draft_text, a.draft_index AS a_draft_index, a.submitted_at AS a_submitted_at, a.submitted_by AS a_submitted_by,
  a.score AS a_score, a.max_score AS a_max, a.evaluation_json AS a_eval, a.evaluation_mode AS a_eval_mode, a.provider AS a_provider
  FROM interview_questions q LEFT JOIN interview_answers a ON a.question_id = q.id`;

type Db = Pick<pg.Pool | pg.PoolClient, 'query'>;
export const loadRounds = async (sessionId: string, db: Db = pool) =>
  (await db.query<RoundRow>(`SELECT ${ROUND_COLS} FROM interview_rounds WHERE session_id=$1 ORDER BY order_no`, [sessionId])).rows;
export const loadQuestions = async (roundId: string, db: Db = pool) =>
  (await db.query<QRow>(`${Q_SELECT} WHERE q.round_id=$1 ORDER BY q.order_no`, [roundId])).rows;

export async function requireSession(userId: string, id: string): Promise<SessionRow> {
  const { rows } = await pool.query<SessionRow>(`SELECT ${SESSION_COLS} FROM interview_sessions WHERE id=$1 AND user_id=$2`, [id, userId]);
  if (!rows[0]) throw notFound('Interview not found.');
  return rows[0];
}

async function questionContext(userId: string, questionId: string) {
  const { rows } = await pool.query<{ session_id: string; round_id: string }>(
    `SELECT r.session_id, r.id AS round_id FROM interview_questions q JOIN interview_rounds r ON r.id=q.round_id JOIN interview_sessions s ON s.id=r.session_id
      WHERE q.id=$1 AND s.user_id=$2`,
    [questionId, userId],
  );
  if (!rows[0]) throw notFound('Question not found.');
  return { sessionId: rows[0].session_id, roundId: rows[0].round_id };
}

/* ------------------------------------------------------------------ lock */

const locks = new Map<string, Promise<unknown>>();
/** Per-session in-memory lock (PRD brief): answers, timeouts and evaluation for one session never run at the same time. */
export async function withSessionLock<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(sessionId) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  locks.set(sessionId, run);
  try {
    return await run;
  } finally {
    if (locks.get(sessionId) === run) locks.delete(sessionId);
  }
}

const touch = (sessionId: string) => pool.query('UPDATE interview_sessions SET last_activity_at = now() WHERE id=$1', [sessionId]);

function ctxFromSession(s: SessionRow, user: { name: string; email: string }): InterviewCtx {
  return { role: s.role, roleCategory: s.role_category, difficulty: s.difficulty, level: s.candidate_level, resume: s.resume_context, redaction: { name: user.name, email: user.email } };
}
async function userIdentity(userId: string) {
  const { rows } = await pool.query<{ name: string; email: string }>('SELECT name, email FROM users WHERE id=$1', [userId]);
  return rows[0] ?? { name: '', email: '' };
}

/* ------------------------------------------------------------------ setup */

export async function getSetup(userId: string) {
  await abandonStale(userId);
  const [resume, recs, profile, bal, day, active] = await Promise.all([
    getLatestResume(userId),
    getLatestRecommendations(userId),
    getProfile(userId),
    pool.query<{ credits_balance: number }>('SELECT credits_balance FROM users WHERE id=$1', [userId]),
    spendableNow(userId),
    pool.query<SessionRow>(`SELECT ${SESSION_COLS} FROM interview_sessions WHERE user_id=$1 AND status='in_progress' ORDER BY created_at DESC LIMIT 1`, [userId]),
  ]);
  const roles = recs.recommendation?.roles.map((r) => r.role) ?? [];
  const activeSession = active.rows[0];
  return {
    resume: resume ? { id: resume.id, label: resume.label, createdAt: resume.created_at, hasContent: resumeHasContent(resume) } : null,
    roles,
    roleCategories: Object.fromEntries((recs.recommendation?.roles ?? []).map((r) => [r.role, r.category])) as Record<string, 'technical' | 'non_technical'>,
    defaultRole: profile.targetRole && roles.some((r) => r.toLowerCase() === profile.targetRole!.toLowerCase()) ? profile.targetRole : (roles[0] ?? null),
    targetRole: profile.targetRole,
    candidateLevel: isExperienced(profile.experienceLevel) ? 'experienced' : 'fresher',
    costs: { aptitude: CREDIT_COSTS.INTERVIEW_APTITUDE, technical: CREDIT_COSTS.INTERVIEW_TECHNICAL, hr: CREDIT_COSTS.INTERVIEW_HR },
    estimatedMinutes: ESTIMATED_MINUTES,
    creditsLeft: Math.min(bal.rows[0]?.credits_balance ?? 0, day.dailyLeft),
    creditsBalance: bal.rows[0]?.credits_balance ?? 0,
    dailyLeft: day.dailyLeft,
    dailyLimit: day.dailyLimit,
    activeSession: activeSession
      ? { id: activeSession.id, role: activeSession.role, startedAt: activeSession.started_at, lastActivityAt: activeSession.last_activity_at, rounds: (await loadRounds(activeSession.id)).map((r) => ({ type: r.type, status: r.status })) }
      : null,
    noResumeMessage: NO_RESUME_MESSAGE,
  };
}

/* ------------------------------------------------------------------ create */

export type CreateInput = { role: string; rounds: RoundType[]; difficulty: 'beginner' | 'intermediate' | 'advanced'; level: 'fresher' | 'experienced' };

export async function createSession(user: { id: string; name: string; email: string }, input: CreateInput) {
  const resume = await getLatestResume(user.id);
  if (!resume) throw new AppError('NO_RESUME', NO_RESUME_MESSAGE);
  if (!resumeHasContent(resume)) throw new AppError('VALIDATION_ERROR', 'Add skills or projects to your resume first.');
  await abandonStale(user.id);
  const preparing = await pool.query("SELECT 1 FROM interview_sessions WHERE user_id=$1 AND status='initializing' AND created_at > now() - interval '10 minutes'", [user.id]);
  if (preparing.rowCount) throw new AppError('CONFLICT', 'Interview is still preparing. Wait a moment.');
  const active = await pool.query('SELECT 1 FROM interview_sessions WHERE user_id=$1 AND status=\'in_progress\'', [user.id]);
  if (active.rowCount) throw new AppError('CONFLICT', 'An interview is in progress. Resume or end it first.');

  // Role: one of the recommended roles, otherwise it must pass the same validation as a custom role (PRD 13.2).
  const recs = await getLatestRecommendations(user.id);
  const known = recs.recommendation?.roles.find((r) => r.role.toLowerCase() === input.role.trim().toLowerCase());
  let role = known?.role ?? input.role.trim();
  let category: 'technical' | 'non_technical' = 'technical';
  if (!known) {
    const check = await validateRole(user.id, user.email, user.name, input.role);
    if (!check.valid) throw new AppError('VALIDATION_ERROR', check.message, { fields: { role: check.message } });
    role = check.normalizedRole;
    category = check.category;
  } else category = known.category ?? 'technical';

  const rounds = roundsForCategory(category, input.rounds);
  if (rounds.length === 0) throw new AppError('VALIDATION_ERROR', 'Choose at least one round.', { fields: { rounds: 'Choose at least one round.' } });
  await assertCanAfford(user.id, rounds.reduce((a, r) => a + CREDIT_COSTS[ACTION_FOR[r]], 0));

  const ins = await pool.query<{ id: string }>(
    `INSERT INTO interview_sessions (user_id, resume_id, resume_label, role, role_category, difficulty, candidate_level, selected_rounds, status, resume_context)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'initializing',$9) RETURNING id`,
    [user.id, resume.id, resume.label, role, category, input.difficulty, input.level, rounds, JSON.stringify(aiResumeContext(resume))],
  );
  const sessionId = ins.rows[0]!.id;
  const cancel = async () => { await pool.query("UPDATE interview_sessions SET status='cancelled', ended_at=now() WHERE id=$1", [sessionId]); };

  try {
    const roundIds = new Map<RoundType, string>();
    for (const [i, type] of rounds.entries()) {
      const r = await pool.query<{ id: string }>('INSERT INTO interview_rounds (session_id, type, order_no) VALUES ($1,$2,$3) RETURNING id', [sessionId, type, i + 1]);
      roundIds.set(type, r.rows[0]!.id);
    }
    const ctx: InterviewCtx = { role, roleCategory: category, difficulty: input.difficulty, level: input.level, resume: aiResumeContext(resume), redaction: { name: user.name, email: user.email } };

    // 1) Prepare everything BEFORE charging (PRD 16.3 step 3).
    type Prepared = { type: RoundType; mcq?: PreparedMcq[]; first?: PlannedQuestion };
    const prepared: Prepared[] = await Promise.all(
      rounds.map(async (type): Promise<Prepared> => {
        if (type === 'aptitude') return { type, mcq: await prepareAptitude(ctx) };
        const first = await firstQuestion(type, ctx);
        if (!first) throw new AppError('AI_UNAVAILABLE', UNAVAILABLE[type]);
        return { type, first };
      }),
    );

    // 2) Charge each round and save everything in ONE transaction (PRD 9.3). If the charge fails nothing is kept.
    await withTransaction(async (c) => {
      for (const p of prepared) {
        const roundId = roundIds.get(p.type)!;
        const charge = await chargeCredits({ userId: user.id, action: ACTION_FOR[p.type], idempotencyKey: `charge:${ACTION_FOR[p.type]}:${roundId}`, relatedType: 'interview_round', relatedId: roundId }, c);
        await c.query('UPDATE interview_rounds SET charge_tx_id=$2 WHERE id=$1', [roundId, charge.txId]);
        if (p.mcq) {
          for (const [i, q] of p.mcq.entries()) {
            await c.query(
              `INSERT INTO interview_questions (round_id, order_no, kind, category, text, options_json, correct_index, explanation, complexity, duration_sec)
               VALUES ($1,$2,'mcq',$3,$4,$5,$6,$7,$8,$9)`,
              [roundId, i + 1, q.category, q.question, JSON.stringify(q.options), q.correctIndex, q.explanation, q.complexity, q.durationSec],
            );
          }
        } else if (p.first) await insertQuestion(c, roundId, 1, p.first, 'pending');
      }
      await c.query("UPDATE interview_sessions SET status='in_progress', started_at=now(), last_activity_at=now() WHERE id=$1", [sessionId]);
      await recordActivity(user.id, 'INTERVIEW_STARTED', `Started a mock interview for ${role}`, { sessionId, rounds }, c);
    });
    return { sessionId };
  } catch (err) {
    await cancel().catch(() => undefined);
    if (err instanceof AppError) throw err;
    logger.error({ err }, 'Interview creation failed');
    throw new AppError('INTERNAL', 'Could not start. No credits used. Try again.');
  }
}

async function insertQuestion(db: Db, roundId: string, orderNo: number, q: PlannedQuestion, status: 'pending' | 'active') {
  await db.query(
    `INSERT INTO interview_questions (round_id, order_no, kind, topic, parent_question_id, text, key_concepts, expected_points, complexity, duration_sec, is_fallback, fallback_ref, status)
     VALUES ($1,$2,'open',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [roundId, orderNo, q.topic, q.parentQuestionId, q.text, q.keyConcepts, q.expectedPoints, q.complexity, durationFor(q.complexity), q.isFallback, q.fallbackRef, status],
  );
}

/* ------------------------------------------------------------------ DTOs */

export function questionDto(q: QRow) {
  const resolved = q.status === 'answered' || q.status === 'timed_out' || q.status === 'skipped';
  return {
    id: q.id,
    orderNo: q.order_no,
    kind: q.kind,
    category: q.kind === 'mcq' ? q.category : null,
    text: q.text,
    options: q.kind === 'mcq' ? q.options_json : null,
    complexity: q.complexity,
    durationSec: q.duration_sec,
    status: q.status,
    timerStarted: q.timer_started_at !== null,
    deadlineAt: q.deadline_at,
    draft: { text: q.a_draft_text ?? '', index: q.a_draft_index },
    // Correct answers and explanations are never sent here. Only what the candidate picked is shown after locking.
    selectedIndex: resolved && q.kind === 'mcq' ? q.a_selected : null,
    isFallback: q.is_fallback,
  };
}

const flowOf = (qs: QRow[]): FlowState => {
  let follow = 0;
  for (let i = qs.length - 1; i >= 0 && qs[i]!.parent_question_id; i--) follow++;
  return { asked: qs.length, followUpsOnTopic: follow, topics: qs.map((q) => q.topic ?? '').filter(Boolean) };
};

/* ------------------------------------------------------------------ state */

export async function getState(userId: string, sessionId: string) {
  const user = await userIdentity(userId);
  const session = await requireSession(userId, sessionId);
  await withSessionLock(sessionId, () => maintain(session, user));
  return buildState(await requireSession(userId, sessionId));
}

async function buildState(session: SessionRow) {
  const rounds = await loadRounds(session.id);
  const active = rounds.find((r) => r.status === 'in_progress') ?? null;
  const next = active ? null : (session.status === 'in_progress' ? rounds.find((r) => r.status === 'not_started') ?? null : null);
  const questions = active ? await loadQuestions(active.id) : [];
  const failure = await pool.query<{ idempotency_key: string; description: string }>(
    "SELECT idempotency_key, description FROM credit_transactions WHERE idempotency_key = ANY($1::text[])",
    [rounds.filter((r) => r.status === 'failed_system' && r.charge_tx_id).map((r) => `refund:${r.charge_tx_id}`)],
  );
  const failMsg = new Map(failure.rows.map((f) => [f.idempotency_key, f.description]));
  const open = active && active.type !== 'aptitude' ? questions.find((q) => q.status === 'active' || q.status === 'pending') ?? null : null;
  const lim = active && active.type !== 'aptitude' ? LIMITS[active.type] : null;
  return {
    serverTime: new Date().toISOString(),
    session: {
      id: session.id, role: session.role, difficulty: session.difficulty, level: session.candidate_level, status: session.status, selectedRounds: session.selected_rounds, roleCategory: session.role_category,
      resumeLabel: session.resume_label, startedAt: session.started_at, overallScore: session.overall_score === null ? null : Number(session.overall_score),
    },
    rounds: rounds.map((r) => ({
      id: r.id, type: r.type, orderNo: r.order_no, status: r.status, score: r.score === null ? null : Number(r.score), partial: r.status === 'incomplete' && r.score !== null,
      failureMessage: r.charge_tx_id ? failMsg.get(`refund:${r.charge_tx_id}`) ?? null : null,
    })),
    currentRound: active
      ? {
          id: active.id, type: active.type, minQuestions: lim?.min ?? 30, maxQuestions: lim?.max ?? 30, asked: questions.length,
          answered: questions.filter((q) => q.status === 'answered' || q.status === 'timed_out').length,
          total: active.type === 'aptitude' ? 30 : null,
        }
      : null,
    nextRoundId: next?.id ?? null,
    questions: active && active.type === 'aptitude' ? questions.map(questionDto) : null,
    currentQuestion: open ? questionDto(open) : null,
  };
}

/* ------------------------------------------------------------------ lazy maintenance */

/** Runs on every state read: abandonment, expired questions, evaluations that never finished (PRD 16.5). */
async function maintain(session: SessionRow, user: { name: string; email: string }) {
  if (session.status !== 'in_progress') return;
  if (isAbandoned(session.last_activity_at)) {
    await closeSession(session, 'abandoned', user, false);
    return;
  }
  const rounds = await loadRounds(session.id);
  const active = rounds.find((r) => r.status === 'in_progress');
  if (!active) return;
  const now = new Date();
  for (const q of await loadQuestions(active.id)) {
    const fresh = (await loadQuestions(active.id)).find((x) => x.id === q.id);
    if (!fresh) continue;
    if (fresh.a_submitted_at && fresh.kind === 'open' && fresh.a_eval_mode === null) {
      // Submitted but never evaluated (server stopped midway). Finish it now.
      await evaluateAndAdvance(session, active, fresh, fresh.a_original ?? '', user, false);
      break;
    }
    if (!fresh.a_submitted_at && fresh.deadline_at && isExpired(fresh.deadline_at, now) && (fresh.status === 'active' || fresh.status === 'pending')) {
      await finalizeQuestion(session, active, fresh, { text: fresh.a_draft_text, index: fresh.a_draft_index, mode: null }, 'timeout', user);
      if ((await requireSessionById(session.id)).status !== 'in_progress') return;
      const stillActive = (await loadRounds(session.id)).find((r) => r.id === active.id);
      if (!stillActive || stillActive.status !== 'in_progress') return;
      if (active.type !== 'aptitude') break;
    }
  }
}

async function requireSessionById(id: string): Promise<SessionRow> {
  const { rows } = await pool.query<SessionRow>(`SELECT ${SESSION_COLS} FROM interview_sessions WHERE id=$1`, [id]);
  return rows[0]!;
}

export async function abandonStale(userId: string): Promise<void> {
  const { rows } = await pool.query<SessionRow>(
    `SELECT ${SESSION_COLS} FROM interview_sessions WHERE user_id=$1 AND status IN ('initializing','in_progress') AND last_activity_at < now() - ($2 || ' milliseconds')::interval`,
    [userId, String(ABANDON_AFTER_MS)],
  );
  if (rows.length === 0) return;
  const user = await userIdentity(userId);
  for (const s of rows) await withSessionLock(s.id, () => closeSession(s, 'abandoned', user, false));
}

/* ------------------------------------------------------------------ round start and timers */

export async function startRound(userId: string, sessionId: string, roundId: string) {
  const session = await requireSession(userId, sessionId);
  return withSessionLock(sessionId, async () => {
    const s = await requireSessionById(sessionId);
    if (s.status !== 'in_progress') throw new AppError('CONFLICT', 'This interview is not active.');
    const rounds = await loadRounds(sessionId);
    const round = rounds.find((r) => r.id === roundId);
    if (!round) throw notFound('Round not found.');
    if (round.status === 'in_progress') return getStateNoLock(session.id);
    if (round.status !== 'not_started') throw new AppError('CONFLICT', 'This round has already finished.');
    if (rounds.some((r) => r.order_no < round.order_no && (r.status === 'not_started' || r.status === 'in_progress'))) throw new AppError('CONFLICT', 'Finish the earlier round first.');
    await pool.query("UPDATE interview_rounds SET status='in_progress', started_at=now() WHERE id=$1", [roundId]);
    await pool.query("UPDATE interview_questions SET status='active' WHERE round_id=$1 AND order_no=1 AND status='pending'", [roundId]);
    await touch(sessionId);
    return getStateNoLock(session.id);
  });
}
const getStateNoLock = async (sessionId: string) => buildState(await requireSessionById(sessionId));

export async function startTimer(userId: string, questionId: string) {
  const { sessionId, roundId } = await questionContext(userId, questionId);
  return withSessionLock(sessionId, async () => {
    const q = (await loadQuestions(roundId)).find((x) => x.id === questionId)!;
    const round = (await loadRounds(sessionId)).find((r) => r.id === roundId)!;
    if (round.status !== 'in_progress') throw new AppError('CONFLICT', 'This round is not active.');
    if (q.a_submitted_at || q.status === 'answered' || q.status === 'timed_out' || q.status === 'skipped') throw new AppError('CONFLICT', 'This question is already finished.');
    if (round.type !== 'aptitude' && q.status === 'pending') await pool.query("UPDATE interview_questions SET status='active' WHERE id=$1", [questionId]);
    // First call only: later calls return the same deadline (idempotent).
    const upd = await pool.query<{ deadline_at: Date }>(
      `UPDATE interview_questions SET timer_started_at = now(), deadline_at = now() + (duration_sec || ' seconds')::interval, status='active'
        WHERE id=$1 AND timer_started_at IS NULL RETURNING deadline_at`,
      [questionId],
    );
    const deadline = upd.rows[0]?.deadline_at ?? q.deadline_at!;
    await touch(sessionId);
    return { deadlineAt: deadline, serverTime: new Date().toISOString(), durationSec: q.duration_sec };
  });
}

export async function saveDraft(userId: string, questionId: string, draft: { text?: string; index?: number | null }) {
  const { sessionId, roundId } = await questionContext(userId, questionId);
  const q = (await loadQuestions(roundId)).find((x) => x.id === questionId)!;
  if (q.a_submitted_at || (q.deadline_at && isExpired(q.deadline_at))) return { saved: false };
  const round = (await loadRounds(sessionId)).find((r) => r.id === roundId)!;
  if (round.status !== 'in_progress') return { saved: false };
  await pool.query(
    `INSERT INTO interview_answers (question_id, draft_text, draft_index, draft_updated_at) VALUES ($1,$2,$3,now())
     ON CONFLICT (question_id) DO UPDATE SET draft_text=EXCLUDED.draft_text, draft_index=EXCLUDED.draft_index, draft_updated_at=now() WHERE interview_answers.submitted_at IS NULL`,
    [questionId, draft.text === undefined ? null : draft.text.slice(0, MAX_ANSWER_CHARS), draft.index ?? null],
  );
  await touch(sessionId);
  return { saved: true };
}

/* ------------------------------------------------------------------ answers */

export type AnswerInput = { text?: string; selectedIndex?: number | null; inputMode?: 'text' | 'voice' };

export async function submitAnswer(userId: string, questionId: string, input: AnswerInput) {
  const { sessionId, roundId } = await questionContext(userId, questionId);
  const user = await userIdentity(userId);
  return withSessionLock(sessionId, async () => {
    const session = await requireSessionById(sessionId);
    const round = (await loadRounds(sessionId)).find((r) => r.id === roundId)!;
    const q = (await loadQuestions(roundId)).find((x) => x.id === questionId)!;
    if (q.a_submitted_at) return { duplicate: true, late: false, state: await buildState(session) }; // one answer per question
    if (session.status !== 'in_progress' || round.status !== 'in_progress') throw new AppError('CONFLICT', 'This round is not active.');
    if (q.kind === 'mcq' && (input.selectedIndex === undefined || input.selectedIndex === null)) {
      throw new AppError('VALIDATION_ERROR', 'Choose an option first.', { fields: { selectedIndex: 'Choose an option first.' } });
    }
    const now = new Date();
    let late = false;
    if (q.deadline_at && isExpired(q.deadline_at, now)) {
      // Too late: the saved draft is used instead (PRD 16.5).
      late = true;
      await finalizeQuestion(session, round, q, { text: q.a_draft_text, index: q.a_draft_index, mode: null }, 'timeout', user);
    } else {
      if (!q.timer_started_at) {
        await pool.query("UPDATE interview_questions SET timer_started_at=now(), deadline_at=now() + (duration_sec || ' seconds')::interval WHERE id=$1 AND timer_started_at IS NULL", [questionId]);
      }
      const afterDeadline = q.deadline_at ? now.getTime() > q.deadline_at.getTime() : false;
      await finalizeQuestion(session, round, q, { text: input.text ?? null, index: input.selectedIndex ?? null, mode: input.inputMode ?? 'text' }, afterDeadline ? 'timeout' : 'user', user);
    }
    await touch(sessionId);
    return { duplicate: false, late, state: await buildState(await requireSessionById(sessionId)) };
  });
}

type Submitted = { text: string | null | undefined; index: number | null | undefined; mode: 'text' | 'voice' | null };

async function finalizeQuestion(session: SessionRow, round: RoundRow, q: QRow, a: Submitted, by: 'user' | 'timeout' | 'system', user: { name: string; email: string }, evaluateOnly = false) {
  const status = by === 'timeout' ? 'timed_out' : 'answered';
  if (q.kind === 'mcq') {
    const idx = a.index === undefined || a.index === null || a.index < 0 || a.index > 3 ? null : a.index;
    const score = idx === null ? 0 : scoreMcq(idx, q.correct_index!);
    const saved = await pool.query(
      `INSERT INTO interview_answers (question_id, selected_index, submitted_at, submitted_by, score, max_score, evaluation_mode)
       VALUES ($1,$2,now(),$3,$4,1,'deterministic')
       ON CONFLICT (question_id) DO UPDATE SET selected_index=EXCLUDED.selected_index, submitted_at=now(), submitted_by=EXCLUDED.submitted_by, score=EXCLUDED.score, max_score=1, evaluation_mode='deterministic'
        WHERE interview_answers.submitted_at IS NULL RETURNING id`,
      [q.id, idx, by, score],
    );
    if (!saved.rowCount) return;
    await pool.query('UPDATE interview_questions SET status=$2 WHERE id=$1', [q.id, status]);
    const left = await pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM interview_questions WHERE round_id=$1 AND status IN ('pending','active')", [round.id]);
    if (left.rows[0]!.n === 0) await finalizeRound(session, round, 'completed', user);
    return;
  }
  const text = (a.text ?? '').trim().slice(0, MAX_ANSWER_CHARS);
  const saved = await pool.query(
    `INSERT INTO interview_answers (question_id, answer_text_original, input_mode, submitted_at, submitted_by)
     VALUES ($1,$2,$3,now(),$4)
     ON CONFLICT (question_id) DO UPDATE SET answer_text_original=EXCLUDED.answer_text_original, input_mode=EXCLUDED.input_mode, submitted_at=now(), submitted_by=EXCLUDED.submitted_by
      WHERE interview_answers.submitted_at IS NULL RETURNING id`,
    [q.id, text || null, a.mode, by],
  );
  if (!saved.rowCount) return;
  await pool.query('UPDATE interview_questions SET status=$2 WHERE id=$1', [q.id, status]);
  const fresh = (await loadQuestions(round.id)).find((x) => x.id === q.id)!;
  await evaluateAndAdvance(session, round, fresh, text, user, evaluateOnly);
}

/**
 * Evaluate the answer and decide what happens next (PRD 16.8 and 16.9.1):
 * AI turn (Gemini, Groq) -> built-in follow-up / question + basic scoring -> end the round when the minimum is reached -> refund.
 */
async function evaluateAndAdvance(session: SessionRow, round: RoundRow, q: QRow, answer: string, user: { name: string; email: string }, evaluateOnly: boolean) {
  const kind = round.type as RoundKind;
  const questions = await loadQuestions(round.id);
  const flow = flowOf(questions.filter((x) => x.order_no <= q.order_no));
  const ctx = ctxFromSession(session, user);
  const previous = questions.map((x) => x.text);
  const transcript = questions
    .filter((x) => x.order_no < q.order_no && x.a_submitted_at)
    .map((x) => ({ question: x.text, topic: x.topic, answer: x.a_normalized ?? x.a_original ?? '(no answer)', score: x.a_score === null ? null : Number(x.a_score) }));
  const empty = isEmptyAnswer(answer);
  const concepts = basicScore(answer, q.key_concepts);

  let next: PlannedQuestion | 'end' | null = null;
  let evalSaved = false;
  try {
    const turn = await runTurn({ round: kind, ctx, transcript, question: { text: q.text, topic: q.topic, keyConcepts: q.key_concepts }, answer, flow, previousQuestions: previous, evaluateOnly });
    const ev = turn.evaluation!;
    const mode = empty ? 'deterministic' : ev.scored.mode === 'insufficient' ? 'insufficient' : 'ai';
    await saveEvaluation(q.id, {
      score: ev.scored.score, normalized: empty ? null : ev.normalized, mode, provider: turn.provider,
      json: { dimensions: ev.scored.dimensions, summary: empty ? 'No answer was given.' : ev.summary, whatWentWell: ev.whatWentWell, whatWasMissing: ev.whatWasMissing, howToImprove: ev.howToImprove, missingConcepts: concepts.missed, coveredConcepts: concepts.covered },
    });
    evalSaved = true;
    if (!evaluateOnly) {
      const action = enforceAction(turn.next.action, kind, flow);
      if (action === 'end') next = 'end';
      else next = { text: turn.next.question, complexity: turn.next.complexity, topic: action === 'follow_up' ? (q.topic ?? turn.next.topic) : turn.next.topic, keyConcepts: turn.next.keyConcepts, expectedPoints: turn.next.expectedPoints, isFallback: false, fallbackRef: null, parentQuestionId: action === 'follow_up' ? q.id : null };
    }
  } catch (err) {
    if (!isAiFailure(err)) throw err;
    logger.warn({ round: kind }, 'AI turn failed, using fallbacks');
  }

  if (!evalSaved) {
    // Basic scoring (PRD 16.9.1 step 4): concepts covered, capped at 60% of the marks. Labelled mode = basic.
    await saveEvaluation(q.id, {
      score: empty ? 0 : concepts.score, normalized: null, mode: empty ? 'deterministic' : 'basic', provider: null,
      json: { summary: empty ? 'No answer was given.' : 'Basic evaluation (AI was unavailable). This score is less detailed.', missingConcepts: concepts.missed, coveredConcepts: concepts.covered, whatWasMissing: concepts.missed.map((c) => `Did not mention: ${c}`) },
    });
  }
  if (evaluateOnly) return;

  if (next === null) {
    // Follow-up generation failed: built-in follow-up, then built-in question, then end if the minimum is reached.
    const used = questions.map((x) => x.fallback_ref).filter((x): x is string => !!x);
    const fb = fallbackNext(kind, session.role, { id: q.id, fallbackRef: q.fallback_ref }, used);
    const action = enforceAction(fb?.parentQuestionId ? 'follow_up' : 'new_topic', kind, flow);
    if (action === 'end') next = 'end';
    else if (fb) next = fb;
    else if (flow.asked >= LIMITS[kind].min) next = 'end';
    else {
      await finalizeRound(session, round, 'failed_system', user);
      return;
    }
  }
  if (next === 'end') {
    await finalizeRound(session, round, 'completed', user);
    return;
  }
  await insertQuestion(pool, round.id, q.order_no + 1, next, 'active');
}

async function saveEvaluation(questionId: string, e: { score: number | null; normalized: string | null; mode: string; provider: string | null; json: AnswerEval }) {
  await pool.query(
    `UPDATE interview_answers SET score=$2, max_score=10, answer_text_normalized=$3, evaluation_mode=$4, provider=$5, evaluation_json=$6 WHERE question_id=$1`,
    [questionId, e.score, e.normalized, e.mode, e.provider, JSON.stringify(e.json)],
  );
}

/* ------------------------------------------------------------------ finishing rounds and sessions */

export const toLite = (q: QRow): QLite => ({
  kind: q.kind, category: q.category, topic: q.topic, score: q.a_score === null ? null : Number(q.a_score), maxScore: q.a_max === null ? null : Number(q.a_max),
  evaluationMode: q.a_eval_mode,
  evaluation: q.a_eval ? { dimensions: q.a_eval.dimensions as never, whatWasMissing: q.a_eval.whatWasMissing, missingConcepts: q.a_eval.missingConcepts, summary: q.a_eval.summary } : null,
});

export async function finalizeRound(session: SessionRow, round: RoundRow, status: 'completed' | 'incomplete' | 'failed_system', user: { name: string; email: string }): Promise<{ refund?: RefundResult }> {
  const current = (await loadRounds(session.id)).find((r) => r.id === round.id);
  if (!current || (current.status !== 'in_progress' && current.status !== 'not_started')) return {};

  if (status === 'failed_system') {
    const refund = round.charge_tx_id ? await refundCharge(round.charge_tx_id, 'EVALUATION_FAILED') : undefined;
    await pool.query("UPDATE interview_questions SET status='skipped' WHERE round_id=$1 AND status IN ('pending','active')", [round.id]);
    await pool.query("UPDATE interview_rounds SET status='failed_system', ended_at=now(), score=NULL WHERE id=$1", [round.id]);
    await maybeFinishSession(session.id);
    return { refund };
  }

  await pool.query("UPDATE interview_questions SET status='skipped' WHERE round_id=$1 AND status IN ('pending','active')", [round.id]);
  const qs = await loadQuestions(round.id);
  const lite = qs.filter((q) => q.a_submitted_at).map(toLite);
  let score: number | null;
  let scoreMode: string;
  if (round.type === 'aptitude') {
    score = aptitudeScore(qs.filter((q) => q.a_score !== null && Number(q.a_score) === 1).length);
    scoreMode = 'deterministic';
  } else {
    score = roundScore(lite.map((l) => l.score));
    scoreMode = lite.some((l) => l.evaluationMode === 'basic') ? 'basic' : 'ai';
  }
  const slices = breakdownFor(round.type, lite);
  const missed = missedConcepts(lite);
  const summary = status === 'completed' ? await aiSummary(round.type, session, user, score, slices, lite) ?? basicSummary(round.type, slices, missed, score) : basicSummary(round.type, slices, missed, score);

  await pool.query("UPDATE interview_rounds SET status=$2, ended_at=now(), score=$3, score_mode=$4, summary_json=$5 WHERE id=$1", [round.id, status, score, scoreMode, JSON.stringify(summary)]);
  await maybeFinishSession(session.id);
  return {};
}

async function aiSummary(type: RoundType, session: SessionRow, user: { name: string; email: string }, score: number | null, slices: ReturnType<typeof breakdownFor>, lite: QLite[]) {
  try {
    const { data, provider } = await generateJSON({
      task: 'interviewSummary',
      system: interviewSummaryPrompt.system,
      outputShape: interviewSummaryPrompt.outputShape,
      data: {
        role: session.role, round: type, score, breakdown: slices,
        questions: lite.slice(0, 30).map((l) => ({ area: l.topic ?? l.category, score: l.score, outOf: l.maxScore, summary: l.evaluation?.summary ?? null, missed: l.evaluation?.whatWasMissing?.slice(0, 3) ?? [] })),
      },
      schema: interviewSummarySchema,
      redaction: { name: user.name, email: user.email },
      maxOutputTokens: 900,
    });
    return { ...data, mode: 'ai' as const, provider };
  } catch (err) {
    if (!isAiFailure(err)) logger.error({ err }, 'Summary failed');
    return null;
  }
}

async function maybeFinishSession(sessionId: string, forced?: 'incomplete' | 'abandoned') {
  const rounds = await loadRounds(sessionId);
  if (!forced && rounds.some((r) => r.status === 'not_started' || r.status === 'in_progress')) return;
  const s = await requireSessionById(sessionId);
  if (s.status !== 'in_progress' && s.status !== 'initializing') return;
  const overall = overallScore(rounds.map((r) => ({ status: r.status, score: r.score === null ? null : Number(r.score) })));
  const status = forced ?? (rounds.every((r) => r.status === 'completed') ? 'completed' : 'incomplete');
  const started = s.started_at ?? s.created_at;
  await pool.query('UPDATE interview_sessions SET status=$2, ended_at=now(), duration_sec=$3, overall_score=$4 WHERE id=$1', [sessionId, status, Math.max(0, Math.round((Date.now() - started.getTime()) / 1000)), overall]);
  if (status === 'completed') await recordActivity(s.user_id, 'INTERVIEW_COMPLETED', `Completed a mock interview for ${s.role}`, { sessionId, overall });
  else if (status === 'incomplete') await recordActivity(s.user_id, 'INTERVIEW_ENDED_EARLY', `Ended a mock interview for ${s.role}`, { sessionId, overall });
}

/** Manual end or abandonment: round in progress becomes incomplete, later rounds not_attempted. No refund (PRD 16.13). */
async function closeSession(session: SessionRow, final: 'incomplete' | 'abandoned', user: { name: string; email: string }, useDrafts: boolean) {
  const rounds = await loadRounds(session.id);
  for (const r of rounds) {
    if (r.status === 'in_progress') {
      if (useDrafts) await finalizeDrafts(session, r, user);
      await finalizeRound(session, r, 'incomplete', user);
    } else if (r.status === 'not_started') {
      await pool.query("UPDATE interview_rounds SET status='not_attempted', ended_at=now() WHERE id=$1", [r.id]);
    }
  }
  await maybeFinishSession(session.id, final);
}

/** The question being answered when the user ends the interview is finalised from its saved draft (PRD 16.13). */
async function finalizeDrafts(session: SessionRow, round: RoundRow, user: { name: string; email: string }) {
  for (const q of await loadQuestions(round.id)) {
    if (q.a_submitted_at) continue;
    if (round.type === 'aptitude') {
      if (q.timer_started_at && q.a_draft_index !== null) await finalizeQuestion(session, round, q, { index: q.a_draft_index, text: null, mode: null }, 'system', user);
    } else if (q.status === 'active' && q.a_draft_text && q.a_draft_text.trim()) {
      await finalizeQuestion(session, round, q, { text: q.a_draft_text, index: null, mode: null }, 'system', user, true);
    }
  }
}

export async function endInterview(userId: string, sessionId: string) {
  const session = await requireSession(userId, sessionId);
  const user = await userIdentity(userId);
  return withSessionLock(sessionId, async () => {
    const s = await requireSessionById(sessionId);
    if (s.status !== 'in_progress') throw new AppError('CONFLICT', 'This interview has already ended.');
    await closeSession(s, 'incomplete', user, true);
    return buildState(await requireSessionById(session.id));
  });
}

/** Ends only the round that is running. The interview carries on with the next round, or finishes if none is left. */
export async function endRound(userId: string, roundId: string) {
  const { rows } = await pool.query<{ session_id: string }>('SELECT r.session_id FROM interview_rounds r JOIN interview_sessions s ON s.id=r.session_id WHERE r.id=$1 AND s.user_id=$2', [roundId, userId]);
  if (!rows[0]) throw notFound('Round not found.');
  const sessionId = rows[0].session_id;
  const user = await userIdentity(userId);
  return withSessionLock(sessionId, async () => {
    const s = await requireSessionById(sessionId);
    if (s.status !== 'in_progress') throw new AppError('CONFLICT', 'This interview has already ended.');
    const round = (await loadRounds(sessionId)).find((r) => r.id === roundId);
    if (!round) throw notFound('Round not found.');
    if (round.status !== 'in_progress') throw new AppError('CONFLICT', 'This round is not running.');
    await finalizeDrafts(s, round, user);
    await finalizeRound(s, round, 'incomplete', user);
    return buildState(await requireSessionById(sessionId));
  });
}

export { resumeSnapshot, secondsLeft };
