import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadPdf } from '../middleware/upload.js';
import { aiLimits, pdfLimiter } from '../middleware/aiRateLimit.js';
import { idParam, paginationQuery } from '../schemas/resume.js';
import { sanitizeFilename } from '../utils/files.js';
import * as jd from '../services/jdService.js';
import { createTailoredDraft } from '../services/builderService.js';

export const jdRouter = Router();
jdRouter.use(requireAuth);

/** multipart/form-data: text field `jdText` OR file field `jdFile` (never both). Costs 5 credits. */
jdRouter.post('/', ...aiLimits, uploadPdf('jdFile'), h(async (req, res) => {
  const u = authUser(req);
  const body = (req.body ?? {}) as { jdText?: unknown };
  const result = await jd.createJdMatch(u.id, u.email, u.name, {
    jdText: typeof body.jdText === 'string' ? body.jdText : undefined,
    file: req.file ? { buffer: req.file.buffer } : undefined,
  });
  res.status(201).json({ data: result });
}));

jdRouter.get('/', validate({ query: paginationQuery }), h(async (req, res) => {
  const q = req.query as unknown as { page: number; limit: number };
  res.json({ data: await jd.listJdMatches(authUser(req).id, q.page, q.limit) });
}));

jdRouter.get('/:id', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await jd.getJdMatch(authUser(req).id, req.params.id as string) });
}));

jdRouter.get('/:id/pdf', pdfLimiter, validate({ params: idParam }), h(async (req, res) => {
  const { pdf, filename } = await jd.jdReportPdf(authUser(req).id, req.params.id as string);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(filename)}"`);
  res.send(pdf);
}));

/** Starts a new resume draft tailored to this job. No credits are used until AI runs in the builder. */
jdRouter.post('/:id/tailor', validate({ params: idParam }), h(async (req, res) => {
  const u = authUser(req);
  res.status(201).json({ data: await createTailoredDraft(u.id, req.params.id as string, { name: u.name, email: u.email }) });
}));

jdRouter.delete('/:id', validate({ params: idParam }), h(async (req, res) => {
  await jd.deleteJdMatch(authUser(req).id, req.params.id as string);
  res.json({ data: { ok: true } });
}));
