import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createLimiter } from '../middleware/rateLimit.js';
import { idParam } from '../schemas/resume.js';
import * as jobs from '../discovery/service.js';

/** Job Discovery: search stored jobs, explain matches, save jobs. Collection itself runs on the server's schedule. */
export const jobsRouter = Router();
jobsRouter.use(requireAuth);

const userKey = (req: import('express').Request) => req.user?.id ?? req.ip ?? 'unknown';
const searchLimiter = createLimiter({ windowMs: 60_000, limit: 40, keyGenerator: userKey });
const lookupLimiter = createLimiter({ windowMs: 60_000, limit: 60, keyGenerator: userKey });
const writeLimiter = createLimiter({ windowMs: 60_000, limit: 60, keyGenerator: userKey });
const recheckLimiter = createLimiter({ windowMs: 60_000, limit: 10, keyGenerator: userKey });

const placeQuery = z.object({ q: z.string().trim().min(1).max(80) });
const nearbyQuery = z.object({ city: z.string().trim().min(2).max(80), radius: z.coerce.number().int().min(0).max(150).default(30) });

jobsRouter.get('/meta', h(async (_req, res) => { res.json({ data: await jobs.meta() }); }));

jobsRouter.get('/locations', lookupLimiter, validate({ query: placeQuery }), h(async (req, res) => {
  res.json({ data: { items: await jobs.placeSuggestions((req.query as unknown as z.infer<typeof placeQuery>).q) } });
}));
jobsRouter.get('/locations/nearby', lookupLimiter, validate({ query: nearbyQuery }), h(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof nearbyQuery>;
  res.json({ data: await jobs.nearby(q.city, q.radius) });
}));

jobsRouter.get('/browse', searchLimiter, validate({ query: jobs.browseSchema }), h(async (req, res) => {
  res.json({ data: await jobs.browse(authUser(req).id, req.query as unknown as z.infer<typeof jobs.browseSchema>) });
}));
jobsRouter.post('/search', searchLimiter, validate({ body: jobs.searchSchema }), h(async (req, res) => {
  res.json({ data: await jobs.search(authUser(req).id, req.body as jobs.SearchInput) });
}));

jobsRouter.get('/saved', h(async (req, res) => { res.json({ data: await jobs.listSaved(authUser(req).id) }); }));
jobsRouter.put('/:id/saved', writeLimiter, validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await jobs.saveJob(authUser(req).id, req.params.id as string) });
}));
jobsRouter.delete('/:id/saved', writeLimiter, validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await jobs.unsaveJob(authUser(req).id, req.params.id as string) });
}));

jobsRouter.get('/:id', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await jobs.jobDetail(authUser(req).id, req.params.id as string) });
}));
jobsRouter.post('/:id/explain', lookupLimiter, validate({ params: idParam, body: jobs.explainSchema }), h(async (req, res) => {
  res.json({ data: await jobs.explainJob(authUser(req).id, req.params.id as string, req.body as z.infer<typeof jobs.explainSchema>) });
}));
jobsRouter.post('/:id/recheck', recheckLimiter, validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: await jobs.recheckJob(req.params.id as string) });
}));
