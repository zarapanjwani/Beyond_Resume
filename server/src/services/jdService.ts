import { pool } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { generateJSON } from '../ai/client.js';
import { jdAnalysisSchema, jdExtractSchema, type JdAnalysis, type JdExtract } from '../ai/schemas/jd.js';
import { jdAnalysisPrompt, jdExtractPrompt } from '../ai/prompts/jd.js';
import { CREDIT_COSTS } from '../config/credits.js';
import { assertCanAfford, chargeCredits } from './creditsService.js';
import { refundAndWrap } from './refundHelper.js';
import { aiResumeContext, requireLatestResume, resumeSnapshot, type ResumeRow } from './resumeService.js';
import { recordActivity } from './activityService.js';
import { dedupeSkills, skillKey } from '../data/technologies.js';
import { containsPhrase } from '../utils/text.js';
import { referencesResume, candidateSkillKeys } from './careerService.js';
import { readPdf, MIN_TEXT_CHARS, SCANNED_PDF_MESSAGE } from '../utils/pdfReader.js';
import { jdReportHtml } from '../templates/report/jdReport.js';
import { renderPdf } from './pdfService.js';

export const JD_MIN_CHARS = 100;
export const JD_MAX_CHARS = 15_000;
export const JD_CONFLICT_MESSAGE = 'Please use either pasted text or a PDF, not both.';

/** Pure rule (unit tested): exactly one input method must be used (PRD 14.1). */
export function resolveJdInput(input: { jdText?: unknown; hasFile: boolean }): 'text' | 'pdf' {
  const hasText = typeof input.jdText === 'string' && input.jdText.trim().length > 0;
  if (hasText && input.hasFile) throw new AppError('JD_INPUT_CONFLICT', JD_CONFLICT_MESSAGE);
  if (!hasText && !input.hasFile) throw new AppError('VALIDATION_ERROR', 'Paste the job description or upload it as a PDF.', { fields: { jdText: 'Paste the job description or upload it as a PDF.' } });
  return hasText ? 'text' : 'pdf';
}

export type ScoreResult = {
  score: number | null;
  matched: string[];
  missing: string[];
  matchedRequired: string[];
  missingRequired: string[];
  matchedPreferred: string[];
  missingPreferred: string[];
  requiredPct: number | null;
  preferredPct: number | null;
};

/**
 * The match score is computed by code, not by AI (PRD 14.2): required skills 70%, preferred 30%.
 * If only one group exists it carries the full weight.
 */
export function computeMatch(jd: Pick<JdExtract, 'requiredSkills' | 'preferredSkills'>, resume: Pick<ResumeRow, 'skills' | 'projects'>): ScoreResult {
  const mine = candidateSkillKeys(resume);
  const mineList = [...mine].filter((k) => k.length >= 3);
  const has = (skill: string) => {
    if (mine.has(skillKey(skill))) return true;
    // A multi-word JD item such as "experience with Node.js and Express" counts if it clearly names a resume skill.
    return skill.trim().split(/\s+/).length > 2 && mineList.some((k) => containsPhrase(skill, k));
  };
  const required = dedupeSkills(jd.requiredSkills);
  const requiredKeys = new Set(required.map(skillKey));
  const preferred = dedupeSkills(jd.preferredSkills).filter((s) => !requiredKeys.has(skillKey(s)));

  const matchedRequired = required.filter(has);
  const missingRequired = required.filter((s) => !has(s));
  const matchedPreferred = preferred.filter(has);
  const missingPreferred = preferred.filter((s) => !has(s));

  const requiredRatio = required.length ? matchedRequired.length / required.length : null;
  const preferredRatio = preferred.length ? matchedPreferred.length / preferred.length : null;
  let score: number | null = null;
  if (requiredRatio !== null && preferredRatio !== null) score = 0.7 * requiredRatio + 0.3 * preferredRatio;
  else if (requiredRatio !== null) score = requiredRatio;
  else if (preferredRatio !== null) score = preferredRatio;

  return {
    score: score === null ? null : Math.round(score * 100),
    matched: [...matchedRequired, ...matchedPreferred],
    missing: [...missingRequired, ...missingPreferred],
    matchedRequired,
    missingRequired,
    matchedPreferred,
    missingPreferred,
    requiredPct: requiredRatio === null ? null : Math.round(requiredRatio * 100),
    preferredPct: preferredRatio === null ? null : Math.round(preferredRatio * 100),
  };
}

export function validateAnalysis(a: JdAnalysis, resume: Pick<ResumeRow, 'skills' | 'projects'>, matchedCount: number): string | null {
  for (const s of a.strengths) {
    if (!referencesResume(s, resume)) return `Strength "${s.slice(0, 60)}" must reference a real skill or project from the resume.`;
  }
  if (matchedCount > 0 && a.strengths.length === 0) return 'The candidate matches some skills, so list at least one strength that references the resume.';
  return null;
}

export type JdResult = ScoreResult & {
  jobTitle: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  experienceRequired: string;
  strengths: string[];
  skillGaps: Array<{ skill: string; why: string }>;
  improvementAreas: string[];
  resumeSuggestions: string[];
  summary: string;
};

async function readJdText(input: { jdText?: string; file?: { buffer: Buffer } }, type: 'text' | 'pdf'): Promise<string> {
  let text: string;
  if (type === 'text') text = (input.jdText ?? '').trim();
  else {
    const pdf = await readPdf(input.file!.buffer);
    text = pdf.text.replace(/[ \t]+/g, ' ').trim();
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) throw new AppError('FILE_INVALID', SCANNED_PDF_MESSAGE);
  }
  if (text.length < JD_MIN_CHARS) throw new AppError('VALIDATION_ERROR', `The job description is too short. Please add at least ${JD_MIN_CHARS} characters.`, { fields: { jdText: `At least ${JD_MIN_CHARS} characters.` } });
  if (text.length > JD_MAX_CHARS) throw new AppError('VALIDATION_ERROR', `The job description is too long. The limit is ${JD_MAX_CHARS.toLocaleString('en-IN')} characters.`, { fields: { jdText: 'Too long.' } });
  return text;
}

export async function createJdMatch(userId: string, email: string, name: string, input: { jdText?: string; file?: { buffer: Buffer } }) {
  const type = resolveJdInput({ jdText: input.jdText, hasFile: Boolean(input.file) });
  const resume = await requireLatestResume(userId);
  const jdText = await readJdText(input, type);
  await assertCanAfford(userId, CREDIT_COSTS.JD_MATCH);
  const redaction = { name, email };

  // Step 1 runs BEFORE charging, so users are never charged for input that is not a job description.
  const extracted = await generateJSON({
    task: 'jdExtract',
    system: jdExtractPrompt.system,
    outputShape: jdExtractPrompt.outputShape,
    data: { jobDescription: jdText },
    schema: jdExtractSchema,
    redaction,
    maxOutputTokens: 2000,
  });
  const jd = extracted.data;
  if (!jd.looks_like_jd) throw new AppError('VALIDATION_ERROR', 'This does not look like a job description.', { fields: { jdText: 'This does not look like a job description.' } });
  const match = computeMatch(jd, resume);
  if (match.score === null) throw new AppError('VALIDATION_ERROR', 'No skills found. Paste the full job description.', { fields: { jdText: 'No skills found.' } });

  const jobTitle = jd.jobTitle || 'Job description';
  const ins = await pool.query<{ id: string }>(
    `INSERT INTO jd_matches (user_id, resume_id, resume_label, resume_snapshot, input_type, jd_title, jd_text, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'pending') RETURNING id`,
    [userId, resume.id, resume.label, JSON.stringify(resumeSnapshot(resume)), type, jobTitle, jdText],
  );
  const id = ins.rows[0]!.id;

  let chargeTxId: string;
  try {
    chargeTxId = (await chargeCredits({ userId, action: 'JD_MATCH', idempotencyKey: `charge:JD_MATCH:${id}`, relatedType: 'jd_match', relatedId: id })).txId;
  } catch (err) {
    await pool.query('DELETE FROM jd_matches WHERE id=$1', [id]);
    throw err;
  }
  await pool.query('UPDATE jd_matches SET charge_tx_id=$2 WHERE id=$1', [id, chargeTxId]);

  try {
    const analysis = await generateJSON({
      task: 'jdAnalysis',
      system: jdAnalysisPrompt.system,
      outputShape: jdAnalysisPrompt.outputShape,
      data: {
        jobTitle,
        experienceRequired: jd.experienceRequired,
        responsibilities: jd.responsibilities,
        matchedSkills: match.matched,
        missingSkills: match.missing,
        score: match.score,
        resume: aiResumeContext(resume),
      },
      schema: jdAnalysisSchema,
      semanticCheck: (a) => validateAnalysis(a, resume, match.matched.length),
      redaction,
      maxOutputTokens: 2500,
    });
    const a = analysis.data;
    const missingKeys = new Set(match.missing.map(skillKey));
    const result: JdResult = {
      ...match,
      jobTitle,
      requiredSkills: dedupeSkills(jd.requiredSkills),
      preferredSkills: dedupeSkills(jd.preferredSkills),
      responsibilities: jd.responsibilities,
      experienceRequired: jd.experienceRequired,
      strengths: a.strengths,
      skillGaps: a.skillGaps.filter((g) => missingKeys.has(skillKey(g.skill))),
      improvementAreas: a.improvementAreas,
      resumeSuggestions: a.resumeSuggestions,
      summary: a.summary,
    };
    await pool.query("UPDATE jd_matches SET status='completed', match_score=$2, result=$3 WHERE id=$1", [id, match.score, JSON.stringify(result)]);
    await recordActivity(userId, 'JD_MATCH_DONE', `JD match for ${jobTitle}: ${match.score}%`, { jdMatchId: id, score: match.score });
    return getJdMatch(userId, id);
  } catch (err) {
    await pool.query("UPDATE jd_matches SET status='failed' WHERE id=$1", [id]);
    throw await refundAndWrap(chargeTxId, err);
  }
}

type JdRow = {
  id: string;
  resume_label: string;
  input_type: 'text' | 'pdf';
  jd_title: string | null;
  jd_text: string;
  match_score: number | null;
  result: JdResult | null;
  status: string;
  created_at: Date;
};

const dto = (r: JdRow) => ({
  id: r.id,
  jobTitle: r.jd_title,
  score: r.match_score,
  resumeLabel: r.resume_label,
  inputType: r.input_type,
  createdAt: r.created_at,
  jdText: r.jd_text,
  result: r.result,
});

export async function getJdMatch(userId: string, id: string) {
  const { rows } = await pool.query<JdRow>("SELECT * FROM jd_matches WHERE id=$1 AND user_id=$2 AND status='completed'", [id, userId]);
  if (!rows[0]) throw notFound('Analysis not found.');
  return dto(rows[0]);
}

export async function listJdMatches(userId: string, page: number, limit: number) {
  const total = await pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM jd_matches WHERE user_id=$1 AND status='completed'", [userId]);
  const { rows } = await pool.query<JdRow>("SELECT * FROM jd_matches WHERE user_id=$1 AND status='completed' ORDER BY created_at DESC LIMIT $2 OFFSET $3", [userId, limit, (page - 1) * limit]);
  return {
    total: total.rows[0]!.n,
    page,
    limit,
    items: rows.map((r) => ({ id: r.id, jobTitle: r.jd_title, score: r.match_score, resumeLabel: r.resume_label, inputType: r.input_type, createdAt: r.created_at })),
  };
}

export async function deleteJdMatch(userId: string, id: string) {
  const r = await pool.query('DELETE FROM jd_matches WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!r.rowCount) throw notFound('Analysis not found.');
}

export async function jdReportPdf(userId: string, id: string): Promise<{ pdf: Buffer; filename: string }> {
  const row = await getJdMatch(userId, id);
  const html = jdReportHtml({ jobTitle: row.jobTitle ?? 'Job description', resumeLabel: row.resumeLabel, score: row.score ?? 0, createdAt: row.createdAt, result: row.result! });
  return { pdf: await renderPdf(html, { margin: { top: '0', right: '0', bottom: '0', left: '0' } }), filename: `JD_Match_${(row.jobTitle ?? 'report').slice(0, 40)}.pdf` };
}
