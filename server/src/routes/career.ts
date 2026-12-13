import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimits } from '../middleware/aiRateLimit.js';
import { idParam, paginationQuery } from '../schemas/resume.js';
import * as career from '../services/careerService.js';

export const careerRouter = Router();
careerRouter.use(requireAuth);

const roleBody = z.object({ role: z.string().min(1, 'Enter a job role.').max(100, 'Role is too long.') });
const targetBody = roleBody.extend({ custom: z.boolean().optional().default(false) });

careerRouter.get('/recommendations/latest', h(async (req, res) => {
  res.json({ data: await career.getLatestRecommendations(authUser(req).id) });
}));

careerRouter.post('/recommendations', ...aiLimits, h(async (req, res) => {
  const u = authUser(req);
  res.status(201).json({ data: await career.generateRecommendations(u.id, u.email, u.name) });
}));

careerRouter.post('/target-role', validate({ body: targetBody }), h(async (req, res) => {
  const b = req.body as z.infer<typeof targetBody>;
  res.json({ data: await career.setTargetRole(authUser(req).id, b.role, b.custom) });
}));

careerRouter.post('/validate-role', ...aiLimits, validate({ body: roleBody }), h(async (req, res) => {
  const u = authUser(req);
  res.json({ data: await career.validateRole(u.id, u.email, u.name, (req.body as { role: string }).role) });
}));

careerRouter.post('/roadmaps', ...aiLimits, validate({ body: roleBody }), h(async (req, res) => {
  const u = authUser(req);
  res.status(201).json({ data: await career.createRoadmap(u.id, u.email, u.name, (req.body as { role: string }).role) });
}));

careerRouter.get('/roadmaps', validate({ query: paginationQuery }), h(async (req, res) => {
  const q = req.query as unknown as { page: number; limit: number };
  res.json({ data: await career.listRoadmaps(authUser(req).id, q.page, q.limit) });
}));

careerRouter.get('/roadmaps/:id', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await career.getRoadmap(authUser(req).id, req.params.id as string) });
}));

careerRouter.put('/roadmaps/:id/progress', validate({ params: idParam, body: career.progressSchema }), h(async (req, res) => {
  const b = req.body as { key: string; done: boolean };
  res.json({ data: await career.setRoadmapProgress(authUser(req).id, req.params.id as string, b.key, b.done) });
}));

careerRouter.post('/roadmaps/:id/goals', validate({ params: idParam, body: career.customGoalSchema }), h(async (req, res) => {
  const b = req.body as { text: string };
  res.status(201).json({ data: await career.addCustomGoal(authUser(req).id, req.params.id as string, b.text) });
}));

careerRouter.delete('/roadmaps/:id/goals/:goalId', validate({ params: idParam.extend({ goalId: z.string().regex(/^g[0-9a-z]{4,12}$/) }) }), h(async (req, res) => {
  res.json({ data: await career.removeCustomGoal(authUser(req).id, req.params.id as string, req.params.goalId as string) });
}));

careerRouter.get('/history', h(async (req, res) => {
  res.json({ data: await career.getCareerHistory(authUser(req).id) });
}));
