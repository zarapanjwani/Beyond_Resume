import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadPdf } from '../middleware/upload.js';
import { aiLimits, uploadPerHour } from '../middleware/aiRateLimit.js';
import { AppError } from '../utils/errors.js';
import { confirmSchema, idParam, resumeContentSchema } from '../schemas/resume.js';
import * as resumes from '../services/resumeService.js';
import { generateRecommendations } from '../services/careerService.js';
import { sanitizeFilename } from '../utils/files.js';

export const resumesRouter = Router();
resumesRouter.use(requireAuth);

/** Confirms a resume and, the first time, creates the Top 5 roles. The resume is saved even if the roles fail. */
async function confirmAndRecommend(user: { id: string; email: string; name: string }, id: string, content?: unknown) {
  const { resume, firstConfirmation } = await resumes.confirmResume(user.id, id, content as never);
  let rolesGenerated = false;
  let rolesError: string | null = null;
  if (firstConfirmation) {
    try {
      await generateRecommendations(user.id, user.email, user.name);
      rolesGenerated = true;
    } catch (err) {
      // The user can press "Regenerate" on the Career page.
      rolesError = err instanceof AppError ? err.message : 'We could not generate role recommendations right now.';
    }
  }
  return { resume, rolesGenerated, rolesError };
}

/**
 * Upload is the only step the user does. We read the resume, and when we found skills or projects
 * it is confirmed automatically (they can still edit it afterwards).
 */
resumesRouter.post('/', uploadPerHour, uploadPdf('file'), h(async (req, res) => {
  if (!req.file) throw new AppError('FILE_INVALID', 'Please upload a PDF file.');
  const user = authUser(req);
  const created = await resumes.createFromUpload(user.id, req.file);
  if (created.foundNothing) {
    res.status(201).json({ data: { ...created, rolesGenerated: false, rolesError: null } });
    return;
  }
  const done = await confirmAndRecommend(user, created.resume.id);
  res.status(201).json({ data: { resume: done.resume, foundNothing: false, rolesGenerated: done.rolesGenerated, rolesError: done.rolesError } });
}));

resumesRouter.get('/', h(async (req, res) => {
  res.json({ data: { items: await resumes.listResumes(authUser(req).id) } });
}));

resumesRouter.get('/latest', h(async (req, res) => {
  const user = authUser(req);
  const latest = await resumes.getLatestResume(user.id);
  res.json({ data: latest ? resumes.toResumeDto(latest, latest.id) : null });
}));

resumesRouter.get('/:id', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await resumes.getResumeDto(authUser(req).id, req.params.id as string) });
}));

resumesRouter.patch('/:id', validate({ params: idParam, body: resumeContentSchema }), h(async (req, res) => {
  const body = req.body as { skills: string[]; projects: resumes.ResumeRow['projects'] };
  res.json({ data: await resumes.updateResumeContent(authUser(req).id, req.params.id as string, body) });
}));

/** Confirm after the review screen. On first confirmation the Top 5 roles are generated. */
resumesRouter.post('/:id/confirm', validate({ params: idParam, body: confirmSchema }), ...aiLimits, h(async (req, res) => {
  res.json({ data: await confirmAndRecommend(authUser(req), req.params.id as string, req.body) });
}));

resumesRouter.get('/:id/file', validate({ params: idParam }), h(async (req, res) => {
  const f = await resumes.getResumeFile(authUser(req).id, req.params.id as string);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(f.filename)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(f.data);
}));

resumesRouter.delete('/:id', validate({ params: idParam }), h(async (req, res) => {
  await resumes.deleteResume(authUser(req).id, req.params.id as string);
  res.json({ data: { ok: true } });
}));
