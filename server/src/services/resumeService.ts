import { pool, withTransaction } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { dedupeSkills } from '../data/technologies.js';
import { extractResume, type PrivateContact, type ResumeProject } from './extractionService.js';
import { recordActivity } from './activityService.js';

export type ResumeRow = {
  id: string;
  user_id: string;
  source: 'uploaded' | 'built';
  label: string;
  original_filename: string | null;
  status: 'processing' | 'ready' | 'failed';
  skills: string[];
  projects: ResumeProject[];
  private_contact: PrivateContact | null;
  extraction_confidence: string | null;
  confirmed_at: Date | null;
  deleted_at: Date | null;
  is_tailored: boolean;
  created_at: Date;
};

export const NO_RESUME_MESSAGE = 'Please upload your resume first.';

export function toResumeDto(r: ResumeRow, latestId: string | null) {
  return {
    id: r.id,
    source: r.source,
    label: r.label,
    originalFilename: r.original_filename,
    status: r.status,
    skills: r.skills,
    projects: r.projects,
    skillsCount: r.skills.length,
    projectsCount: r.projects.length,
    extractionConfidence: r.extraction_confidence,
    confirmed: r.confirmed_at !== null,
    createdAt: r.created_at,
    isLatest: r.id === latestId,
    hasFile: r.source === 'uploaded',
    isTailored: r.is_tailored,
  };
}

/**
 * "Latest resume" (PRD 11.5): the most recent resume that is ready, not deleted and
 * reviewed by the user. Every AI feature uses it automatically.
 */
export async function getLatestResume(userId: string): Promise<ResumeRow | null> {
  const { rows } = await pool.query<ResumeRow>(
    `SELECT * FROM resumes WHERE user_id=$1 AND status='ready' AND deleted_at IS NULL AND confirmed_at IS NOT NULL AND NOT is_tailored
     ORDER BY confirmed_at DESC, created_at DESC LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function requireLatestResume(userId: string): Promise<ResumeRow> {
  const r = await getLatestResume(userId);
  if (!r) throw new AppError('NO_RESUME', NO_RESUME_MESSAGE);
  return r;
}

/** Only skills and projects ever reach AI. Redaction is applied again inside the AI client. */
export function aiResumeContext(r: Pick<ResumeRow, 'skills' | 'projects'>) {
  return {
    skills: r.skills,
    projects: r.projects.map((p) => ({ title: p.title, techStack: p.tech_stack, description: p.description })),
  };
}

export const resumeHasContent = (r: Pick<ResumeRow, 'skills' | 'projects'>) => r.skills.length > 0 || r.projects.length > 0;

/** Small snapshot saved with history rows so they still display after the resume is deleted. */
export const resumeSnapshot = (r: Pick<ResumeRow, 'skills' | 'projects'>) => ({
  skills: r.skills,
  projectTitles: r.projects.map((p) => p.title),
  projects: r.projects.map((p) => ({ title: p.title, tech_stack: p.tech_stack })),
});

export async function createFromUpload(userId: string, file: { originalname: string; buffer: Buffer }) {
  const result = await extractResume(file.buffer);
  const label = file.originalname.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').slice(0, 120);
  const id = await withTransaction(async (c) => {
    const ins = await c.query<{ id: string }>(
      `INSERT INTO resumes (user_id, source, label, original_filename, status, skills, projects, private_contact, extraction_confidence)
       VALUES ($1,'uploaded',$2,$2,'ready',$3,$4,$5,$6) RETURNING id`,
      [userId, label, JSON.stringify(result.skills), JSON.stringify(result.projects), JSON.stringify(result.contact), result.confidence],
    );
    const resumeId = ins.rows[0]!.id;
    await c.query('INSERT INTO resume_files (resume_id, mime, size, data) VALUES ($1,$2,$3,$4)', [resumeId, 'application/pdf', file.buffer.length, file.buffer]);
    return resumeId;
  });
  return { resume: await getResumeDto(userId, id), foundNothing: result.skills.length === 0 && result.projects.length === 0 };
}

async function getRow(userId: string, id: string): Promise<ResumeRow> {
  const { rows } = await pool.query<ResumeRow>('SELECT * FROM resumes WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL', [id, userId]);
  if (!rows[0]) throw notFound('Resume not found.');
  return rows[0];
}

export async function getResumeDto(userId: string, id: string) {
  const [row, latest] = await Promise.all([getRow(userId, id), getLatestResume(userId)]);
  return toResumeDto(row, latest?.id ?? null);
}

export async function listResumes(userId: string) {
  const [{ rows }, latest] = await Promise.all([
    pool.query<ResumeRow>("SELECT * FROM resumes WHERE user_id=$1 AND deleted_at IS NULL AND status='ready' ORDER BY created_at DESC", [userId]),
    getLatestResume(userId),
  ]);
  return rows.map((r) => toResumeDto(r, latest?.id ?? null));
}

const sameContent = (a: { skills: string[]; projects: ResumeProject[] }, b: { skills: string[]; projects: ResumeProject[] }) =>
  JSON.stringify(a) === JSON.stringify(b);

export async function updateResumeContent(userId: string, id: string, content: { skills: string[]; projects: ResumeProject[] }) {
  const row = await getRow(userId, id);
  const next = {
    skills: dedupeSkills(content.skills),
    projects: content.projects.map((p) => ({ ...p, tech_stack: dedupeSkills(p.tech_stack) })),
  };
  if (!sameContent(next, row)) {
    await pool.query('UPDATE resumes SET skills=$3, projects=$4 WHERE id=$1 AND user_id=$2', [id, userId, JSON.stringify(next.skills), JSON.stringify(next.projects)]);
    await recordActivity(userId, 'RESUME_UPDATED', `Updated resume information: ${row.label}`, { resumeId: id });
  }
  return getResumeDto(userId, id);
}

/**
 * Confirm after review (PRD 6.3 / 11.4). Optionally saves the edited content in the same step.
 * Returns whether this is the first confirmation, so the caller can generate role recommendations.
 */
export async function confirmResume(userId: string, id: string, content?: { skills?: string[]; projects?: ResumeProject[] }) {
  const row = await getRow(userId, id);
  if (content && (content.skills || content.projects)) {
    await updateResumeContent(userId, id, { skills: content.skills ?? row.skills, projects: content.projects ?? row.projects });
  }
  const first = row.confirmed_at === null;
  if (first) {
    await pool.query('UPDATE resumes SET confirmed_at = now() WHERE id=$1 AND user_id=$2', [id, userId]);
    await recordActivity(userId, 'RESUME_UPLOADED', `Uploaded resume: ${row.label}`, { resumeId: id });
  }
  return { resume: await getResumeDto(userId, id), firstConfirmation: first };
}

export async function getResumeFile(userId: string, id: string) {
  const row = await getRow(userId, id);
  const { rows } = await pool.query<{ mime: string; data: Buffer }>('SELECT mime, data FROM resume_files WHERE resume_id=$1', [id]);
  if (!rows[0]) throw notFound('This resume has no original file.');
  return { filename: row.original_filename ?? `${row.label}.pdf`, mime: rows[0].mime, data: rows[0].data };
}

/** Soft delete: history keeps its label and snapshot. The file and private contact details are removed. */
export async function deleteResume(userId: string, id: string) {
  const row = await getRow(userId, id);
  await withTransaction(async (c) => {
    await c.query('UPDATE resumes SET deleted_at = now(), private_contact = NULL WHERE id=$1 AND user_id=$2', [id, userId]);
    await c.query('DELETE FROM resume_files WHERE resume_id=$1', [id]);
  });
  await recordActivity(userId, 'RESUME_DELETED', `Deleted resume: ${row.label}`, { resumeId: id });
}
