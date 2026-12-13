import { pool } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { renderPdf } from './pdfService.js';
import { interviewReportHtml } from '../templates/report/interviewReport.js';
import { breakdownFor, compareSides, focusAreas, missedConcepts, type Slice, type SessionDigest } from './interview/breakdown.js';
import { loadQuestions, loadRounds, requireSession, toLite, abandonStale, type QRow, type RoundRow, type RoundType, type SessionRow } from './interviewService.js';

type SummaryJson = { overview: string; strengths: string[]; weaknesses: string[]; improvementAreas: string[]; studyTopics: string[]; nextSteps: string[]; mode?: 'ai' | 'basic' };

export type ReportQuestion = {
  orderNo: number; kind: 'mcq' | 'open'; text: string; category: string | null; status: string;
  options: string[] | null; selectedIndex: number | null; correctIndex: number | null; correct: boolean; explanation: string | null;
  answer: string; understoodAs: string | null; score: number | null; maxScore: number | null; mode: string | null; insufficient: boolean;
  summary: string | null; whatWentWell: string[]; whatWasMissing: string[]; howToImprove: string[]; expectedConcepts: string[];
  dimensions: Array<{ key: string; label: string; score: number; max: number; evidence: string; status: string }> | null;
  isFallback: boolean; isFollowUp: boolean; submittedBy: string | null; inputMode: string | null;
};

const ENDED = new Set(['completed', 'incomplete']);

function reportQuestion(q: QRow, reveal: boolean): ReportQuestion {
  const ev = q.a_eval;
  const answered = !!q.a_submitted_at;
  return {
    orderNo: q.order_no, kind: q.kind, text: q.text, category: q.category, status: q.status,
    options: q.kind === 'mcq' ? q.options_json : null,
    selectedIndex: q.kind === 'mcq' ? q.a_selected : null,
    // Keys and explanations are only released when the round has ended (PRD 16.7).
    correctIndex: q.kind === 'mcq' && reveal ? q.correct_index : null,
    correct: q.kind === 'mcq' && answered && q.a_score !== null && Number(q.a_score) === 1,
    explanation: q.kind === 'mcq' && reveal ? q.explanation : null,
    answer: q.a_original ?? '',
    understoodAs: q.a_normalized && q.a_original && q.a_normalized.trim().toLowerCase() !== q.a_original.trim().toLowerCase() ? q.a_normalized : null,
    score: q.a_score === null ? null : Number(q.a_score),
    maxScore: q.a_max === null ? null : Number(q.a_max),
    mode: q.a_eval_mode,
    insufficient: q.a_eval_mode === 'insufficient',
    summary: ev?.summary ?? null,
    whatWentWell: ev?.whatWentWell ?? [], whatWasMissing: ev?.whatWasMissing ?? [], howToImprove: ev?.howToImprove ?? [],
    expectedConcepts: q.kind === 'open' && reveal ? q.key_concepts : [],
    dimensions: (ev?.dimensions as ReportQuestion['dimensions']) ?? null,
    isFallback: q.is_fallback, isFollowUp: q.parent_question_id !== null, submittedBy: q.a_submitted_by, inputMode: q.a_mode,
  };
}

async function roundReport(r: RoundRow) {
  const ended = ENDED.has(r.status);
  const qs = ended ? await loadQuestions(r.id) : [];
  const lite = qs.filter((q) => q.a_submitted_at).map(toLite);
  const items = qs.map((q) => reportQuestion(q, true));
  const attempted = qs.filter((q) => q.a_submitted_at && !(q.a_original === null && q.a_selected === null)).length;
  return {
    id: r.id, type: r.type, status: r.status,
    score: r.score === null ? null : Number(r.score),
    partial: r.status === 'incomplete' && r.score !== null,
    scoreMode: r.score_mode,
    basicEvaluation: r.score_mode === 'basic' || lite.some((l) => l.evaluationMode === 'basic'),
    summary: (r.summary_json as SummaryJson | null) ?? null,
    breakdown: breakdownFor(r.type, lite) as Slice[],
    stats: { total: qs.length, attempted, correct: r.type === 'aptitude' ? items.filter((i) => i.correct).length : null, scoredQuestions: lite.filter((l) => l.score !== null).length },
    questions: items,
  };
}

export async function getReport(userId: string, sessionId: string) {
  const session = await requireSession(userId, sessionId);
  const rounds = await Promise.all((await loadRounds(sessionId)).map(roundReport));
  const merge = (pick: (s: SummaryJson) => string[]) => [...new Set(rounds.flatMap((r) => (r.summary ? pick(r.summary) : [])))].slice(0, 8);
  const charts = {
    roundComparison: rounds.filter((r) => r.score !== null).map((r) => ({ round: r.type, score: r.score as number, partial: r.partial })),
    aptitudeByCategory: rounds.find((r) => r.type === 'aptitude')?.breakdown ?? [],
    technicalByTopic: rounds.find((r) => r.type === 'technical')?.breakdown ?? [],
    behaviouralByCriteria: rounds.find((r) => r.type === 'hr')?.breakdown ?? [],
  };
  return {
    session: {
      id: session.id, role: session.role, difficulty: session.difficulty, level: session.candidate_level, status: session.status, resumeLabel: session.resume_label,
      roleCategory: session.role_category, startedAt: session.started_at, endedAt: session.ended_at, durationSec: session.duration_sec, overallScore: session.overall_score === null ? null : Number(session.overall_score),
    },
    rounds,
    overallSummary: {
      strengths: merge((s) => s.strengths), weaknesses: merge((s) => s.weaknesses), improvementAreas: merge((s) => s.improvementAreas),
      studyTopics: merge((s) => s.studyTopics), nextSteps: merge((s) => s.nextSteps),
    },
    charts,
  };
}
export type InterviewReport = Awaited<ReturnType<typeof getReport>>;

export async function reportPdf(userId: string, sessionId: string) {
  const report = await getReport(userId, sessionId);
  if (report.session.status === 'in_progress' || report.session.status === 'initializing') throw new AppError('CONFLICT', 'Finish or end the interview to download the report.');
  const pdf = await renderPdf(interviewReportHtml(report), { margin: { top: '0', right: '0', bottom: '0', left: '0' } });
  return { pdf, filename: `Interview_Report_${report.session.role.slice(0, 40)}.pdf` };
}

/* ------------------------------------------------------------------ history */

export type HistoryFilter = { role?: string; round?: RoundType; status?: string; page: number; limit: number };

export async function listSessions(userId: string, f: HistoryFilter) {
  await abandonStale(userId);
  const where = ["s.user_id=$1", "s.status NOT IN ('initializing','cancelled')"];
  const params: unknown[] = [userId];
  if (f.role) { params.push(`%${f.role.toLowerCase()}%`); where.push(`lower(s.role) LIKE $${params.length}`); }
  if (f.status) { params.push(f.status); where.push(`s.status = $${params.length}`); }
  if (f.round) { params.push(f.round); where.push(`$${params.length} = ANY(s.selected_rounds)`); }
  const clause = where.join(' AND ');
  const total = await pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM interview_sessions s WHERE ${clause}`, params);
  const rows = await pool.query<SessionRow>(
    `SELECT s.* FROM interview_sessions s WHERE ${clause} ORDER BY s.created_at DESC LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`,
    params,
  );
  const items = await Promise.all(rows.rows.map(async (s) => ({
    id: s.id, createdAt: s.created_at, role: s.role, difficulty: s.difficulty, level: s.candidate_level, status: s.status,
    overallScore: s.overall_score === null ? null : Number(s.overall_score), durationSec: s.duration_sec,
    rounds: (await loadRounds(s.id)).map((r) => ({ id: r.id, type: r.type, status: r.status, score: r.score === null ? null : Number(r.score) })),
  })));

  const progress = await pool.query<{ id: string; role: string; overall_score: string; created_at: Date }>(
    "SELECT id, role, overall_score, COALESCE(ended_at, created_at) AS created_at FROM interview_sessions WHERE user_id=$1 AND status='completed' AND overall_score IS NOT NULL ORDER BY COALESCE(ended_at, created_at) ASC LIMIT 30",
    [userId],
  );
  return {
    items, page: f.page, limit: f.limit, total: total.rows[0]!.n,
    progress: progress.rows.map((p) => ({ sessionId: p.id, role: p.role, score: Number(p.overall_score), date: p.created_at })),
    focusAreas: await userFocusAreas(userId),
  };
}

async function digestOf(sessionId: string): Promise<SessionDigest> {
  const rounds = await loadRounds(sessionId);
  const out: SessionDigest['rounds'] = [];
  for (const r of rounds) {
    if (!ENDED.has(r.status)) continue;
    const lite = (await loadQuestions(r.id)).filter((q) => q.a_submitted_at).map(toLite);
    out.push({ type: r.type, status: r.status, slices: breakdownFor(r.type, lite), missed: missedConcepts(lite) });
  }
  return { rounds: out };
}

export async function userFocusAreas(userId: string) {
  const last = await pool.query<{ id: string }>("SELECT id FROM interview_sessions WHERE user_id=$1 AND status IN ('completed','incomplete') ORDER BY created_at DESC LIMIT 5", [userId]);
  return focusAreas(await Promise.all(last.rows.map((s) => digestOf(s.id))));
}

/* ------------------------------------------------------------------ compare */

export async function compareSessions(userId: string, aId: string, bId: string) {
  if (aId === bId) throw new AppError('VALIDATION_ERROR', 'Pick two different interviews to compare.');
  const [a, b] = await Promise.all([requireSession(userId, aId), requireSession(userId, bId)]);
  const [ra, rb] = await Promise.all([loadRounds(a.id), loadRounds(b.id)]);
  const rounds: Array<{ type: RoundType; a: { status: string; score: number | null; slices: Slice[] }; b: { status: string; score: number | null; slices: Slice[] } } & ReturnType<typeof compareSides>> = [];
  for (const x of ra) {
    const y = rb.find((r) => r.type === x.type);
    if (!y || !ENDED.has(x.status) || !ENDED.has(y.status)) continue;
    const side = async (r: RoundRow) => ({
      status: r.status, score: r.score === null ? null : Number(r.score),
      slices: breakdownFor(r.type, (await loadQuestions(r.id)).filter((q) => q.a_submitted_at).map(toLite)),
    });
    const [sa, sb] = [await side(x), await side(y)];
    rounds.push({ type: x.type, a: sa, b: sb, ...compareSides(sa, sb) });
  }
  if (rounds.length === 0) throw new AppError('VALIDATION_ERROR', 'Pick two interviews that include the same finished round.');
  const info = (s: SessionRow) => ({ id: s.id, role: s.role, difficulty: s.difficulty, createdAt: s.created_at, overallScore: s.overall_score === null ? null : Number(s.overall_score) });
  return { a: info(a), b: info(b), rounds };
}

