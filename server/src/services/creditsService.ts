import type pg from 'pg';
import { pool, withTransaction } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { istDate, istMonth, nextDailyResetDate, nextRefillDate } from '../utils/time.js';
import {
  ACTION_LABELS,
  CREDIT_COSTS,
  DAILY_LIMIT,
  REFILL_TARGET,
  REFUND_REASON_TEXT,
  type CreditAction,
  type RefundReason,
} from '../config/credits.js';
import { recordActivity } from './activityService.js';

export type CreditTxRow = {
  id: string;
  type: 'GRANT' | 'CHARGE' | 'REFUND' | 'REFILL';
  amount: number;
  balance_after: number;
  action: string | null;
  reason_code: string | null;
  description: string | null;
  related_type: string | null;
  related_id: string | null;
  refund_of: string | null;
  created_at: Date;
};

const TX_COLUMNS = 'id, type, amount, balance_after, action, reason_code, description, related_type, related_id, refund_of, created_at';

/** Pure helper (unit tested): can the user pay, and what is missing? */
export function evaluateBalance(balance: number, cost: number) {
  return { ok: balance >= cost, required: cost, balance, shortBy: Math.max(0, cost - balance) };
}

/**
 * Pure helper (unit tested). How much of today's allowance is left, given the
 * day stamp stored on the row. A stamp from an earlier day means the allowance
 * has reset: yesterday's unused credits are gone, not added on top.
 */
export function dailyLeft(spent: number, spentDate: string | null, today: string, limit = DAILY_LIMIT) {
  const used = spentDate === today ? Math.min(spent, limit) : 0;
  return { used, left: limit - used, limit };
}

export function insufficientCredits(required: number, balance: number) {
  return new AppError('INSUFFICIENT_CREDITS', `You need ${required} credits for this. You have ${balance}.`, {
    details: { required, balance },
  });
}

export function dailyLimitReached(required: number, left: number) {
  return new AppError('DAILY_LIMIT_REACHED', `Daily limit reached. ${left} of ${DAILY_LIMIT} credits left today; this needs ${required}. Resets at midnight.`, {
    details: { required, left, limit: DAILY_LIMIT, resetAt: nextDailyResetDate() },
  });
}

/** Give the starting credits inside the register transaction. */
export async function grantCredits(client: pg.PoolClient, userId: string, amount: number, description: string): Promise<void> {
  const { rows } = await client.query<{ credits_balance: number }>(
    'UPDATE users SET credits_balance = credits_balance + $2 WHERE id = $1 RETURNING credits_balance',
    [userId, amount],
  );
  await client.query(
    `INSERT INTO credit_transactions (user_id, type, amount, balance_after, action, reason_code, description, idempotency_key)
     VALUES ($1,'GRANT',$2,$3,'STARTING_BALANCE','GRANT',$4,$5)`,
    [userId, amount, rows[0]!.credits_balance, description, `grant:start:${userId}`],
  );
}

export type ChargeInput = {
  userId: string;
  action: CreditAction;
  idempotencyKey: string;
  relatedType?: string;
  relatedId?: string;
  description?: string;
};

export type ChargeResult = { txId: string; amount: number; balanceAfter: number; alreadyCharged: boolean };

/**
 * Atomic charge (PRD 9.3). Pass a client to join an existing transaction,
 * otherwise the charge runs in its own.
 */
export async function chargeCredits(input: ChargeInput, client?: pg.PoolClient): Promise<ChargeResult> {
  const run = async (c: pg.PoolClient): Promise<ChargeResult> => {
    const cost = CREDIT_COSTS[input.action];
    const locked = await c.query<{ credits_balance: number; daily_spent: number; daily_spent_date: string | null }>(
      'SELECT credits_balance, daily_spent, daily_spent_date FROM users WHERE id = $1 FOR UPDATE',
      [input.userId],
    );
    if (!locked.rows[0]) throw new AppError('NOT_FOUND', 'User not found.');

    const existing = await c.query<{ id: string; amount: number; balance_after: number }>(
      'SELECT id, amount, balance_after FROM credit_transactions WHERE idempotency_key = $1',
      [input.idempotencyKey],
    );
    if (existing.rows[0]) {
      const e = existing.rows[0];
      return { txId: e.id, amount: Math.abs(e.amount), balanceAfter: e.balance_after, alreadyCharged: true };
    }

    const balance = locked.rows[0].credits_balance;
    if (balance < cost) throw insufficientCredits(cost, balance);

    // Daily allowance is checked inside the same lock, so two parallel requests
    // can never both slip past the last few credits of the day.
    const today = istDate();
    const day = dailyLeft(locked.rows[0].daily_spent, locked.rows[0].daily_spent_date, today);
    if (day.left < cost) throw dailyLimitReached(cost, day.left);

    const balanceAfter = balance - cost;
    await c.query('UPDATE users SET credits_balance = $2, daily_spent = $3, daily_spent_date = $4 WHERE id = $1', [
      input.userId,
      balanceAfter,
      day.used + cost,
      today,
    ]);
    const tx = await c.query<{ id: string }>(
      `INSERT INTO credit_transactions
         (user_id, type, amount, balance_after, action, reason_code, description, related_type, related_id, idempotency_key)
       VALUES ($1,'CHARGE',$2,$3,$4,$4,$5,$6,$7,$8) RETURNING id`,
      [
        input.userId,
        -cost,
        balanceAfter,
        input.action,
        input.description ?? ACTION_LABELS[input.action],
        input.relatedType ?? null,
        input.relatedId ?? null,
        input.idempotencyKey,
      ],
    );
    return { txId: tx.rows[0]!.id, amount: cost, balanceAfter, alreadyCharged: false };
  };
  return client ? run(client) : withTransaction(run);
}

export type RefundResult = { refunded: boolean; amount: number; message: string | null };

/**
 * Refund a charge once (unique key refund:<chargeId>). Writes the activity and
 * returns the text for the toast shown to the user.
 */
export async function refundCharge(chargeTxId: string, reason: RefundReason, description?: string): Promise<RefundResult> {
  return withTransaction(async (c) => {
    const chargeRes = await c.query<{ id: string; user_id: string; amount: number; action: string | null; related_type: string | null; related_id: string | null }>(
      "SELECT id, user_id, amount, action, related_type, related_id FROM credit_transactions WHERE id = $1 AND type = 'CHARGE'",
      [chargeTxId],
    );
    const charge = chargeRes.rows[0];
    if (!charge) return { refunded: false, amount: 0, message: null };

    await c.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [charge.user_id]);
    const already = await c.query('SELECT 1 FROM credit_transactions WHERE idempotency_key = $1', [`refund:${chargeTxId}`]);
    if (already.rowCount) return { refunded: false, amount: 0, message: null };

    const amount = Math.abs(charge.amount);
    // A refunded action must not eat today's allowance either, so the daily
    // counter is wound back when the refund happens on the same IST day.
    const upd = await c.query<{ credits_balance: number }>(
      `UPDATE users SET credits_balance = credits_balance + $2,
              daily_spent = CASE WHEN daily_spent_date = $3 THEN GREATEST(daily_spent - $2, 0) ELSE daily_spent END
       WHERE id = $1 RETURNING credits_balance`,
      [charge.user_id, amount, istDate()],
    );
    await c.query(
      `INSERT INTO credit_transactions
         (user_id, type, amount, balance_after, action, reason_code, description, related_type, related_id, refund_of, idempotency_key)
       VALUES ($1,'REFUND',$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        charge.user_id,
        amount,
        upd.rows[0]!.credits_balance,
        charge.action,
        reason,
        description ?? `Refund because ${REFUND_REASON_TEXT[reason]}`,
        charge.related_type,
        charge.related_id,
        chargeTxId,
        `refund:${chargeTxId}`,
      ],
    );
    const message = `We refunded ${amount} credits because ${REFUND_REASON_TEXT[reason]}.`;
    await recordActivity(charge.user_id, 'CREDITS_REFUNDED', message, { amount, reason, action: charge.action }, c);
    return { refunded: true, amount, message };
  });
}

/** Cheap pre-check used before expensive work, so users are not charged for work we cannot start. */
export async function assertCanAfford(userId: string, cost: number): Promise<void> {
  const { rows } = await pool.query<{ credits_balance: number; daily_spent: number; daily_spent_date: string | null }>(
    'SELECT credits_balance, daily_spent, daily_spent_date FROM users WHERE id = $1',
    [userId],
  );
  const balance = rows[0]?.credits_balance ?? 0;
  if (balance < cost) throw insufficientCredits(cost, balance);
  const day = dailyLeft(rows[0]?.daily_spent ?? 0, rows[0]?.daily_spent_date ?? null, istDate());
  if (day.left < cost) throw dailyLimitReached(cost, day.left);
}

/**
 * Monthly refill (PRD 9.5): when the IST month changes, top up to 200 if below.
 * No background job: it runs lazily on login and GET /me.
 */
export async function maybeRefill(userId: string): Promise<{ refilled: number }> {
  const month = istMonth();
  const quick = await pool.query<{ last_refill_month: string | null }>('SELECT last_refill_month FROM users WHERE id = $1', [userId]);
  if (!quick.rows[0] || quick.rows[0].last_refill_month === month) return { refilled: 0 };

  return withTransaction(async (c) => {
    const { rows } = await c.query<{ credits_balance: number; last_refill_month: string | null }>(
      'SELECT credits_balance, last_refill_month FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    const u = rows[0];
    if (!u || u.last_refill_month === month) return { refilled: 0 };

    let refilled = 0;
    if (u.credits_balance < REFILL_TARGET) {
      refilled = REFILL_TARGET - u.credits_balance;
      await c.query('UPDATE users SET credits_balance = $2 WHERE id = $1', [userId, REFILL_TARGET]);
      await c.query(
        `INSERT INTO credit_transactions (user_id, type, amount, balance_after, action, reason_code, description, idempotency_key)
         VALUES ($1,'REFILL',$2,$3,'MONTHLY_REFILL','REFILL','Monthly refill',$4)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [userId, refilled, REFILL_TARGET, `refill:${userId}:${month}`],
      );
      await recordActivity(userId, 'CREDITS_REFILLED', `Monthly refill: +${refilled} credits`, { amount: refilled, month }, c);
    }
    await c.query('UPDATE users SET last_refill_month = $2 WHERE id = $1', [userId, month]);
    return { refilled };
  });
}

export async function getCreditsOverview(userId: string) {
  const { rows } = await pool.query<{ credits_balance: number; daily_spent: number; daily_spent_date: string | null }>(
    'SELECT credits_balance, daily_spent, daily_spent_date FROM users WHERE id = $1',
    [userId],
  );
  const day = dailyLeft(rows[0]?.daily_spent ?? 0, rows[0]?.daily_spent_date ?? null, istDate());
  return {
    balance: rows[0]?.credits_balance ?? 0,
    dailyLimit: day.limit,
    dailyUsed: day.used,
    dailyLeft: day.left,
    nextDailyResetAt: nextDailyResetDate(),
    nextRefillAt: nextRefillDate(),
    refillTarget: REFILL_TARGET,
    costs: (Object.keys(CREDIT_COSTS) as CreditAction[]).map((a) => ({ action: a, label: ACTION_LABELS[a], cost: CREDIT_COSTS[a] })),
  };
}

export type TxFilter = 'all' | 'charges' | 'refunds' | 'refills';

export async function listTransactions(userId: string, filter: TxFilter, page: number, limit: number) {
  const types: Record<TxFilter, string[] | null> = {
    all: null,
    charges: ['CHARGE'],
    refunds: ['REFUND'],
    refills: ['REFILL', 'GRANT'],
  };
  const t = types[filter];
  const where = t ? 'WHERE user_id = $1 AND type = ANY($2)' : 'WHERE user_id = $1';
  const params: unknown[] = t ? [userId, t] : [userId];
  const total = await pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM credit_transactions ${where}`, params);
  const items = await pool.query<CreditTxRow>(
    `SELECT ${TX_COLUMNS} FROM credit_transactions ${where} ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  return { items: items.rows, total: total.rows[0]!.n, page, limit };
}

/**
 * What the user can actually spend right now: the smaller of the monthly
 * balance and what is left of today's allowance. The UI uses this to enable or
 * disable paid actions, so a button is never offered that the server refuses.
 */
export async function spendableNow(userId: string): Promise<{ balance: number; dailyLeft: number; dailyLimit: number; spendable: number }> {
  const { rows } = await pool.query<{ credits_balance: number; daily_spent: number; daily_spent_date: string | null }>(
    'SELECT credits_balance, daily_spent, daily_spent_date FROM users WHERE id = $1',
    [userId],
  );
  const balance = rows[0]?.credits_balance ?? 0;
  const day = dailyLeft(rows[0]?.daily_spent ?? 0, rows[0]?.daily_spent_date ?? null, istDate());
  return { balance, dailyLeft: day.left, dailyLimit: day.limit, spendable: Math.min(balance, day.left) };
}
