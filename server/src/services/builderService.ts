import { pool, withTransaction } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { generateJSON } from '../ai/client.js';
import { resumePolishSchema, type ResumePolishOutput } from '../ai/schemas/resumePolish.js';
import { resumePolishPrompt } from '../ai/prompts/resumePolish.js';
import { CREDIT_COSTS } from '../config/credits.js';
import { assertCanAfford, chargeCredits } from './creditsService.js';
import { refundAndWrap } from './refundHelper.js';
import { recordActivity } from './activityService.js';
import { buildFactSource, findFabrications } from './fabricationCheck.js';
import { dedupeSkills } from '../data/technologies.js';
import { renderResumeHtml } from '../templates/resume/index.js';
import { TEMPLATE_LABELS } from '../templates/resume/index.js';
import { renderPdf } from './pdfService.js';
import { compactBuilderData, validateBuilderComplete, builderDataSchema, emptyBuilderData, type BuilderData, type TemplateName } from '../schemas/builder.js';
import { getResumeDto, requireLatestResume, type ResumeRow } from './resumeService.js';
import { skillKey } from '../data/technologies.js';

export const AI_BUILD_FAILED_MESSAGE = 'We could not build your resume with AI. Your 5 credits were refunded. You can try again or use the manual builder.';

export type AiResult = {
  summary: string;
  projects: Record<string, string>;
  experience: Record<string, string[]>;
  achievements: string[];
  keptOriginal: number;
  generatedAt: string;
};

type DraftRow = {
  id: string;
  mode: 'ai' | 'manual';
  data: BuilderData;
  ai_result: AiResult | null;
  ai_runs: number;
  step: number;
  template: TemplateName;
  status: 'draft' | 'generating' | 'ready' | 'finalized';
  resume_id: string | null;
  jd_match_id: string | null;
  updated_at: Date;
};

const toDto = (r: DraftRow) => ({
  id: r.id,
  mode: r.mode,
  data: builderDataSchema.parse(r.data ?? {}),
  aiResult: r.ai_result,
  aiRuns: r.ai_runs,
  step: r.step,
  template: r.template,
  status: r.status,
  resumeId: r.resume_id,
  forJob: r.jd_match_id !== null,
  updatedAt: r.updated_at,
});

async function getRow(userId: string, id: string): Promise<DraftRow> {
  const { rows } = await pool.query<DraftRow>('SELECT * FROM resume_builder_drafts WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!rows[0]) throw notFound('Draft not found.');
  return rows[0];
}

export async function createDraft(userId: string, mode: 'ai' | 'manual', user: { name: string; email: string }) {
  const data = emptyBuilderData();
  data.personal.fullName = user.name;
  data.personal.email = user.email;
  const { rows } = await pool.query<DraftRow>('INSERT INTO resume_builder_drafts (user_id, mode, data) VALUES ($1,$2,$3) RETURNING *', [userId, mode, JSON.stringify(data)]);
  return toDto(rows[0]!);
}

export async function getDraft(userId: string, id: string) {
  return toDto(await getRow(userId, id));
}

/** Unfinished drafts so the user can continue after a refresh or a later visit. */
export async function listOpenDrafts(userId: string) {
  const { rows } = await pool.query<DraftRow>("SELECT * FROM resume_builder_drafts WHERE user_id=$1 AND status <> 'finalized' ORDER BY updated_at DESC LIMIT 5", [userId]);
  return rows.map(toDto);
}

export async function updateDraft(userId: string, id: string, patch: { data?: BuilderData; step?: number; template?: TemplateName }) {
  const row = await getRow(userId, id);
  if (row.status === 'generating') throw new AppError('CONFLICT', 'Your resume is being generated. Please wait.');
  if (row.status === 'finalized') throw new AppError('CONFLICT', 'Already saved. Start a new draft to edit.');
  const { rows } = await pool.query<DraftRow>(
    `UPDATE resume_builder_drafts SET data=COALESCE($3,data), step=COALESCE($4,step), template=COALESCE($5,template)
     WHERE id=$1 AND user_id=$2 RETURNING *`,
    [id, userId, patch.data ? JSON.stringify(patch.data) : null, patch.step ?? null, patch.template ?? null],
  );
  return toDto(rows[0]!);
}

export const renderPreview = (data: BuilderData, template: TemplateName) => ({ html: renderResumeHtml(data, template) });

/* ---------------------------------------------------------------- AI generation */

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Organisation names are swapped for tokens before AI and swapped back afterwards. */
export function makePlaceholders(data: BuilderData) {
  const names: string[] = [];
  for (const e of data.experience) if (e.company && !names.includes(e.company)) names.push(e.company);
  for (const e of data.education) if (e.institution && !names.includes(e.institution)) names.push(e.institution);
  for (const c of data.certifications) if (c.issuer && !names.includes(c.issuer)) names.push(c.issuer);
  const map = new Map<string, string>(); // name -> token
  names.forEach((n, i) => map.set(n, `[ORG${i + 1}]`));
  const ordered = [...map.keys()].sort((a, b) => b.length - a.length);
  const to = (text: string) => ordered.reduce((t, n) => t.replace(new RegExp(escRe(n), 'gi'), map.get(n)!), text);
  const back = (text: string) => [...map.entries()].reduce((t, [n, tok]) => t.split(tok).join(n), text);
  return { to, back, tokens: [...map.values()] };
}

function buildAiInput(data: BuilderData, to: (s: string) => string) {
  return {
    education: data.education.map((e) => ({ degree: e.degree, field: to(e.field), graduationYear: e.endYear })),
    skills: data.skills.map((s) => ({ category: s.category, items: s.items })),
    projects: data.projects.map((p, index) => ({ index, title: to(p.title), techStack: p.techStack, description: to(p.description) })),
    experience: data.experience.map((e, index) => ({ index, role: to(e.role), organisation: to(e.company), bullets: e.bullets.map(to) })),
    achievements: data.achievements.map(to),
  };
}

type Evaluated = { accepted: AiResult; violations: string[]; acceptedCount: number };

/** Pure: apply the no-fabrication rules to the AI output and fall back to the user's own text where it fails. */
export function evaluatePolish(out: ResumePolishOutput, input: ReturnType<typeof buildAiInput>, facts: ReturnType<typeof buildFactSource>): Evaluated {
  const violations: string[] = [];
  let acceptedCount = 0;
  let kept = 0;

  let summary = out.summary;
  if (summary) {
    const v = findFabrications(summary, facts);
    if (v.length) {
      violations.push(`summary: ${v.join('; ')}`);
      summary = '';
    } else acceptedCount++;
  }

  const projects: Record<string, string> = {};
  const seenP = new Set<number>();
  for (const p of out.projects) {
    if (seenP.has(p.index) || !input.projects[p.index]) continue;
    seenP.add(p.index);
    const v = findFabrications(p.description, facts, { checkProperNouns: true });
    if (v.length || !p.description) {
      violations.push(`project ${p.index}: ${v.join('; ') || 'empty'}`);
      kept++;
    } else {
      projects[String(p.index)] = p.description;
      acceptedCount++;
    }
  }

  const experience: Record<string, string[]> = {};
  const seenE = new Set<number>();
  for (const e of out.experience) {
    const orig = input.experience[e.index];
    if (seenE.has(e.index) || !orig) continue;
    seenE.add(e.index);
    const tooMany = e.bullets.length > orig.bullets.length;
    const v = e.bullets.flatMap((b) => findFabrications(b, facts, { checkProperNouns: true }));
    if (tooMany || v.length || e.bullets.length === 0) {
      violations.push(`experience ${e.index}: ${tooMany ? 'more bullets than the original; ' : ''}${[...new Set(v)].join('; ')}`);
      kept++;
    } else {
      experience[String(e.index)] = e.bullets;
      acceptedCount++;
    }
  }

  let achievements: string[] = [];
  const origAch = input.achievements;
  if (origAch.length > 0) {
    if (out.achievements.length !== origAch.length) {
      violations.push('achievements: count must match the input');
      kept += origAch.length;
      achievements = origAch;
    } else {
      achievements = out.achievements.map((a, i) => {
        const v = findFabrications(a, facts, { checkProperNouns: true });
        if (v.length || !a) {
          violations.push(`achievement ${i}: ${v.join('; ') || 'empty'}`);
          kept++;
          return origAch[i]!;
        }
        acceptedCount++;
        return a;
      });
    }
  }
  return { accepted: { summary, projects, experience, achievements, keptOriginal: kept, generatedAt: new Date().toISOString() }, violations, acceptedCount };
}

export async function aiGenerate(userId: string, draftId: string, user: { name: string; email: string }) {
  const row = await getRow(userId, draftId);
  if (row.mode !== 'ai') throw new AppError('VALIDATION_ERROR', 'This draft was started with the manual builder.');
  if (row.status === 'finalized') throw new AppError('CONFLICT', 'This draft is already saved as a resume.');
  const data = compactBuilderData(builderDataSchema.parse(row.data));
  const fields = validateBuilderComplete(data);
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', Object.values(fields)[0]!, { fields });
  await assertCanAfford(userId, CREDIT_COSTS.RESUME_AI_BUILD);

  const reserved = await pool.query<{ ai_runs: number }>(
    "UPDATE resume_builder_drafts SET status='generating', ai_runs = ai_runs + 1 WHERE id=$1 AND user_id=$2 AND status <> 'generating' RETURNING ai_runs",
    [draftId, userId],
  );
  if (!reserved.rows[0]) throw new AppError('CONFLICT', 'Your resume is already being generated.');
  const run = reserved.rows[0].ai_runs;
  const restore = () => pool.query("UPDATE resume_builder_drafts SET status = CASE WHEN ai_result IS NULL THEN 'draft' ELSE 'ready' END WHERE id=$1", [draftId]);

  let chargeTxId: string;
  try {
    chargeTxId = (await chargeCredits({ userId, action: 'RESUME_AI_BUILD', idempotencyKey: `charge:RESUME_AI_BUILD:${draftId}:${run}`, relatedType: 'resume_builder_draft', relatedId: draftId })).txId;
  } catch (err) {
    await restore();
    throw err;
  }

  try {
    const ph = makePlaceholders(data);
    const input = buildAiInput(data, ph.to);
    const factText = [
      ...input.education.flatMap((e) => [e.degree, e.field, e.graduationYear]),
      ...input.skills.flatMap((s) => [s.category, ...s.items]),
      ...input.projects.flatMap((p) => [p.title, ...p.techStack, p.description]),
      ...input.experience.flatMap((e) => [e.role, e.organisation, ...e.bullets]),
      ...input.achievements,
    ];
    const facts = buildFactSource(factText, ph.tokens);
    const target = row.jd_match_id ? await loadTargetJob(userId, row.jd_match_id) : null;
    const aiData = target ? { ...input, targetJob: target } : input;
    const call = (strict: boolean, previous: string[]) =>
      generateJSON({
        task: 'resumePolish',
        system: [resumePolishPrompt.system, target ? resumePolishPrompt.tailorAddition : '', strict ? `${resumePolishPrompt.strictAddition}\nProblems found before:\n- ${previous.slice(0, 8).join('\n- ')}` : ''].filter(Boolean).join('\n\n'),
        outputShape: resumePolishPrompt.outputShape,
        data: aiData,
        schema: resumePolishSchema,
        redaction: { name: user.name, email: user.email },
        temperature: strict ? 0.1 : 0.3,
        maxOutputTokens: 4000,
      });

    let evaluated = evaluatePolish((await call(false, [])).data, input, facts);
    if (evaluated.violations.length) evaluated = evaluatePolish((await call(true, evaluated.violations)).data, input, facts);
    if (evaluated.acceptedCount === 0) throw new AppError('AI_INVALID_OUTPUT', 'We could not improve this draft. Please try again.');

    // Swap organisation tokens back to the real names.
    const a = evaluated.accepted;
    const restored: AiResult = {
      ...a,
      summary: ph.back(a.summary),
      projects: Object.fromEntries(Object.entries(a.projects).map(([k, v]) => [k, ph.back(v)])),
      experience: Object.fromEntries(Object.entries(a.experience).map(([k, v]) => [k, v.map(ph.back)])),
      achievements: a.achievements.map(ph.back),
    };
    // A restored text must never still contain a token.
    const leftover = JSON.stringify(restored).match(/\[ORG\d+\]/);
    if (leftover) throw new AppError('AI_INVALID_OUTPUT', 'We could not improve this draft. Please try again.');

    await pool.query("UPDATE resume_builder_drafts SET status='ready', ai_result=$2 WHERE id=$1", [draftId, JSON.stringify(restored)]);
    return getDraft(userId, draftId);
  } catch (err) {
    await restore();
    throw await refundAndWrap(chargeTxId, err, AI_BUILD_FAILED_MESSAGE);
  }
}

/* ---------------------------------------------------------------- finalize + PDF */

const flattenSkills = (d: BuilderData) => dedupeSkills(d.skills.flatMap((s) => s.items));

export async function finalizeDraft(userId: string, id: string, template?: TemplateName) {
  const row = await getRow(userId, id);
  if (row.status === 'finalized' && row.resume_id) return { resume: await getResumeDto(userId, row.resume_id), alreadyFinalized: true };
  if (row.status === 'generating') throw new AppError('CONFLICT', 'Your resume is being generated. Please wait.');
  const data = compactBuilderData(builderDataSchema.parse(row.data));
  const fields = validateBuilderComplete(data);
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', Object.values(fields)[0]!, { fields });

  const tailored = row.jd_match_id !== null;
  const jobTitle = tailored ? await loadJobTitle(userId, row.jd_match_id!) : '';
  const label = tailored ? `${data.personal.fullName} - Tailored${jobTitle ? `: ${jobTitle}` : ''}`.slice(0, 120) : `${data.personal.fullName} - Built Resume`;
  const projects = data.projects.map((p) => ({ title: p.title, tech_stack: dedupeSkills(p.techStack), description: p.description }));
  const contact = { name: data.personal.fullName, email: data.personal.email, phone: data.personal.phone, links: data.personal.links.map((l) => l.url).filter(Boolean) };

  const resumeId = await withTransaction(async (c) => {
    const ins = await c.query<{ id: string }>(
      `INSERT INTO resumes (user_id, source, label, status, skills, projects, private_contact, extraction_confidence, confirmed_at, is_tailored)
       VALUES ($1,'built',$2,'ready',$3,$4,$5,'high', now(), $6) RETURNING id`,
      [userId, label, JSON.stringify(flattenSkills(data)), JSON.stringify(projects), JSON.stringify(contact), tailored],
    );
    await c.query("UPDATE resume_builder_drafts SET status='finalized', resume_id=$2, template=COALESCE($3, template) WHERE id=$1", [id, ins.rows[0]!.id, template ?? null]);
    await recordActivity(userId, tailored ? 'RESUME_TAILORED' : 'RESUME_BUILT', `${tailored ? 'Tailored' : 'Built'} a resume: ${label}`, { resumeId: ins.rows[0]!.id, template: template ?? row.template }, c);
    return ins.rows[0]!.id;
  });
  return { resume: await getResumeDto(userId, resumeId), alreadyFinalized: false };
}

export async function draftPdf(userId: string, id: string, template?: TemplateName) {
  const row = await getRow(userId, id);
  const t = template ?? row.template;
  const data = builderDataSchema.parse(row.data);
  const pdf = await renderPdf(renderResumeHtml(data, t), { margin: { top: '0', right: '0', bottom: '0', left: '0' } });
  const safeName = (data.personal.fullName || 'Resume').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'Resume';
  return { pdf, filename: `${safeName}_Resume_${TEMPLATE_LABELS[t]}.pdf` };
}

/* ---------------------------------------------------------------- tailor for a job */

type JdFacts = { jobTitle: string; requiredSkills: string[]; preferredSkills: string[]; matched: string[] };

async function loadJd(userId: string, jdMatchId: string) {
  const { rows } = await pool.query<{ resume_id: string | null; jd_title: string | null; result: JdFacts | null }>(
    "SELECT resume_id, jd_title, result FROM jd_matches WHERE id=$1 AND user_id=$2 AND status='completed'",
    [jdMatchId, userId],
  );
  if (!rows[0]?.result) throw notFound('Analysis not found.');
  return rows[0];
}

/** Only the job's title and skill names go to AI. The pasted job text itself is not sent again. */
async function loadTargetJob(userId: string, jdMatchId: string) {
  const r = (await loadJd(userId, jdMatchId)).result!;
  return { title: r.jobTitle, requiredSkills: r.requiredSkills.slice(0, 25), preferredSkills: r.preferredSkills.slice(0, 25) };
}

async function loadJobTitle(userId: string, jdMatchId: string): Promise<string> {
  const { rows } = await pool.query<{ jd_title: string | null }>('SELECT jd_title FROM jd_matches WHERE id=$1 AND user_id=$2', [jdMatchId, userId]);
  return (rows[0]?.jd_title ?? '').slice(0, 60);
}

/** Pure: skills that match the job come first inside each group. Nothing is added or removed. */
export function putMatchedSkillsFirst(data: BuilderData, matched: string[]): BuilderData {
  const keys = new Set(matched.map(skillKey));
  return { ...data, skills: data.skills.map((g) => ({ ...g, items: [...g.items.filter((i) => keys.has(skillKey(i))), ...g.items.filter((i) => !keys.has(skillKey(i)))] })) };
}

function dataFromResume(resume: ResumeRow, user: { name: string; email: string }): BuilderData {
  const d = emptyBuilderData();
  const c = resume.private_contact;
  d.personal.fullName = (c?.name || user.name).slice(0, 60);
  d.personal.email = c?.email || user.email;
  d.personal.phone = (c?.phone ?? '').slice(0, 20);
  d.personal.links = (c?.links ?? []).slice(0, 6).map((url) => ({ label: '', url: String(url).slice(0, 200) }));
  d.skills = [{ category: 'Skills', items: resume.skills.slice(0, 40) }];
  d.projects = resume.projects.slice(0, 8).map((p) => ({ title: p.title.slice(0, 120), techStack: p.tech_stack.slice(0, 20), description: p.description.slice(0, 1200), link: '' }));
  return builderDataSchema.parse(d);
}

export const AI_STEP_INDEX = 6;

/**
 * Starts a new AI draft for one job, based on the resume that was checked.
 * The original resume is never touched. The 5 credits are charged later, when the user runs AI in the builder.
 */
export async function createTailoredDraft(userId: string, jdMatchId: string, user: { name: string; email: string }) {
  const jd = await loadJd(userId, jdMatchId);
  let resume: ResumeRow | null = null;
  if (jd.resume_id) {
    const r = await pool.query<ResumeRow>("SELECT * FROM resumes WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL AND status='ready'", [jd.resume_id, userId]);
    resume = r.rows[0] ?? null;
  }
  resume ??= await requireLatestResume(userId);

  let data: BuilderData | null = null;
  if (resume.source === 'built') {
    const d = await pool.query<{ data: unknown }>('SELECT data FROM resume_builder_drafts WHERE resume_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 1', [resume.id, userId]);
    if (d.rows[0]) data = builderDataSchema.parse(d.rows[0].data);
  }
  data ??= dataFromResume(resume, user);
  data = putMatchedSkillsFirst(data, jd.result!.matched ?? []);

  const complete = Object.keys(validateBuilderComplete(compactBuilderData(data))).length === 0;
  const { rows } = await pool.query<DraftRow>(
    "INSERT INTO resume_builder_drafts (user_id, mode, data, step, jd_match_id) VALUES ($1,'ai',$2,$3,$4) RETURNING *",
    [userId, JSON.stringify(data), complete ? AI_STEP_INDEX : 0, jdMatchId],
  );
  return { draft: toDto(rows[0]!), complete };
}
