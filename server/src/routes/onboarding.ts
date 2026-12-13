import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { DEGREES, experienceLevelSchema, graduationYearError } from '../schemas/profile.js';
import { getOnboarding, markTourDone, resetTour, saveOnboarding, skipOnboarding } from '../services/onboardingService.js';

const trimmed = (max: number) => z.string().transform((v) => v.trim().replace(/\s+/g, ' ')).pipe(z.string().max(max)).optional();

const answersSchema = z
  .object({
    experienceLevel: experienceLevelSchema('Choose where you are right now.'),
    targetRole: trimmed(60),
    degree: z.enum(DEGREES).optional(),
    fieldOfStudy: trimmed(80),
    institution: trimmed(120),
    graduationYear: z.coerce.number().int().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.graduationYear === undefined) return;
    const err = graduationYearError(v.graduationYear);
    if (err) ctx.addIssue({ code: 'custom', path: ['graduationYear'], message: err });
  });

export const onboardingRouter = Router();
onboardingRouter.use(requireAuth);

onboardingRouter.get('/', h(async (req, res) => { res.json({ data: await getOnboarding(authUser(req).id) }); }));
onboardingRouter.post('/', validate({ body: answersSchema }), h(async (req, res) => {
  res.json({ data: await saveOnboarding(authUser(req).id, req.body as never) });
}));
onboardingRouter.post('/skip', h(async (req, res) => { res.json({ data: await skipOnboarding(authUser(req).id) }); }));
onboardingRouter.post('/tour-done', h(async (req, res) => { res.json({ data: await markTourDone(authUser(req).id) }); }));
onboardingRouter.post('/tour-reset', h(async (req, res) => { res.json({ data: await resetTour(authUser(req).id) }); }));
