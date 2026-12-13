import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { createLimiter, ipKey } from '../middleware/rateLimit.js';
import { adminGate, adminLogin, audit, clearAdminCookie, requireAdmin } from '../admin/adminAuth.js';
import * as admin from '../admin/adminService.js';
import * as disc from '../discovery/admin.js';

export const adminRouter = Router();
adminRouter.use(adminGate);

const loginLimiter = createLimiter({ windowMs: 15 * 60_000, limit: 20, keyGenerator: ipKey, message: 'Too many attempts. Try again later.' });
const readLimiter = createLimiter({ windowMs: 60_000, limit: 60, keyGenerator: ipKey });

const loginBody = z.object({ email: z.string().max(254), password: z.string().min(1).max(200) }).strict();
const usersQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  q: z.string().trim().max(100).default(''),
  kind: z.enum(['real', 'test']).default('real'),
});
/** Reports count real users only unless ?include=test is passed. */
const scopeQuery = z.object({ include: z.enum(['real', 'test']).default('real') });
const deleteTestBody = z.object({ expected: z.number().int().min(1).max(1_000_000) }).strict();

adminRouter.post('/login', loginLimiter, validate({ body: loginBody }), h(async (req, res) => {
  await adminLogin(req, res, req.body as z.infer<typeof loginBody>);
  res.json({ data: { ok: true } });
}));

adminRouter.post('/logout', h(async (req, res) => {
  clearAdminCookie(res);
  await audit('logout', req.ip);
  res.json({ data: { ok: true } });
}));

adminRouter.use(requireAdmin, readLimiter);

adminRouter.get('/session', (_req, res) => {
  res.json({ data: { ok: true } });
});
adminRouter.get('/overview', validate({ query: scopeQuery }), h(async (req, res) => {
  res.json({ data: await admin.overview((req.query as unknown as z.infer<typeof scopeQuery>).include === 'test') });
}));
adminRouter.get('/users', validate({ query: usersQuery }), h(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof usersQuery>;
  res.json({ data: await admin.listUsers(q.page, 20, q.q, q.kind) });
}));
adminRouter.get('/errors', validate({ query: scopeQuery }), h(async (req, res) => {
  res.json({ data: await admin.errorReport((req.query as unknown as z.infer<typeof scopeQuery>).include === 'test') });
}));
adminRouter.post('/test-users/delete', createLimiter({ windowMs: 60_000, limit: 5, keyGenerator: ipKey }), validate({ body: deleteTestBody }), h(async (req, res) => {
  const out = await admin.deleteTestUsers((req.body as z.infer<typeof deleteTestBody>).expected);
  await audit('test_users_deleted', req.ip, String(out.deleted));
  res.json({ data: out });
}));
adminRouter.get('/audit', h(async (_req, res) => { res.json({ data: await admin.auditTrail() }); }));

/* ------------------------------------------------------------------ Job Discovery */

const writeLimiter = createLimiter({ windowMs: 60_000, limit: 60, keyGenerator: ipKey });
const intId = z.object({ id: z.coerce.number().int().positive() });
const uuidId = z.object({ id: z.string().uuid() });
const runBody = z.object({ sourceId: z.number().int().positive().optional() }).strict();
const mergeBody = z.object({ keepId: z.string().uuid(), dropId: z.string().uuid() }).strict();
const splitBody = z.object({ sourceId: z.number().int().positive(), sourceJobId: z.string().min(1).max(200) }).strict();

adminRouter.get('/discovery', h(async (_req, res) => { res.json({ data: await disc.dashboard() }); }));
adminRouter.post('/discovery/run', writeLimiter, validate({ body: runBody }), h(async (req, res) => {
  const b = req.body as z.infer<typeof runBody>;
  await audit('discovery_run', req.ip, b.sourceId ? `source:${b.sourceId}` : 'all');
  res.status(202).json({ data: disc.startRun(b.sourceId) });
}));

adminRouter.get('/sources', h(async (_req, res) => { res.json({ data: await disc.listSources() }); }));
adminRouter.post('/sources', writeLimiter, validate({ body: disc.sourceSchema }), h(async (req, res) => {
  const out = await disc.createSource(req.body as z.infer<typeof disc.sourceSchema>);
  await audit('source_added', req.ip, `${(req.body as { kind: string }).kind}:${out.id}`);
  res.status(201).json({ data: out });
}));
adminRouter.put('/sources/:id', writeLimiter, validate({ params: intId, body: disc.sourcePatchSchema }), h(async (req, res) => {
  res.json({ data: await disc.updateSource(Number(req.params.id), req.body as z.infer<typeof disc.sourcePatchSchema>) });
}));
adminRouter.delete('/sources/:id', writeLimiter, validate({ params: intId }), h(async (req, res) => {
  await audit('source_deleted', req.ip, String(req.params.id));
  res.json({ data: await disc.deleteSource(Number(req.params.id)) });
}));
adminRouter.post('/sources/:id/test', writeLimiter, validate({ params: intId }), h(async (req, res) => {
  res.json({ data: await disc.testSource(Number(req.params.id)) });
}));

adminRouter.get('/jobs', validate({ query: disc.jobListQuery }), h(async (req, res) => {
  res.json({ data: await disc.listJobs(req.query as unknown as z.infer<typeof disc.jobListQuery>) });
}));
adminRouter.get('/jobs/:id', validate({ params: uuidId }), h(async (req, res) => { res.json({ data: await disc.getJob(req.params.id as string) }); }));
adminRouter.post('/jobs', writeLimiter, validate({ body: disc.manualJobSchema }), h(async (req, res) => {
  const out = await disc.createManualJob(req.body as disc.ManualJob);
  await audit('job_added', req.ip, out.id);
  res.status(201).json({ data: out });
}));
adminRouter.put('/jobs/:id', writeLimiter, validate({ params: uuidId, body: disc.jobPatchSchema }), h(async (req, res) => {
  res.json({ data: await disc.updateJob(req.params.id as string, req.body as z.infer<typeof disc.jobPatchSchema>) });
}));
adminRouter.delete('/jobs/:id', writeLimiter, validate({ params: uuidId }), h(async (req, res) => {
  await audit('job_deleted', req.ip, req.params.id as string);
  res.json({ data: await disc.deleteJob(req.params.id as string) });
}));
adminRouter.post('/jobs/merge', writeLimiter, validate({ body: mergeBody }), h(async (req, res) => {
  const b = req.body as z.infer<typeof mergeBody>;
  res.json({ data: await disc.mergeJobs(b.keepId, b.dropId) });
}));
adminRouter.post('/jobs/:id/split', writeLimiter, validate({ params: uuidId, body: splitBody }), h(async (req, res) => {
  const b = req.body as z.infer<typeof splitBody>;
  res.json({ data: await disc.splitRef(req.params.id as string, b.sourceId, b.sourceJobId) });
}));

adminRouter.get('/roles', h(async (_req, res) => { res.json({ data: await disc.listRoles() }); }));
adminRouter.post('/roles', writeLimiter, validate({ body: disc.roleSchema }), h(async (req, res) => {
  res.status(201).json({ data: await disc.createRole(req.body as z.infer<typeof disc.roleSchema>) });
}));
adminRouter.put('/roles/:id', writeLimiter, validate({ params: intId, body: disc.rolePatchSchema }), h(async (req, res) => {
  res.json({ data: await disc.updateRole(Number(req.params.id), req.body as z.infer<typeof disc.rolePatchSchema>) });
}));
adminRouter.delete('/roles/:id', writeLimiter, validate({ params: intId }), h(async (req, res) => {
  res.json({ data: await disc.deleteRole(Number(req.params.id)) });
}));
