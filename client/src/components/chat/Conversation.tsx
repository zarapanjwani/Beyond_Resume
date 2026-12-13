import { useCallback, useEffect, useRef, useState } from 'react';
import { m as mo } from 'motion/react';
import { MessageSquare, RefreshCw, Send, Square } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, ErrorState, IconTile, Skeleton, useToast } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { ApiError, api } from '@/services/api';
import { keys, useQuery, useQueryClient } from '@/services/queries';
import type { ChatConversation, ChatMessage } from '@/services/types';
import { cx } from '@/utils/format';
import { errorText, friendlyMessage } from '@/hooks/useApiError';

const t = S.chat;
const MAX = 2000;
type SseEvent = { type: 'start'; userMessageId: string } | { type: 'delta'; text: string } | { type: 'done'; messageId: string; provider: string; title: string } | { type: 'stopped'; messageId: string | null } | { type: 'error'; code: string; message: string; messageId?: string | null };

/** The message list and the input box. Used by the full Chatbot page and by the floating assistant. */
export function Conversation({ id, onCreated, compact = false }: { id?: string; onCreated: (id: string) => void; compact?: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const history = useQuery({ queryKey: id ? keys.chatMessages(id) : ['chat', 'none'], queryFn: async () => (await api.get<{ items: ChatMessage[] }>(`/chat/conversations/${id}/messages`)).items, enabled: Boolean(id), staleTime: 0 });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const skipLoad = useRef(false);
  const busy = streaming !== null;

  useEffect(() => { if (history.data && !skipLoad.current) setMessages(history.data); }, [history.data]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: busy ? 'auto' : 'smooth' }); }, [messages, streaming, busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const run = useCallback(async (conversationId: string, body: { content?: string; regenerate?: boolean }) => {
    setError(''); setStreaming(''); skipLoad.current = true;
    const ctl = new AbortController(); abort.current = ctl;
    let acc = ''; let userMsg: ChatMessage | null = null;
    if (body.content) { userMsg = { id: `tmp-${Date.now()}`, role: 'user', content: body.content, stopped: false, provider: null, createdAt: new Date().toISOString() }; setMessages((m) => [...m, userMsg!]); }
    const finish = (final: ChatMessage | null) => { if (final) setMessages((m) => [...m, final]); setStreaming(null); abort.current = null; skipLoad.current = false; qc.invalidateQueries({ queryKey: keys.chats }); qc.invalidateQueries({ queryKey: keys.chatMessages(conversationId) }); };
    try {
      const res = await api.raw('POST', `/chat/conversations/${conversationId}/messages`, { body, signal: ctl.signal });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new ApiError('CHAT', res.status === 429 ? t.limitReached : j?.error?.message ?? S.common.somethingWrong, res.status);
      }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      let ended = false;
      while (!ended) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n'); buf = parts.pop() ?? '';
        for (const part of parts) {
          const line = part.split('\n').find((l) => l.startsWith('data: ')); if (!line) continue;
          let ev: SseEvent; try { ev = JSON.parse(line.slice(6)) as SseEvent; } catch { continue; }
          if (ev.type === 'delta') { acc += ev.text; setStreaming(acc); }
          else if (ev.type === 'done') { finish({ id: ev.messageId, role: 'assistant', content: acc, stopped: false, provider: ev.provider, createdAt: new Date().toISOString() }); ended = true; }
          else if (ev.type === 'stopped') { finish(acc ? { id: ev.messageId ?? `s-${Date.now()}`, role: 'assistant', content: acc, stopped: true, provider: null, createdAt: new Date().toISOString() } : null); ended = true; }
          else if (ev.type === 'error') { setError(friendlyMessage(ev.code, ev.message)); finish(acc ? { id: ev.messageId ?? `e-${Date.now()}`, role: 'assistant', content: acc, stopped: true, provider: null, createdAt: new Date().toISOString() } : null); ended = true; }
        }
      }
      if (!ended) finish(acc ? { id: `p-${Date.now()}`, role: 'assistant', content: acc, stopped: true, provider: null, createdAt: new Date().toISOString() } : null);
    } catch (e) {
      if ((e as Error).name === 'AbortError') { finish(acc ? { id: `s-${Date.now()}`, role: 'assistant', content: acc, stopped: true, provider: null, createdAt: new Date().toISOString() } : null); return; }
      setError(errorText(e)); if (userMsg) setText(body.content ?? '');
      setMessages((m) => (userMsg ? m.filter((x) => x.id !== userMsg!.id) : m)); setStreaming(null); abort.current = null; skipLoad.current = false;
      toast.error(errorText(e));
    }
  }, [qc, toast]);

  const send = async (raw?: string) => {
    const content = (raw ?? text).trim();
    if (busy) return;
    if (!content) return setError(t.emptyMessage);
    if (content.length > MAX) return setError(t.tooLong(MAX));
    setText(''); setError('');
    let cid = id;
    if (!cid) {
      try { cid = (await api.post<ChatConversation>('/chat/conversations', {})).id; } catch (e) { setText(content); return setError(errorText(e)); }
      skipLoad.current = true;
    }
    const conv = cid;
    const p = run(conv, { content });
    if (!id) onCreated(conv);
    await p;
  };
  const regenerate = () => { if (id && !busy) { setMessages((m) => (m.length && m[m.length - 1]!.role === 'assistant' ? m.slice(0, -1) : m)); void run(id, { regenerate: true }); } };

  const last = messages[messages.length - 1];
  const canRegen = !busy && last?.role === 'assistant';

  return (
    <>
      <div className={cx('min-h-0 flex-1 overflow-y-auto', compact ? 'px-3 py-4' : 'px-4 py-6')} role="log" aria-live="polite" aria-busy={busy}>
        <div className="mx-auto max-w-3xl space-y-6">
          {id && history.isLoading && !messages.length ? <Skeleton className="h-40" /> : id && history.isError ? <ErrorState onRetry={() => history.refetch()} /> : !messages.length && !busy ? (
            <div className={cx('flex flex-col items-center text-center', compact ? 'pt-2' : 'pt-10')}>
              <div className="relative mb-5"><span className="absolute -inset-2 rounded-3xl border border-dashed border-rule" aria-hidden /><IconTile size="xl" tone="gilt"><MessageSquare className="h-6 w-6" aria-hidden /></IconTile></div>
              {compact ? <h2 className="font-serif text-lg">{t.welcomeTitle}</h2> : <h1 className="text-2xl">{t.welcomeTitle}</h1>}<p className="mt-2 max-w-md text-sm text-muted">{t.welcomeBody}</p>
              <div className={cx('mt-6 grid w-full gap-2', !compact && 'sm:grid-cols-2')}>{(compact ? t.suggestions.slice(0, 3) : t.suggestions).map((s) => <button key={s} type="button" onClick={() => send(s)} className="card card-interactive p-3 text-left text-sm">{s}</button>)}</div>
            </div>
          ) : messages.map((m) => <Bubble key={m.id} m={m} />)}
          {busy && <Bubble m={{ id: 'live', role: 'assistant', content: streaming ?? '', stopped: false, provider: null, createdAt: '' }} live />}
          <div ref={endRef} />
        </div>
      </div>
      <div className={cx('border-t border-border bg-surface', compact ? 'px-3 py-2' : 'px-4 py-3')}>
        <div className="mx-auto max-w-3xl">
          {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="chat-input" className="sr-only">{t.inputLabel}</label>
              <textarea id="chat-input" rows={1} value={text} placeholder={t.placeholder} maxLength={MAX + 200} disabled={busy}
                onChange={(e) => { setText(e.target.value); setError(''); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
                className="input-base block max-h-40 resize-none" />
              {text.length > MAX - 200 && <div className={cx('mt-1 text-right text-xs', text.length > MAX ? 'text-danger' : 'text-muted', 'tabular-nums')}>{text.length}/{MAX}</div>}
            </div>
            {busy ? <Button variant="secondary" icon={<Square className="h-4 w-4" />} onClick={() => abort.current?.abort()}>{t.stop}</Button>
              : <>{canRegen && <Button variant="secondary" aria-label={t.regenerate} icon={<RefreshCw className="h-4 w-4" />} onClick={regenerate}><span className={compact ? 'hidden' : 'hidden sm:inline'}>{t.regenerate}</span></Button>}
                <Button aria-label={t.send} icon={<Send className="h-4 w-4" />} disabled={!text.trim()} onClick={() => send()}><span className={compact ? 'hidden' : 'hidden sm:inline'}>{t.send}</span></Button></>}
          </div>
          {!compact && <p className="mt-2 text-center text-xs text-muted">{t.disclaimer}</p>}
        </div>
      </div>
    </>
  );
}

function Bubble({ m, live }: { m: ChatMessage; live?: boolean }) {
  const mine = m.role === 'user';
  // Rise in once when a message first appears in this session (the user's own send, the reply starting).
  // Streaming deltas re-render the same keyed element, so they never replay this; saved history settles in place.
  const fresh = live || (mine && m.id.startsWith('tmp-'));
  return (
    <mo.div className={cx('flex', mine ? 'justify-end' : 'justify-start')} initial={fresh ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 0.8, 0.24, 1] }}>
      <div className={cx('min-w-0 max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[85%]', mine ? 'rounded-br-md bg-primary text-primary-fg' : 'rounded-bl-md border border-border border-l-2 border-l-gilt/70 bg-surface text-fg')}>
        <span className="sr-only">{mine ? t.you : t.assistant}: </span>
        {mine ? <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p> : live && !m.content ? <p className="text-sm italic text-muted">{t.thinking}</p> : <Markdown text={m.content} />}
        {m.stopped && <p className={cx('mt-1 text-xs', mine ? 'text-primary-fg/75' : 'text-muted')}>{t.stopped}</p>}
      </div>
    </mo.div>
  );
}
