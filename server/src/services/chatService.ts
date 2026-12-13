import { pool } from '../db/pool.js';
import { experienceText } from '../schemas/profile.js';
import { AppError, notFound } from '../utils/errors.js';
import { streamText } from '../ai/client.js';
import { chatPrompt } from '../ai/prompts/chat.js';
import type { ChatMessage } from '../ai/types.js';
import { getLatestResume } from './resumeService.js';
import { getProfile } from './profileService.js';
import { recordActivity } from './activityService.js';

export type ConversationRow = { id: string; title: string; created_at: Date; updated_at: Date };
export type MessageRow = { id: string; role: 'user' | 'assistant'; content: string; stopped: boolean; provider: string | null; created_at: Date };

const convDto = (c: ConversationRow) => ({ id: c.id, title: c.title, createdAt: c.created_at, updatedAt: c.updated_at });
const msgDto = (m: MessageRow) => ({ id: m.id, role: m.role, content: m.content, stopped: m.stopped, provider: m.provider, createdAt: m.created_at });

export async function listConversations(userId: string) {
  const { rows } = await pool.query<ConversationRow>('SELECT id, title, created_at, updated_at FROM chat_conversations WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 100', [userId]);
  return rows.map(convDto);
}

export async function createConversation(userId: string, title?: string) {
  const { rows } = await pool.query<ConversationRow>('INSERT INTO chat_conversations (user_id, title) VALUES ($1,$2) RETURNING id, title, created_at, updated_at', [userId, title?.trim() || 'New chat']);
  return convDto(rows[0]!);
}

export async function requireConversation(userId: string, id: string): Promise<ConversationRow> {
  const { rows } = await pool.query<ConversationRow>('SELECT id, title, created_at, updated_at FROM chat_conversations WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!rows[0]) throw notFound('Conversation not found.');
  return rows[0];
}

export async function renameConversation(userId: string, id: string, title: string) {
  const { rows } = await pool.query<ConversationRow>('UPDATE chat_conversations SET title=$3 WHERE id=$1 AND user_id=$2 RETURNING id, title, created_at, updated_at', [id, userId, title]);
  if (!rows[0]) throw notFound('Conversation not found.');
  return convDto(rows[0]);
}

export async function deleteConversation(userId: string, id: string) {
  const r = await pool.query('DELETE FROM chat_conversations WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!r.rowCount) throw notFound('Conversation not found.');
}

export async function listMessages(userId: string, id: string) {
  await requireConversation(userId, id);
  const { rows } = await pool.query<MessageRow>('SELECT id, role, content, stopped, provider, created_at FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at ASC, id ASC', [id]);
  return rows.map(msgDto);
}

/** Rule-based title from the first message (no AI call needed). */
export function titleFromMessage(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 7).join(' ');
  const t = words.length > 50 ? `${words.slice(0, 47)}...` : words;
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'New chat';
}

export const RECENT_LIMIT = 12;

/** Last 12 messages go to AI in full; older ones become a short rule-based summary. */
export function splitHistory(all: ChatMessage[]): { recent: ChatMessage[]; olderSummary: string | null } {
  if (all.length <= RECENT_LIMIT) return { recent: all, olderSummary: null };
  const older = all.slice(0, all.length - RECENT_LIMIT);
  const topics = older.filter((m) => m.role === 'user').slice(-6).map((m) => `- ${m.content.replace(/\s+/g, ' ').slice(0, 100)}`);
  return { recent: all.slice(-RECENT_LIMIT), olderSummary: topics.length ? `Earlier in this conversation the user asked about:\n${topics.join('\n')}` : null };
}

/**
 * Background facts the chatbot knows about the user. Only safe information: name, skills, projects, education,
 * target role, roadmap, interviews, job checks and saved jobs. Never phone, email, links, address or file names.
 */
export async function buildChatContext(userId: string, name?: string): Promise<string> {
  const [resume, profile, roadmap, jd, interviews, lastInterview, jdCount, apps, roles, credits] = await Promise.all([
    getLatestResume(userId),
    getProfile(userId),
    pool.query<{ role: string; roadmap: { readinessLevel?: string; missingSkills?: string[]; phases?: Array<{ title: string }> } }>('SELECT role, roadmap FROM roadmaps WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [userId]),
    pool.query<{ jd_title: string | null; match_score: number | null; result: { missing?: string[] } | null }>("SELECT jd_title, match_score, result FROM jd_matches WHERE user_id=$1 AND status='completed' ORDER BY created_at DESC LIMIT 1", [userId]),
    pool.query<{ completed: number; started: number; avg: string | null }>(
      "SELECT COUNT(*) FILTER (WHERE status='completed')::int AS completed, COUNT(*) FILTER (WHERE status IN ('in_progress','completed','incomplete'))::int AS started, AVG(overall_score) FILTER (WHERE status='completed' AND overall_score IS NOT NULL) AS avg FROM interview_sessions WHERE user_id=$1",
      [userId],
    ),
    pool.query<{ role: string; difficulty: string; overall_score: string | null }>("SELECT role, difficulty, overall_score FROM interview_sessions WHERE user_id=$1 AND status='completed' ORDER BY COALESCE(ended_at, created_at) DESC LIMIT 1", [userId]),
    pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM jd_matches WHERE user_id=$1 AND status='completed'", [userId]),
    pool.query<{ title: string; company: string }>("SELECT j.title, j.company FROM saved_jobs s JOIN jobs j ON j.id = s.job_id WHERE s.user_id=$1 AND j.status='active' ORDER BY s.created_at DESC LIMIT 5", [userId]),
    pool.query<{ roles: Array<{ role?: string; title?: string }> }>('SELECT roles FROM career_recommendations WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [userId]),
    pool.query<{ credits_balance: number }>('SELECT credits_balance FROM users WHERE id=$1', [userId]),
  ]);
  const lines: string[] = [];
  const first = name?.trim();
  if (first) lines.push(`Name: ${first}`);
  if (resume) {
    lines.push(`Skills: ${resume.skills.join(', ') || 'none listed'}`);
    if (resume.projects.length) lines.push(`Projects: ${resume.projects.map((p) => `${p.title} (${p.tech_stack.join(', ') || 'no tech listed'})`).join('; ')}`);
  } else lines.push('The user has not uploaded a resume yet.');
  if (profile.degree) lines.push(`Education: ${profile.degree}${profile.fieldOfStudy ? ` in ${profile.fieldOfStudy}` : ''}${profile.graduationYear ? `, graduating ${profile.graduationYear}` : ''}`);
  if (profile.experienceLevel) lines.push(`Experience level: ${experienceText(profile.experienceLevel)}`);
  lines.push(`Target role: ${profile.targetRole ?? 'not chosen yet'}`);
  const topRoles = (roles.rows[0]?.roles ?? []).map((r) => r.role ?? r.title).filter(Boolean);
  if (topRoles.length) lines.push(`Top roles suggested by the app: ${topRoles.join(', ')}`);
  const r = roadmap.rows[0];
  if (r) lines.push(`Latest roadmap: ${r.role}, readiness ${r.roadmap.readinessLevel ?? 'unknown'}, skills to learn: ${(r.roadmap.missingSkills ?? []).join(', ')}; phases: ${(r.roadmap.phases ?? []).map((p) => p.title).join(' > ')}`);
  const iv = interviews.rows[0];
  if (iv) {
    const li = lastInterview.rows[0];
    lines.push(`Mock interviews: ${iv.completed} completed, ${iv.started} started${iv.avg ? `, average score ${Math.round(Number(iv.avg))}%` : ''}${li ? `; last one: ${li.role} (${li.difficulty})${li.overall_score ? `, score ${Math.round(Number(li.overall_score))}%` : ''}` : ''}`);
  }
  const j = jd.rows[0];
  if (j) lines.push(`JD matches done: ${jdCount.rows[0]?.n ?? 1}. Latest: ${j.jd_title ?? 'a job'} scored ${j.match_score ?? '?'}%, missing: ${(j.result?.missing ?? []).join(', ') || 'none'}`);
  if (apps.rows.length) lines.push(`Saved jobs (latest): ${apps.rows.map((a) => `${a.title} at ${a.company}`).join('; ')}`);
  lines.push(`Credits left: ${credits.rows[0]?.credits_balance ?? 0}`);
  return lines.join('\n');
}

export type ChatStreamEvent =
  | { type: 'start'; userMessageId: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; messageId: string; provider: string; title: string }
  | { type: 'stopped'; messageId: string | null }
  | { type: 'error'; code: string; message: string; messageId?: string | null };

/**
 * Streams an assistant answer. Saves the user message first, then the (possibly partial) answer.
 * `signal` aborts when the client presses Stop or disconnects; the partial text is kept with stopped = true.
 */
export async function* streamReply(
  user: { id: string; name: string; email: string },
  conversationId: string,
  input: { content?: string; regenerate: boolean },
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const conv = await requireConversation(user.id, conversationId);

  let userMessageId: string;
  if (input.regenerate) {
    // Drop the last assistant answer (if any) and answer the last user message again.
    await pool.query(
      `DELETE FROM chat_messages WHERE id = (SELECT id FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at DESC, id DESC LIMIT 1) AND role='assistant'`,
      [conversationId],
    );
    const last = await pool.query<{ id: string; role: string }>('SELECT id, role FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at DESC, id DESC LIMIT 1', [conversationId]);
    if (!last.rows[0] || last.rows[0].role !== 'user') throw new AppError('VALIDATION_ERROR', 'There is nothing to regenerate.');
    userMessageId = last.rows[0].id;
  } else {
    const ins = await pool.query<{ id: string }>("INSERT INTO chat_messages (conversation_id, role, content) VALUES ($1,'user',$2) RETURNING id", [conversationId, input.content!]);
    userMessageId = ins.rows[0]!.id;
    const count = await pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM chat_messages WHERE conversation_id=$1 AND role='user'", [conversationId]);
    if (count.rows[0]!.n === 1) {
      await pool.query("UPDATE chat_conversations SET title=$2 WHERE id=$1 AND title='New chat'", [conversationId, titleFromMessage(input.content!)]);
      await recordActivity(user.id, 'CHAT_STARTED', 'Started a chat with the AI Chatbot', { conversationId });
    }
  }
  yield { type: 'start', userMessageId };

  const all = (await pool.query<{ role: 'user' | 'assistant'; content: string }>('SELECT role, content FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at ASC, id ASC', [conversationId])).rows;
  const { recent, olderSummary } = splitHistory(all);
  const baseContext = await buildChatContext(user.id, user.name);
  const context = olderSummary ? `${baseContext}\n\n${olderSummary}` : baseContext;

  let full = '';
  let provider = '';
  const save = async (stopped: boolean) => {
    if (!full.trim()) return null;
    const ins = await pool.query<{ id: string }>("INSERT INTO chat_messages (conversation_id, role, content, stopped, provider) VALUES ($1,'assistant',$2,$3,$4) RETURNING id", [conversationId, full, stopped, provider || null]);
    await pool.query('UPDATE chat_conversations SET updated_at = now() WHERE id=$1', [conversationId]);
    return ins.rows[0]!.id;
  };

  try {
    for await (const ev of streamText({ task: 'chat', system: chatPrompt.system, context, history: recent, redaction: { email: user.email }, signal })) {
      if (ev.type === 'delta') {
        full += ev.text;
        yield { type: 'delta', text: ev.text };
      } else provider = ev.provider;
    }
    if (signal.aborted) {
      yield { type: 'stopped', messageId: await save(true) };
      return;
    }
    const messageId = await save(false);
    const title = (await pool.query<{ title: string }>('SELECT title FROM chat_conversations WHERE id=$1', [conversationId])).rows[0]?.title ?? conv.title;
    if (!messageId) {
      yield { type: 'error', code: 'AI_UNAVAILABLE', message: 'No reply came back. Please try again.' };
      return;
    }
    yield { type: 'done', messageId, provider, title };
  } catch (err) {
    const messageId = await save(true).catch(() => null);
    const e = err instanceof AppError ? err : new AppError('INTERNAL', 'Something went wrong. Please try again.');
    yield { type: 'error', code: e.code, message: e.code === 'AI_UNAVAILABLE' ? 'The assistant is busy right now. Please try again in a moment.' : e.message, messageId };
  }
}
