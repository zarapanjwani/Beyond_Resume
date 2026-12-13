import type { Queryable } from '../db/pool.js';
import { pool } from '../db/pool.js';
import { logger } from '../config/logger.js';

export type ActivityType =
  | 'ACCOUNT_CREATED'
  | 'RESUME_UPLOADED'
  | 'RESUME_UPDATED'
  | 'RESUME_DELETED'
  | 'RESUME_BUILT'
  | 'ROLES_GENERATED'
  | 'ROLE_SELECTED'
  | 'JD_MATCH_DONE'
  | 'RESUME_TAILORED'
  | 'JOB_SEARCH'
  | 'ROADMAP_CREATED'
  | 'INTERVIEW_STARTED'
  | 'INTERVIEW_COMPLETED'
  | 'INTERVIEW_ENDED_EARLY'
  | 'CHAT_STARTED'
  | 'CREDITS_REFUNDED'
  | 'CREDITS_REFILLED'
  | 'PROFILE_UPDATED'
  | 'FEATURE_EXPLORED';

/**
 * The one helper every module uses to write to the activity feed (PRD 8.2).
 * Pass a transaction client to make the activity part of the same transaction.
 * Activity logging must never break the main action, so errors are swallowed
 * when running on the shared pool.
 */
export async function recordActivity(
  userId: string,
  type: ActivityType,
  title: string,
  meta: Record<string, unknown> = {},
  db: Queryable = pool,
): Promise<void> {
  const run = () => db.query('INSERT INTO activities (user_id, type, title, meta) VALUES ($1,$2,$3,$4)', [userId, type, title, JSON.stringify(meta)]);
  if (db === pool) {
    try {
      await run();
    } catch (err) {
      logger.warn({ err, type }, 'Failed to record activity');
    }
  } else {
    await run();
  }
}

export const EXPLORABLE_MODULES = ['resume', 'jd-match', 'career', 'interview', 'chatbot', 'credits'] as const;

/** First visit to a module is recorded once per module. */
export async function recordFeatureExplored(userId: string, module: (typeof EXPLORABLE_MODULES)[number]): Promise<void> {
  const exists = await pool.query(`SELECT 1 FROM activities WHERE user_id=$1 AND type='FEATURE_EXPLORED' AND meta->>'module'=$2 LIMIT 1`, [userId, module]);
  if (exists.rowCount) return;
  const labels: Record<string, string> = {
    resume: 'Resume',
    'jd-match': 'JD Match',
    career: 'Career and Roadmap',
    interview: 'Interview',
    chatbot: 'AI Chatbot',
    credits: 'Credits',
  };
  await recordActivity(userId, 'FEATURE_EXPLORED', `Explored ${labels[module]}`, { module });
}
