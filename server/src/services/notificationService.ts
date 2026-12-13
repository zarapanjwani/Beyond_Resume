import { pool } from '../db/pool.js';

/** Only events worth a nudge. Everything comes from the activity feed, nothing is stored twice. */
const NOTIFY_TYPES = ['RESUME_BUILT', 'JD_MATCH_DONE', 'RESUME_TAILORED', 'ROADMAP_CREATED', 'INTERVIEW_COMPLETED', 'CREDITS_REFUNDED', 'CREDITS_REFILLED'];

type Row = { id: string; type: string; title: string; created_at: Date };

export async function listNotifications(userId: string) {
  const [items, user] = await Promise.all([
    pool.query<Row>('SELECT id, type, title, created_at FROM activities WHERE user_id=$1 AND type = ANY($2) ORDER BY created_at DESC LIMIT 15', [userId, NOTIFY_TYPES]),
    pool.query<{ notifications_read_at: Date }>('SELECT notifications_read_at FROM users WHERE id=$1', [userId]),
  ]);
  const readAt = user.rows[0]?.notifications_read_at ?? new Date(0);
  const list = items.rows.map((r) => ({ id: r.id, type: r.type, title: r.title, createdAt: r.created_at, unread: r.created_at > readAt }));
  return { items: list, unread: list.filter((n) => n.unread).length };
}

export async function markNotificationsRead(userId: string) {
  await pool.query('UPDATE users SET notifications_read_at = now() WHERE id=$1', [userId]);
}
