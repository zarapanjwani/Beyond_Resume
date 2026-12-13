import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { getDashboard } from '../services/dashboardService.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', h(async (req, res) => {
  const u = authUser(req);
  res.json({ data: await getDashboard(u.id, u.name) });
}));
