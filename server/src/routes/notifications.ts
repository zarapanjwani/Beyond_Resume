import { Router } from 'express';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { listNotifications, markNotificationsRead } from '../services/notificationService.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', h(async (req, res) => { res.json({ data: await listNotifications(authUser(req).id) }); }));
notificationsRouter.post('/read', h(async (req, res) => { await markNotificationsRead(authUser(req).id); res.json({ data: { ok: true } }); }));
