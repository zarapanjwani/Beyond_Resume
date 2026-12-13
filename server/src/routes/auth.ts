import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createLimiter, ipKey } from '../middleware/rateLimit.js';
import * as c from '../controllers/authController.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  forgotResetSchema,
  loginSchema,
  forgotVerifySchema,
  regenerateCodesSchema,
  registerSchema,
  updateMeSchema,
} from '../schemas/auth.js';

export const authRouter = Router();
export const meRouter = Router();

const authLimiter = createLimiter({ windowMs: 15 * 60_000, limit: 10, keyGenerator: ipKey });
const resetLimiter = createLimiter({ windowMs: 15 * 60_000, limit: 12, keyGenerator: ipKey, message: 'Too many attempts. Please wait 15 minutes and try again.' });
const refreshLimiter = createLimiter({ windowMs: 15 * 60_000, limit: 100, keyGenerator: ipKey });

authRouter.post('/register', authLimiter, validate({ body: registerSchema }), h(c.register));
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), h(c.login));
authRouter.post('/refresh', refreshLimiter, h(c.refresh));
authRouter.post('/logout', h(c.logout));
authRouter.post('/logout-all', requireAuth, h(c.logoutAll));
authRouter.post('/forgot-verify', resetLimiter, validate({ body: forgotVerifySchema }), h(c.forgotVerify));
authRouter.post('/forgot-reset', resetLimiter, validate({ body: forgotResetSchema }), h(c.forgotReset));

meRouter.use(requireAuth);
meRouter.get('/', h(c.me));
meRouter.patch('/', validate({ body: updateMeSchema }), h(c.updateMe));
meRouter.post('/change-password', authLimiter, validate({ body: changePasswordSchema }), h(c.changePassword));
meRouter.get('/recovery-codes/status', h(c.recoveryStatus));
meRouter.post('/recovery-codes/regenerate', authLimiter, validate({ body: regenerateCodesSchema }), h(c.regenerateCodes));
meRouter.delete('/', authLimiter, validate({ body: deleteAccountSchema }), h(c.deleteMe));
