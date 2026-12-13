import bcrypt from 'bcrypt';
import type pg from 'pg';
import { pool, withTransaction } from '../db/pool.js';
import { env } from '../config/env.js';
import { STARTING_CREDITS } from '../config/credits.js';
import { AppError } from '../utils/errors.js';
import { istMonth } from '../utils/time.js';
import { failedPasswordRules } from '../utils/passwordRules.js';
import { generateRecoveryCodes, hashSecret, newRefreshToken, normalizeRecoveryCode, signAccessToken } from '../utils/tokens.js';
import { grantCredits, maybeRefill } from './creditsService.js';
import { recordActivity } from './activityService.js';
import { clearAttempts, countAttempts, recordAttempt } from './attemptService.js';

const BCRYPT_COST = 12;
const MAX_ATTEMPTS = 5;
const WINDOW_MIN = 15;
// A real hash used to keep login timing similar when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

export type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  credits_balance: number;
  theme: 'light' | 'dark' | 'system';
  target_role: string | null;
  session_version: number;
  created_at: Date;
};

export const publicUser = (u: Pick<UserRow, 'id' | 'name' | 'email' | 'credits_balance' | 'theme' | 'target_role' | 'created_at'>) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  theme: u.theme,
  creditsBalance: u.credits_balance,
  targetRole: u.target_role,
  createdAt: u.created_at,
});

export type SessionTokens = { access: string; refresh: string };

async function issueTokens(userId: string, sessionVersion: number, client: pg.PoolClient | typeof pool = pool): Promise<SessionTokens> {
  const refresh = newRefreshToken();
  await client.query('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || \' days\')::interval)', [
    userId,
    hashSecret(refresh),
    String(env.REFRESH_TOKEN_TTL_DAYS),
  ]);
  return { access: signAccessToken(userId, sessionVersion), refresh };
}

async function storeRecoveryCodes(client: pg.PoolClient, userId: string): Promise<string[]> {
  await client.query('DELETE FROM recovery_codes WHERE user_id = $1', [userId]);
  const codes = generateRecoveryCodes();
  await client.query('INSERT INTO recovery_codes (user_id, code_hash) SELECT $1, h FROM unnest($2::text[]) AS h', [
    userId,
    codes.map((c) => hashSecret(normalizeRecoveryCode(c))),
  ]);
  return codes;
}

export async function registerUser(input: { name: string; email: string; password: string }) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  try {
    return await withTransaction(async (c) => {
      const ins = await c.query<UserRow>(
        `INSERT INTO users (name, email, password_hash, last_refill_month, terms_accepted_at, last_login_at, last_seen_at)
         VALUES ($1,$2,$3,$4, now(), now(), now()) RETURNING *`,
        [input.name, input.email, passwordHash, istMonth()],
      );
      const user = ins.rows[0]!;
      await grantCredits(c, user.id, STARTING_CREDITS, 'Welcome credits');
      const codes = await storeRecoveryCodes(c, user.id);
      await recordActivity(user.id, 'ACCOUNT_CREATED', 'Account created', {}, c);
      const tokens = await issueTokens(user.id, user.session_version, c);
      const fresh = await c.query<UserRow>('SELECT * FROM users WHERE id = $1', [user.id]);
      return { user: fresh.rows[0]!, tokens, recoveryCodes: codes };
    });
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new AppError('CONFLICT', 'An account with this email already exists.', { fields: { email: 'An account with this email already exists.' } });
    }
    throw err;
  }
}

const NO_ACCOUNT = 'No account found with this email. Check the spelling or create an account.';
const WRONG_PASSWORD = 'Incorrect password. Try again, or use a recovery code if you forgot it.';
const WRONG_CODE = 'This recovery code is wrong or has already been used.';

export async function loginUser(email: string, password: string, ip: string) {
  const keys = [`email:${email}`, `ip:${ip}`];
  if ((await countAttempts('login_fail', keys, WINDOW_MIN)) >= MAX_ATTEMPTS) {
    throw new AppError('RATE_LIMITED', 'Too many attempts. Try again in 15 minutes.');
  }
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user) {
    await recordAttempt('login_fail', keys);
    throw new AppError('UNAUTHENTICATED', NO_ACCOUNT, { fields: { email: NO_ACCOUNT } });
  }
  if (!ok) {
    await recordAttempt('login_fail', keys);
    throw new AppError('UNAUTHENTICATED', WRONG_PASSWORD, { fields: { password: WRONG_PASSWORD } });
  }
  await clearAttempts('login_fail', `email:${email}`);
  await pool.query('UPDATE users SET last_login_at = now(), last_seen_at = now() WHERE id = $1', [user.id]);
  await maybeRefill(user.id);
  const tokens = await issueTokens(user.id, user.session_version);
  const fresh = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [user.id]);
  return { user: fresh.rows[0]!, tokens };
}

/** Rotate a refresh token. Reuse of an already-rotated token revokes every session of that user. */
export async function refreshSession(refreshToken: string) {
  const hash = hashSecret(refreshToken);
  return withTransaction(async (c) => {
    const found = await c.query<{ id: string; user_id: string; expires_at: Date; revoked_at: Date | null }>(
      'SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE',
      [hash],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');
    if (row.revoked_at) {
      // A rotated token was presented again: treat it as theft and sign everyone out.
      await c.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [row.user_id]);
      throw new AppError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');
    }
    if (row.expires_at.getTime() < Date.now()) throw new AppError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');

    const u = await c.query<UserRow>('SELECT * FROM users WHERE id = $1', [row.user_id]);
    const user = u.rows[0];
    if (!user) throw new AppError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');

    await c.query('UPDATE users SET last_seen_at = now() WHERE id = $1', [user.id]);
    const tokens = await issueTokens(user.id, user.session_version, c);
    const newRow = await c.query<{ id: string }>('SELECT id FROM refresh_tokens WHERE token_hash = $1', [hashSecret(tokens.refresh)]);
    await c.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [row.id, newRow.rows[0]!.id]);
    return { user, tokens };
  });
}

export async function revokeRefreshToken(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  await pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hashSecret(refreshToken)]);
}

/** Revoke every session of a user (logout everywhere, password change, reset). */
async function revokeAllSessions(client: pg.PoolClient | typeof pool, userId: string): Promise<number> {
  await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  const r = await client.query<{ session_version: number }>('UPDATE users SET session_version = session_version + 1 WHERE id = $1 RETURNING session_version', [userId]);
  return r.rows[0]!.session_version;
}

export async function logoutEverywhere(userId: string): Promise<void> {
  await revokeAllSessions(pool, userId);
}

async function loadUserWithPassword(userId: string, password: string): Promise<UserRow> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
  const user = rows[0];
  if (!user) throw new AppError('NOT_FOUND', 'User not found.');
  if (!(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError('VALIDATION_ERROR', 'Current password is incorrect.', { fields: { password: 'Current password is incorrect.', currentPassword: 'Current password is incorrect.' } });
  }
  return user;
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string, confirmPassword: string) {
  const user = await loadUserWithPassword(userId, currentPassword);
  const failed = failedPasswordRules(newPassword, { name: user.name, email: user.email });
  if (failed.length) {
    const msg = `Password needs: ${failed.join(', ').toLowerCase()}.`;
    throw new AppError('VALIDATION_ERROR', msg, { fields: { newPassword: msg } });
  }
  if (newPassword !== confirmPassword) {
    throw new AppError('VALIDATION_ERROR', 'Passwords do not match.', { fields: { confirmPassword: 'Passwords do not match.' } });
  }
  if (await bcrypt.compare(newPassword, user.password_hash)) {
    throw new AppError('VALIDATION_ERROR', 'New password must be different from the current one.', {
      fields: { newPassword: 'New password must be different from the current one.' },
    });
  }
  const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
  return withTransaction(async (c) => {
    await c.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, hash]);
    const sv = await revokeAllSessions(c, userId);
    // Keep the current device signed in with a fresh session.
    const tokens = await issueTokens(userId, sv, c);
    return { tokens };
  });
}

async function guardReset(email: string, ip: string) {
  const keys = [`email:${email}`, `ip:${ip}`];
  if ((await countAttempts('reset_attempt', keys, WINDOW_MIN)) >= MAX_ATTEMPTS) {
    throw new AppError('RATE_LIMITED', 'Too many attempts. Please wait 15 minutes and try again.');
  }
  return keys;
}

/** Step 1 of "forgot password": check the email and code without using the code up. */
export async function verifyRecoveryCode(email: string, code: string, ip: string) {
  const keys = await guardReset(email, ip);
  const u = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const user = u.rows[0];
  if (!user) {
    await recordAttempt('reset_attempt', keys);
    throw new AppError('VALIDATION_ERROR', NO_ACCOUNT, { fields: { email: NO_ACCOUNT } });
  }
  const found = await pool.query('SELECT 1 FROM recovery_codes WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL', [
    user.id,
    hashSecret(normalizeRecoveryCode(code)),
  ]);
  if (!found.rowCount) {
    await recordAttempt('reset_attempt', keys);
    throw new AppError('VALIDATION_ERROR', WRONG_CODE, { fields: { code: WRONG_CODE } });
  }
}

/** Step 2: use the code up, set the new password, end other sessions and sign this device in. */
export async function resetPasswordWithCode(email: string, code: string, newPassword: string, ip: string) {
  const keys = await guardReset(email, ip);
  const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
  const result = await withTransaction(async (c) => {
    const u = await c.query<UserRow>('SELECT * FROM users WHERE email = $1 FOR UPDATE', [email]);
    const user = u.rows[0];
    if (!user) throw new AppError('VALIDATION_ERROR', NO_ACCOUNT, { fields: { email: NO_ACCOUNT } });
    const used = await c.query(
      'UPDATE recovery_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id',
      [user.id, hashSecret(normalizeRecoveryCode(code))],
    );
    if (!used.rowCount) throw new AppError('VALIDATION_ERROR', WRONG_CODE, { fields: { code: WRONG_CODE } });
    await c.query('UPDATE users SET password_hash = $2, last_login_at = now(), last_seen_at = now() WHERE id = $1', [user.id, hash]);
    const sv = await revokeAllSessions(c, user.id);
    const tokens = await issueTokens(user.id, sv, c);
    const fresh = await c.query<UserRow>('SELECT * FROM users WHERE id = $1', [user.id]);
    return { user: fresh.rows[0]!, tokens };
  }).catch(async (err) => {
    if (err instanceof AppError && err.code === 'VALIDATION_ERROR') await recordAttempt('reset_attempt', keys);
    throw err;
  });
  await clearAttempts('login_fail', `email:${email}`);
  await clearAttempts('reset_attempt', `email:${email}`);
  return result;
}

export async function recoveryCodeStatus(userId: string) {
  const { rows } = await pool.query<{ remaining: number; total: number }>(
    'SELECT COUNT(*) FILTER (WHERE used_at IS NULL)::int AS remaining, COUNT(*)::int AS total FROM recovery_codes WHERE user_id = $1',
    [userId],
  );
  return { remaining: rows[0]?.remaining ?? 0, total: rows[0]?.total ?? 0, warnLow: (rows[0]?.remaining ?? 0) <= 1 };
}

export async function regenerateRecoveryCodes(userId: string, password: string) {
  await loadUserWithPassword(userId, password);
  return withTransaction((c) => storeRecoveryCodes(c, userId));
}

export async function deleteAccount(userId: string, password: string) {
  await loadUserWithPassword(userId, password);
  // Foreign keys cascade, so every row owned by the user is removed with it.
  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
}

export async function updateMe(userId: string, patch: { name?: string; theme?: 'light' | 'dark' | 'system' }) {
  const { rows } = await pool.query<UserRow>(
    'UPDATE users SET name = COALESCE($2, name), theme = COALESCE($3, theme) WHERE id = $1 RETURNING *',
    [userId, patch.name ?? null, patch.theme ?? null],
  );
  return rows[0]!;
}

export async function getUser(userId: string): Promise<UserRow> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
  if (!rows[0]) throw new AppError('NOT_FOUND', 'User not found.');
  return rows[0];
}
