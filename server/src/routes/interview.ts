import { Router } from 'express';
import type { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimits, pdfLimiter } from '../middleware/aiRateLimit.js';
import { idParam } from '../schemas/resume.js';
import { answerSchema, compareQuery, createSessionSchema, draftSchema, historyQuery, roundParams } from '../schemas/interview.js';
import * as iv from '../services/interviewService.js';
import * as report from '../services/interviewReportService.js';
import { sanitizeFilename } from '../utils/files.js';

export const interviewRouter = Router();
interviewRouter.use(requireAuth);

interviewRouter.get('/setup', h(async (req, res) => {
  res.json({ data: await iv.getSetup(authUser(req).id) });
}));

interviewRouter.post('/sessions', ...aiLimits, validate({ body: createSessionSchema }), h(async (req, res) => {
  const { sessionId } = await iv.createSession(authUser(req), req.body as z.infer<typeof createSessionSchema>);
  res.status(201).json({ data: { sessionId } });
}));

interviewRouter.get('/sessions', validate({ query: historyQuery }), h(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof historyQuery>;
  res.json({ data: await report.listSessions(authUser(req).id, q) });
}));

interviewRouter.get('/compare', validate({ query: compareQuery }), h(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof compareQuery>;
  res.json({ data: await report.compareSessions(authUser(req).id, q.a, q.b) });
}));

interviewRouter.get('/sessions/:id/state', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await iv.getState(authUser(req).id, req.params.id as string) });
}));

interviewRouter.post('/sessions/:id/rounds/:roundId/start', validate({ params: roundParams }), h(async (req, res) => {
  res.json({ data: await iv.startRound(authUser(req).id, req.params.id as string, req.params.roundId as string) });
}));

interviewRouter.post('/questions/:id/start-timer', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await iv.startTimer(authUser(req).id, req.params.id as string) });
}));

interviewRouter.put('/questions/:id/draft', validate({ params: idParam, body: draftSchema }), h(async (req, res) => {
  res.json({ data: await iv.saveDraft(authUser(req).id, req.params.id as string, req.body as z.infer<typeof draftSchema>) });
}));

interviewRouter.post('/questions/:id/answer', validate({ params: idParam, body: answerSchema }), h(async (req, res) => {
  res.json({ data: await iv.submitAnswer(authUser(req).id, req.params.id as string, req.body as z.infer<typeof answerSchema>) });
}));

interviewRouter.post('/rounds/:id/end', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await iv.endRound(authUser(req).id, req.params.id as string) });
}));

interviewRouter.post('/sessions/:id/end', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await iv.endInterview(authUser(req).id, req.params.id as string) });
}));

interviewRouter.get('/sessions/:id/report', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await report.getReport(authUser(req).id, req.params.id as string) });
}));

interviewRouter.get('/sessions/:id/report/pdf', pdfLimiter, validate({ params: idParam }), h(async (req, res) => {
  const { pdf, filename } = await report.reportPdf(authUser(req).id, req.params.id as string);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(filename)}"`);
  res.send(pdf);
}));
