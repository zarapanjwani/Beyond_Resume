import { z } from 'zod';
import { experienceText } from '../schemas/profile.js';
import { pool } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { generateJSON } from '../ai/client.js';
import {
  gapAnalysisSchema,
  projectsAiSchema,
  roadmapAiSchema,
  rolesTop5Schema,
  validateRoleSchema,
  type GapAnalysis,
  type ProjectIdea,
  type RoadmapAi,
  type RoleRec,
  type RoleValidation,
} from '../ai/schemas/career.js';
import { gapAnalysisPrompt, roadmapProjectsPrompt, roadmapPrompt, rolesTop5Prompt, validateRolePrompt } from '../ai/prompts/career.js';
import { aiResumeContext, getLatestResume, requireLatestResume, resumeHasContent, resumeSnapshot, type ResumeRow } from './resumeService.js';
import { getAiProfile } from './profileService.js';
import { recordActivity } from './activityService.js';
import { dedupeSkills, findTechnologies, skillKey } from '../data/technologies.js';
import { containsPhrase, similarity } from '../utils/text.js';

export const INVALID_ROLE_MESSAGE = 'Enter a valid job role.';
const TEN_MIN = 10 * 60_000;

/* ------------------------------------------------------------------ helpers */

/** Does the text mention at least one skill, project title or project technology of the resume? */
export function referencesResume(text: string, resume: { skills: string[]; projects: Array<{ title: string; tech_stack: string[] }> }): boolean {
  const terms = [...resume.skills, ...resume.projects.map((p) => p.title), ...resume.projects.flatMap((p) => p.tech_stack)];
  return terms.some((t) => t.length >= 2 && containsPhrase(text, t)) || findTechnologies(text).some((t) => terms.some((x) => skillKey(x) === skillKey(t)));
}

/** Set of comparable skill keys the candidate has (skills plus project technologies). */
export function candidateSkillKeys(resume: Pick<ResumeRow, 'skills' | 'projects'>): Set<string> {
  return new Set([...resume.skills, ...resume.projects.flatMap((p) => p.tech_stack)].map(skillKey));
}

const hasUrl = (s: string) => /https?:\/\/|www\.|\.(?:com|org|net|io)\b\//i.test(s);

/* ------------------------------------------------------------------ Top 5 roles */

/** Pure validation used as the semantic check for Top 5 (unit tested). */
export function validateRolesTop5(roles: RoleRec[], resume: Pick<ResumeRow, 'skills' | 'projects'>): string | null {
  if (roles.length !== 5) return 'There must be exactly 5 roles.';
  const seen = new Set<string>();
  for (const r of roles) {
    const k = r.role.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(k)) return `Role "${r.role}" is duplicated. All 5 roles must be different.`;
    seen.add(k);
  }
  const mine = candidateSkillKeys(resume);
  for (const r of roles) {
    if (!referencesResume(r.match_reason, resume)) return `match_reason for "${r.role}" must mention a real skill or project title from the resume.`;
    const bad = r.matched_skills.filter((s) => !mine.has(skillKey(s)));
    if (bad.length) return `matched_skills for "${r.role}" contain items not in the resume: ${bad.join(', ')}.`;
    if (r.matched_skills.length === 0) return `"${r.role}" needs at least one matched skill from the resume.`;
  }
  return null;
}

export async function generateRecommendations(userId: string, email: string, name: string) {
  const resume = await requireLatestResume(userId);
  if (!resumeHasContent(resume)) throw new AppError('VALIDATION_ERROR', 'Add skills or projects to your resume first.');
  const profile = await getAiProfile(userId);

  const { data } = await generateJSON({
    task: 'rolesTop5',
    system: rolesTop5Prompt.system,
    outputShape: rolesTop5Prompt.outputShape,
    data: { resume: aiResumeContext(resume), education: { degree: profile.degree, field: profile.fieldOfStudy, graduationYear: profile.graduationYear }, experienceLevel: experienceText(profile.experienceLevel) },
    schema: rolesTop5Schema,
    semanticCheck: (v) => validateRolesTop5(v.roles, resume),
    redaction: { name, email },
    cacheTtlMs: TEN_MIN,
    maxOutputTokens: 2500,
  });

  const roles = data.roles.map((r) => ({ ...r, matched_skills: dedupeSkills(r.matched_skills), missing_core_skills: dedupeSkills(r.missing_core_skills) }));
  const { rows } = await pool.query<{ id: string; created_at: Date }>(
    'INSERT INTO career_recommendations (user_id, resume_id, resume_label, roles) VALUES ($1,$2,$3,$4) RETURNING id, created_at',
    [userId, resume.id, resume.label, JSON.stringify(roles)],
  );
  await recordActivity(userId, 'ROLES_GENERATED', `Generated top 5 career roles for ${resume.label}`, { resumeId: resume.id });
  return { id: rows[0]!.id, roles, resumeLabel: resume.label, createdAt: rows[0]!.created_at };
}

export async function getLatestRecommendations(userId: string) {
  const resume = await getLatestResume(userId);
  if (!resume) return { resume: null, recommendation: null };
  const { rows } = await pool.query<{ id: string; roles: RoleRec[]; resume_label: string; created_at: Date }>(
    'SELECT id, roles, resume_label, created_at FROM career_recommendations WHERE user_id=$1 AND resume_id=$2 ORDER BY created_at DESC LIMIT 1',
    [userId, resume.id],
  );
  const r = rows[0];
  return {
    resume: { id: resume.id, label: resume.label },
    recommendation: r ? { id: r.id, roles: r.roles, resumeLabel: r.resume_label, createdAt: r.created_at } : null,
  };
}

/* ------------------------------------------------------------------ custom role validation */

const BLOCKLIST = new Set(['asdf', 'asdfgh', 'qwerty', 'test', 'testing', 'xyz', 'abc', 'none', 'na', 'n a', 'idk', 'lorem', 'ipsum', 'hello', 'hi', 'job', 'work', 'anything', 'nothing', 'random', 'something', 'role', 'any', 'yes', 'no', 'ok']);

/** Cheap code check before any AI call (PRD 13.2). Returns an error message or null. */
export function rolePreCheck(input: string): string | null {
  const t = input.replace(/\s+/g, ' ').trim();
  if (t.length < 2 || t.length > 60) return INVALID_ROLE_MESSAGE;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  const nonSpace = t.replace(/\s/g, '').length;
  if (letters < 2 || letters / nonSpace < 0.7) return INVALID_ROLE_MESSAGE;
  if (/(.)\1{3,}/.test(t.toLowerCase())) return INVALID_ROLE_MESSAGE;
  if (BLOCKLIST.has(t.toLowerCase().replace(/[^a-z ]/g, '').trim())) return INVALID_ROLE_MESSAGE;
  return null;
}

export type RoleCheckResult =
  | { valid: true; verified: true; normalizedRole: string; category: 'technical' | 'non_technical'; message: null }
  | { valid: false; verified: boolean; normalizedRole: null; category: null; message: string };

const roleKey = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export async function validateRole(userId: string, email: string, name: string, input: string): Promise<RoleCheckResult> {
  const pre = rolePreCheck(input);
  if (pre) return { valid: false, verified: true, normalizedRole: null, category: null, message: pre };
  const clean = input.replace(/\s+/g, ' ').trim();
  const key = roleKey(clean);

  // Cache: a previous verified answer for the same text (any user), valid for 30 days.
  const cached = await pool.query<{ result: RoleValidation }>(
    "SELECT result FROM custom_role_checks WHERE input_key=$1 AND created_at > now() - interval '30 days' ORDER BY created_at DESC LIMIT 1",
    [key],
  );
  let verdict: RoleValidation | undefined = cached.rows[0]?.result;

  if (!verdict) {
    try {
      const { data } = await generateJSON({
        task: 'validateRole',
        system: validateRolePrompt.system,
        outputShape: validateRolePrompt.outputShape,
        data: { role: clean },
        schema: validateRoleSchema,
        semanticCheck: (v) => (v.is_valid_career_role && (v.normalized_role.length < 2 || v.normalized_role.length > 60) ? 'normalized_role must be 2-60 characters when valid.' : null),
        redaction: { name, email },
        cacheTtlMs: TEN_MIN,
        maxOutputTokens: 300,
      });
      verdict = data;
      await pool.query('INSERT INTO custom_role_checks (user_id, input, input_key, result) VALUES ($1,$2,$3,$4)', [userId, clean, key, JSON.stringify(data)]);
    } catch (err) {
      if (!(err instanceof AppError) || (err.code !== 'AI_UNAVAILABLE' && err.code !== 'AI_INVALID_OUTPUT')) throw err;
      return {
        valid: false,
        verified: false,
        normalizedRole: null,
        category: null,
        message: 'Please try again in a moment.',
      };
    }
  }
  if (!verdict.is_valid_career_role) return { valid: false, verified: true, normalizedRole: null, category: null, message: INVALID_ROLE_MESSAGE };
  return { valid: true, verified: true, normalizedRole: verdict.normalized_role, category: verdict.category, message: null };
}

/** Look up a previously verified custom role (used when selecting it as the target role). */
async function findVerifiedRole(normalizedRole: string): Promise<RoleValidation | null> {
  const { rows } = await pool.query<{ result: RoleValidation }>(
    `SELECT result FROM custom_role_checks WHERE lower(result->>'normalized_role') = $1 AND (result->>'is_valid_career_role')::boolean = true
     ORDER BY created_at DESC LIMIT 1`,
    [roleKey(normalizedRole)],
  );
  return rows[0]?.result ?? null;
}

/* ------------------------------------------------------------------ target role */

export async function setTargetRole(userId: string, role: string, custom: boolean) {
  const clean = role.replace(/\s+/g, ' ').trim();
  let finalRole = clean;
  if (custom) {
    const v = await findVerifiedRole(clean);
    if (!v) throw new AppError('VALIDATION_ERROR', 'Enter a valid job role.', { fields: { role: 'Enter a valid job role.' } });
    finalRole = v.normalized_role;
  } else {
    const latest = await getLatestRecommendations(userId);
    const match = latest.recommendation?.roles.find((r) => roleKey(r.role) === roleKey(clean));
    if (!match) throw new AppError('VALIDATION_ERROR', 'Pick a suggested role or check a custom one.', { fields: { role: 'Not in your recommendations.' } });
    finalRole = match.role;
  }
  await pool.query('UPDATE users SET target_role=$2, role_chosen_at=now() WHERE id=$1', [userId, finalRole]);
  await recordActivity(userId, 'ROLE_SELECTED', `Selected target role: ${finalRole}`, { role: finalRole, custom });
  return { targetRole: finalRole };
}

/* ------------------------------------------------------------------ gap analysis, roadmap, projects */

export function validateGap(g: GapAnalysis, resume: Pick<ResumeRow, 'skills' | 'projects'>): string | null {
  const mine = candidateSkillKeys(resume);
  const bad = g.matched_skills.filter((s) => !mine.has(skillKey(s)));
  if (bad.length) return `matched_skills must be copied from the candidate's skills. Not found: ${bad.join(', ')}.`;
  const matched = new Set(g.matched_skills.map(skillKey));
  const overlap = g.missing_skills.filter((s) => matched.has(skillKey(s)));
  if (overlap.length) return `missing_skills must not contain skills the candidate already has: ${overlap.join(', ')}.`;
  return null;
}

export function validateRoadmap(r: RoadmapAi, missing: string[]): string | null {
  const text = JSON.stringify(r);
  if (hasUrl(text)) return 'Do not include URLs or links anywhere.';
  const orders = r.phases.map((p) => p.order);
  if (orders.some((o, i) => o !== i + 1)) return 'Phase "order" values must be 1, 2, 3 ... in sequence.';
  const targets = new Set([...missing, ...r.requiredTechnologies].map(skillKey));
  for (const p of r.phases) {
    const ok = p.skillsToLearn.some((s) => targets.has(skillKey(s)) || [...targets].some((t) => t.length > 2 && containsPhrase(s, t)));
    if (!ok) return `Phase ${p.order} ("${p.title}") must include at least one missing or required skill in skillsToLearn.`;
  }
  return null;
}

export function validateProjects(projects: ProjectIdea[], missing: string[], phaseOrders: number[], existingTitles: string[]): string | null {
  if (hasUrl(JSON.stringify(projects))) return 'Do not include URLs or links.';
  const missingKeys = missing.map(skillKey);
  const titles: string[] = [];
  for (const p of projects) {
    if (!phaseOrders.includes(p.linkedPhase)) return `Project "${p.title}": linkedPhase must be one of ${phaseOrders.join(', ')}.`;
    const gains = p.skillsGained.some((s) => missingKeys.includes(skillKey(s)) || missingKeys.some((m) => m.length > 2 && containsPhrase(s, m)));
    if (!gains) return `Project "${p.title}": skillsGained must include at least one of the candidate's missing skills (${missing.slice(0, 8).join(', ')}).`;
    if (existingTitles.some((t) => similarity(t, p.title) > 0.6)) return `Project "${p.title}" is too similar to one of the candidate's existing projects. Suggest a different project.`;
    if (titles.some((t) => similarity(t, p.title) > 0.7)) return `Project "${p.title}" duplicates another suggestion.`;
    titles.push(p.title);
  }
  return null;
}

export async function createRoadmap(userId: string, email: string, name: string, roleInput: string) {
  const resume = await requireLatestResume(userId);
  if (!resumeHasContent(resume)) throw new AppError('VALIDATION_ERROR', 'Add skills or projects to your resume first.');

  // Roles from the user's own Top 5 or current target were already checked; anything else is validated first.
  const latest = await getLatestRecommendations(userId);
  const trusted = latest.recommendation?.roles.find((r) => roleKey(r.role) === roleKey(roleInput));
  const profile = await getAiProfile(userId);
  let role = roleInput.replace(/\s+/g, ' ').trim();
  if (trusted) role = trusted.role;
  else if (profile.targetRole && roleKey(profile.targetRole) === roleKey(role)) role = profile.targetRole;
  else {
    const check = await validateRole(userId, email, name, role);
    if (!check.valid) throw new AppError('VALIDATION_ERROR', check.message, { fields: { role: check.message } });
    role = check.normalizedRole;
  }

  const redaction = { name, email };
  const ctx = aiResumeContext(resume);
  const level = experienceText(profile.experienceLevel);

  const gapRes = await generateJSON({
    task: 'gapAnalysis',
    system: gapAnalysisPrompt.system,
    outputShape: gapAnalysisPrompt.outputShape,
    data: { targetRole: role, resume: ctx, experienceLevel: level },
    schema: gapAnalysisSchema,
    semanticCheck: (g) => validateGap(g, resume),
    redaction,
    cacheTtlMs: TEN_MIN,
    maxOutputTokens: 1500,
  });
  const gap: GapAnalysis = {
    ...gapRes.data,
    matched_skills: dedupeSkills(gapRes.data.matched_skills),
    missing_skills: dedupeSkills(gapRes.data.missing_skills),
  };

  const roadmapRes = await generateJSON({
    task: 'roadmap',
    system: roadmapPrompt.system,
    outputShape: roadmapPrompt.outputShape,
    data: { targetRole: role, experienceLevel: level, currentSkills: gap.matched_skills, missingSkills: gap.missing_skills, readiness: gap.readiness_level, existingProjects: ctx.projects.map((p) => p.title) },
    schema: roadmapAiSchema,
    semanticCheck: (r) => validateRoadmap(r, gap.missing_skills),
    redaction,
    maxOutputTokens: 9000,
  });
  const phases = roadmapRes.data.phases;
  const roadmap = {
    summary: roadmapRes.data.summary,
    readinessLevel: gap.readiness_level,
    currentSkills: gap.matched_skills,
    missingSkills: gap.missing_skills,
    requiredTechnologies: dedupeSkills(roadmapRes.data.requiredTechnologies),
    phases,
    estimatedTotalWeeks: phases.reduce((n, p) => n + p.durationWeeks, 0),
    jobReadyChecklist: roadmapRes.data.jobReadyChecklist,
  };

  const projectsRes = await generateJSON({
    task: 'roadmapProjects',
    system: roadmapProjectsPrompt.system,
    outputShape: roadmapProjectsPrompt.outputShape,
    data: { targetRole: role, missingSkills: gap.missing_skills, phases: phases.map((p) => ({ order: p.order, title: p.title })), existingProjectTitles: ctx.projects.map((p) => p.title) },
    schema: projectsAiSchema,
    semanticCheck: (v) => validateProjects(v.projects, gap.missing_skills, phases.map((p) => p.order), ctx.projects.map((p) => p.title)),
    redaction,
    maxOutputTokens: 5000,
  });

  const snapshot = resumeSnapshot(resume);
  const saved = await pool.query<{ id: string; created_at: Date }>(
    `WITH g AS (
       INSERT INTO gap_analyses (user_id, resume_id, resume_label, resume_snapshot, role, result) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id
     )
     INSERT INTO roadmaps (user_id, resume_id, resume_label, resume_snapshot, role, gap_analysis_id, roadmap, projects)
     SELECT $1,$2,$3,$4,$5, g.id, $7, $8 FROM g RETURNING id, created_at`,
    [userId, resume.id, resume.label, JSON.stringify(snapshot), role, JSON.stringify(gap), JSON.stringify(roadmap), JSON.stringify(projectsRes.data.projects)],
  );
  await recordActivity(userId, 'ROADMAP_CREATED', `Created a roadmap for ${role}`, { roadmapId: saved.rows[0]!.id, role });
  return getRoadmap(userId, saved.rows[0]!.id);
}

type RoadmapRow = { id: string; role: string; resume_label: string; roadmap: Record<string, unknown>; projects: ProjectIdea[]; progress: { done?: string[]; custom?: Array<{ id: string; text: string }> } | null; created_at: Date };

const roadmapDto = (r: RoadmapRow) => ({ id: r.id, role: r.role, resumeLabel: r.resume_label, createdAt: r.created_at, roadmap: r.roadmap, projects: r.projects, progress: { done: r.progress?.done ?? [] }, custom: r.progress?.custom ?? [] });

export async function getRoadmap(userId: string, id: string) {
  const { rows } = await pool.query<RoadmapRow>('SELECT id, role, resume_label, roadmap, projects, progress, created_at FROM roadmaps WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!rows[0]) throw notFound('Roadmap not found.');
  return roadmapDto(rows[0]);
}

export async function listRoadmaps(userId: string, page: number, limit: number) {
  const total = await pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM roadmaps WHERE user_id=$1', [userId]);
  const { rows } = await pool.query<{ id: string; role: string; resume_label: string; created_at: Date; phases: number; weeks: number; readiness: string }>(
    `SELECT id, role, resume_label, created_at,
            jsonb_array_length(roadmap->'phases')::int AS phases,
            COALESCE((roadmap->>'estimatedTotalWeeks')::int, 0) AS weeks,
            roadmap->>'readinessLevel' AS readiness
       FROM roadmaps WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [userId, limit, (page - 1) * limit],
  );
  return {
    total: total.rows[0]!.n,
    page,
    limit,
    items: rows.map((r) => ({ id: r.id, role: r.role, resumeLabel: r.resume_label, createdAt: r.created_at, phases: r.phases, estimatedTotalWeeks: r.weeks, readinessLevel: r.readiness })),
  };
}

/** History tab (PRD 13.5): role selections, roadmaps and JD analyses in one response. */
export async function getCareerHistory(userId: string) {
  const [selections, roadmaps, jd] = await Promise.all([
    pool.query<{ id: string; meta: { role?: string; custom?: boolean }; created_at: Date }>("SELECT id, meta, created_at FROM activities WHERE user_id=$1 AND type='ROLE_SELECTED' ORDER BY created_at DESC LIMIT 30", [userId]),
    pool.query<{ id: string; role: string; resume_label: string; created_at: Date; projects: number }>(
      "SELECT id, role, resume_label, created_at, jsonb_array_length(projects)::int AS projects FROM roadmaps WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50",
      [userId],
    ),
    pool.query<{ id: string; jd_title: string | null; match_score: number | null; resume_label: string; created_at: Date }>(
      "SELECT id, jd_title, match_score, resume_label, created_at FROM jd_matches WHERE user_id=$1 AND status='completed' ORDER BY created_at DESC LIMIT 50",
      [userId],
    ),
  ]);
  return {
    roleSelections: selections.rows.map((r) => ({ id: r.id, role: r.meta.role ?? '', custom: Boolean(r.meta.custom), createdAt: r.created_at })),
    roadmaps: roadmaps.rows.map((r) => ({ id: r.id, role: r.role, resumeLabel: r.resume_label, createdAt: r.created_at, projectsCount: r.projects })),
    jdAnalyses: jd.rows.map((r) => ({ id: r.id, jobTitle: r.jd_title, score: r.match_score, resumeLabel: r.resume_label, createdAt: r.created_at })),
  };
}

/* ------------------------------------------------------------------ level progress */

type PhaseLike = { order: number; practiceTasks?: string[] };

/** Keys a level needs ticked to be complete. Old roadmaps without practice tasks use one key for the whole level. */
export function phaseKeys(p: PhaseLike): string[] {
  const n = p.practiceTasks?.length ?? 0;
  return n === 0 ? [`p${p.order}`] : Array.from({ length: n }, (_, i) => `p${p.order}t${i}`);
}

/** The first level is open. A level opens when every earlier level is complete. The final checklist opens after the last level. */
export function unlockState(phases: PhaseLike[], done: ReadonlySet<string>) {
  let open = true;
  const levels = phases.map((p) => {
    const keys = phaseKeys(p);
    const complete = keys.every((k) => done.has(k));
    const state = { order: p.order, unlocked: open, complete: open && complete };
    open = open && complete;
    return state;
  });
  return { levels, checklistUnlocked: open };
}

export function keyAllowed(key: string, phases: PhaseLike[], checklistLength: number, done: ReadonlySet<string>): string | null {
  const st = unlockState(phases, done);
  const c = /^c(\d{1,2})$/.exec(key);
  if (c) {
    if (Number(c[1]) >= checklistLength) return 'Unknown item.';
    return st.checklistUnlocked ? null : 'Finish all levels first.';
  }
  const m = /^p(\d{1,2})(?:t(\d{1,2}))?$/.exec(key);
  const phase = m ? phases.find((p) => p.order === Number(m[1])) : undefined;
  if (!m || !phase || !phaseKeys(phase).includes(key)) return 'Unknown item.';
  const lvl = st.levels.find((l) => l.order === phase.order);
  return lvl?.unlocked ? null : 'Finish the earlier level first.';
}

export const progressSchema = z.object({ key: z.string().regex(/^(?:p\d{1,2}(?:t\d{1,2})?|c\d{1,2}|g[0-9a-z]{4,12})$/, 'Invalid item.'), done: z.boolean() });

/** A goal the user wrote themselves. Stored next to the progress, so no new table is needed. */
export const customGoalSchema = z.object({ text: z.string().trim().min(3, 'Write a short goal.').max(120, 'Keep it under 120 characters.') });
export type CustomGoal = { id: string; text: string };

export async function addCustomGoal(userId: string, id: string, text: string) {
  const cur = await getRoadmap(userId, id);
  const goals = [...cur.custom];
  if (goals.length >= 20) throw new AppError('VALIDATION_ERROR', 'You can keep up to 20 goals.');
  goals.push({ id: `g${Math.random().toString(36).slice(2, 10)}`, text });
  await pool.query('UPDATE roadmaps SET progress = jsonb_set(progress, \'{custom}\', $3::jsonb, true) WHERE id=$1 AND user_id=$2', [id, userId, JSON.stringify(goals)]);
  return { custom: goals };
}

export async function removeCustomGoal(userId: string, id: string, goalId: string) {
  const cur = await getRoadmap(userId, id);
  const goals = cur.custom.filter((g) => g.id !== goalId);
  const done = cur.progress.done.filter((k) => k !== goalId);
  await pool.query('UPDATE roadmaps SET progress=$3 WHERE id=$1 AND user_id=$2', [id, userId, JSON.stringify({ done, custom: goals })]);
  return { custom: goals, done };
}

export async function setRoadmapProgress(userId: string, id: string, key: string, doneNow: boolean) {
  const cur = await getRoadmap(userId, id);
  const rm = cur.roadmap as { phases?: PhaseLike[]; jobReadyChecklist?: string[] };
  const done = new Set(cur.progress.done);
  if (doneNow) {
    // A goal the user added themselves is never locked behind a level.
    if (key.startsWith('g')) {
      if (!cur.custom.some((g) => g.id === key)) throw new AppError('VALIDATION_ERROR', 'Unknown item.');
    } else {
      const why = keyAllowed(key, rm.phases ?? [], rm.jobReadyChecklist?.length ?? 0, done);
      if (why) throw new AppError('VALIDATION_ERROR', why);
    }
    done.add(key);
  } else done.delete(key);
  await pool.query('UPDATE roadmaps SET progress=$3 WHERE id=$1 AND user_id=$2', [id, userId, JSON.stringify({ done: [...done], custom: cur.custom })]);
  return { done: [...done] };
}
