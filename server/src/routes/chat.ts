import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { requireAuth, authUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { chatPerDay, chatPerMinute } from '../middleware/aiRateLimit.js';
import { idParam } from '../schemas/resume.js';
import * as chat from '../services/chatService.js';
import { logger } from '../config/logger.js';

export const chatRouter = Router();
chatRouter.use(requireAuth);

const titleSchema = z.object({ title: z.string().transform((v) => v.replace(/\s+/g, ' ').trim()).pipe(z.string().min(1, 'Enter a title.').max(80, 'Title is too long.')) });
const createSchema = z.object({ title: z.string().max(80).optional() });
const messageSchema = z
  .object({
    content: z.string().transform((v) => v.trim()).pipe(z.string().max(2000, 'Messages can be up to 2000 characters.')).optional(),
    regenerate: z.boolean().optional().default(false),
  })
  .refine((v) => v.regenerate || (v.content && v.content.length > 0), { message: 'Write a message first.', path: ['content'] });

chatRouter.get('/conversations', h(async (req, res) => {
  res.json({ data: { items: await chat.listConversations(authUser(req).id) } });
}));

chatRouter.post('/conversations', validate({ body: createSchema }), h(async (req, res) => {
  res.status(201).json({ data: await chat.createConversation(authUser(req).id, (req.body as { title?: string }).title) });
}));

chatRouter.patch('/conversations/:id', validate({ params: idParam, body: titleSchema }), h(async (req, res) => {
  res.json({ data: await chat.renameConversation(authUser(req).id, req.params.id as string, (req.body as { title: string }).title) });
}));

chatRouter.delete('/conversations/:id', validate({ params: idParam }), h(async (req, res) => {
  await chat.deleteConversation(authUser(req).id, req.params.id as string);
  res.json({ data: { ok: true } });
}));

chatRouter.get('/conversations/:id/messages', validate({ params: idParam }), h(async (req, res) => {
  res.json({ data: { items: await chat.listMessages(authUser(req).id, req.params.id as string) } });
}));

/** Server-Sent Events. Events: start, delta, done, stopped, error. */
chatRouter.post('/conversations/:id/messages', chatPerMinute, chatPerDay, validate({ params: idParam, body: messageSchema }), h(async (req, res) => {
  const user = authUser(req);
  const body = req.body as { content?: string; regenerate: boolean };
  // Validate ownership before switching to a streaming response so errors keep the normal JSON shape.
  await chat.requireConversation(user.id, req.params.id as string);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const controller = new AbortController();
  // The client pressing Stop (or closing the tab) closes the connection.
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const send = (ev: unknown) => {
    if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(ev)}\n\n`);
  };
  try {
    for await (const ev of chat.streamReply(user, req.params.id as string, { content: body.content, regenerate: body.regenerate }, controller.signal)) send(ev);
  } catch (err) {
    logger.error({ err }, 'Chat stream failed');
    send({ type: 'error', code: 'INTERNAL', message: 'Something went wrong. Please try again.' });
  } finally {
    if (!res.writableEnded) res.end();
  }
}));
