import type { Request, Response } from 'express';
import { authUser } from '../middleware/auth.js';
import * as auth from '../services/authService.js';
import { maybeRefill } from '../services/creditsService.js';
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from '../utils/tokens.js';
import { AppError, unauthenticated } from '../utils/errors.js';
import { env } from '../config/env.js';

const ip = (req: Request) => req.ip ?? 'unknown';

export async function register(req: Request, res: Response) {
  if (!env.ALLOW_REGISTRATION) throw new AppError('FORBIDDEN', 'New sign-ups are closed.');
  const { name, email, password } = req.body as { name: string; email: string; password: string };
  const { user, tokens, recoveryCodes } = await auth.registerUser({ name, email, password });
  setAuthCookies(res, tokens.access, tokens.refresh);
  res.status(201).json({ data: { user: auth.publicUser(user), recoveryCodes } });
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as { email: string; password: string };
  const { user, tokens } = await auth.loginUser(email, password, ip(req));
  setAuthCookies(res, tokens.access, tokens.refresh);
  res.json({ data: { user: auth.publicUser(user) } });
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) throw unauthenticated('Your session has expired. Please log in again.');
  try {
    const { user, tokens } = await auth.refreshSession(token);
    setAuthCookies(res, tokens.access, tokens.refresh);
    res.json({ data: { user: auth.publicUser(user) } });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await auth.revokeRefreshToken(req.cookies?.[REFRESH_COOKIE] as string | undefined);
  clearAuthCookies(res);
  res.json({ data: { ok: true } });
}

export async function logoutAll(req: Request, res: Response) {
  await auth.logoutEverywhere(authUser(req).id);
  clearAuthCookies(res);
  res.json({ data: { ok: true } });
}

export async function forgotReset(req: Request, res: Response) {
  const { email, code, newPassword } = req.body as { email: string; code: string; newPassword: string };
  const { user, tokens } = await auth.resetPasswordWithCode(email, code, newPassword, ip(req));
  setAuthCookies(res, tokens.access, tokens.refresh);
  res.json({ data: { user: auth.publicUser(user) } });
}

export async function forgotVerify(req: Request, res: Response) {
  const { email, code } = req.body as { email: string; code: string };
  await auth.verifyRecoveryCode(email, code, ip(req));
  res.json({ data: { ok: true } });
}

export async function me(req: Request, res: Response) {
  const { id } = authUser(req);
  await maybeRefill(id);
  res.json({ data: { user: auth.publicUser(await auth.getUser(id)) } });
}

export async function updateMe(req: Request, res: Response) {
  const user = await auth.updateMe(authUser(req).id, req.body as { name?: string; theme?: 'light' | 'dark' | 'system' });
  res.json({ data: { user: auth.publicUser(user) } });
}

export async function changePassword(req: Request, res: Response) {
  const b = req.body as { currentPassword: string; newPassword: string; confirmPassword: string };
  const { tokens } = await auth.changePassword(authUser(req).id, b.currentPassword, b.newPassword, b.confirmPassword);
  setAuthCookies(res, tokens.access, tokens.refresh);
  res.json({ data: { ok: true } });
}

export async function recoveryStatus(req: Request, res: Response) {
  res.json({ data: await auth.recoveryCodeStatus(authUser(req).id) });
}

export async function regenerateCodes(req: Request, res: Response) {
  const codes = await auth.regenerateRecoveryCodes(authUser(req).id, (req.body as { password: string }).password);
  res.json({ data: { recoveryCodes: codes } });
}

export async function deleteMe(req: Request, res: Response) {
  await auth.deleteAccount(authUser(req).id, (req.body as { password: string }).password);
  clearAuthCookies(res);
  res.json({ data: { ok: true } });
}
