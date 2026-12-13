import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getCreditsOverview, listTransactions, maybeRefill } from '../services/creditsService.js';

export const creditsRouter = Router();
creditsRouter.use(requireAuth);

creditsRouter.get('/', h(async (req, res) => {
  const { id } = authUser(req);
  await maybeRefill(id);
  res.json({ data: await getCreditsOverview(id) });
}));

const listQuery = z.object({
  filter: z.enum(['all', 'charges', 'refunds', 'refills']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

creditsRouter.get('/transactions', validate({ query: listQuery }), h(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof listQuery>;
  res.json({ data: await listTransactions(authUser(req).id, q.filter, q.page, q.limit) });
}));
