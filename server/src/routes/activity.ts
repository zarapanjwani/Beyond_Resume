import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { EXPLORABLE_MODULES, recordFeatureExplored } from '../services/activityService.js';

export const activityRouter = Router();
activityRouter.use(requireAuth);

/** Called by the client on the first visit to a module. Recorded once per module. */
activityRouter.post('/explore', validate({ body: z.object({ module: z.enum(EXPLORABLE_MODULES) }) }), h(async (req, res) => {
  await recordFeatureExplored(authUser(req).id, (req.body as { module: (typeof EXPLORABLE_MODULES)[number] }).module);
  res.json({ data: { ok: true } });
}));
