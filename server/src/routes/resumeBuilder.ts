import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimits, pdfLimiter } from '../middleware/aiRateLimit.js';
import { idParam } from '../schemas/resume.js';
import { draftCreateSchema, draftUpdateSchema, finalizeSchema, pdfQuery, renderSchema, type BuilderData, type TemplateName } from '../schemas/builder.js';
import { sanitizeFilename } from '../utils/files.js';
import * as builder from '../services/builderService.js';

export const resumeBuilderRouter = Router();
resumeBuilderRouter.use(requireAuth);


resumeBuilderRouter.get('/drafts', h(async (req, res) => {
  res.json({ data: { items: await builder.listOpenDrafts(authUser(req).id) } });
}));

resumeBuilderRouter.post('/drafts', validate({ body: draftCreateSchema }), h(async (req, res) => {
  const u = authUser(req);
  res.status(201).json({ data: await builder.createDraft(u.id, (req.body as { mode: 'ai' | 'manual' }).mode, u) });
}));

resumeBuilderRouter.get('/drafts/:id', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await builder.getDraft(authUser(req).id, req.params.id as string) });
}));

resumeBuilderRouter.put('/drafts/:id', validate({ params: idParam, body: draftUpdateSchema }), h(async (req, res) => {
  res.json({ data: await builder.updateDraft(authUser(req).id, req.params.id as string, req.body as { data?: BuilderData; step?: number; template?: TemplateName }) });
}));

/** Costs 5 credits. Refunded automatically if the AI fails. */
resumeBuilderRouter.post('/drafts/:id/ai-generate', ...aiLimits, validate({ params: idParam }), h(async (req, res) => {
  const u = authUser(req);
  res.json({ data: await builder.aiGenerate(u.id, req.params.id as string, u) });
}));

/** Returns the same HTML that the PDF is made from. The client shows it in a sandboxed iframe. */
resumeBuilderRouter.post('/render', validate({ body: renderSchema }), h(async (req, res) => {
  const b = req.body as { data: BuilderData; template: TemplateName };
  res.json({ data: builder.renderPreview(b.data, b.template) });
}));

resumeBuilderRouter.post('/drafts/:id/finalize', validate({ params: idParam, body: finalizeSchema }), h(async (req, res) => {
  res.json({ data: await builder.finalizeDraft(authUser(req).id, req.params.id as string, (req.body as { template?: TemplateName }).template) });
}));

resumeBuilderRouter.get('/drafts/:id/pdf', pdfLimiter, validate({ params: idParam, query: pdfQuery }), h(async (req, res) => {
  const q = req.query as { template?: TemplateName };
  const { pdf, filename } = await builder.draftPdf(authUser(req).id, req.params.id as string, q.template);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(filename)}"`);
  res.send(pdf);
}));

