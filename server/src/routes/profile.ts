import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { profileSchema } from '../schemas/profile.js';
import { getProfile, saveProfile } from '../services/profileService.js';

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.get('/', h(async (req, res) => {
  res.json({ data: await getProfile(authUser(req).id) });
}));

profileRouter.put('/', validate({ body: profileSchema }), h(async (req, res) => {
  const body = req.body as { degree: string; fieldOfStudy: string; institution: string; graduationYear: number; experienceLevel: string };
  res.json({ data: await saveProfile(authUser(req).id, body) });
}));
