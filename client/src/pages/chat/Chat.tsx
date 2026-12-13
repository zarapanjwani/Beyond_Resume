import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Menu, Pencil, Plus, Trash2, X } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, ConfirmDialog, ErrorState, Input, Modal, Skeleton, useToast } from '@/components/ui';
import { Conversation } from '@/components/chat/Conversation';
import { api } from '@/services/api';
import { keys, useMutation, useQuery, useQueryClient } from '@/services/queries';
import type { ChatConversation } from '@/services/types';
import { cx, timeAgo } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';

const t = S.chat;

export default function Chat() {
  useDocumentTitle(t.title);
  useExplore('chatbot');
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [drawer, setDrawer] = useState(false);
  // The conversation view is rebuilt when the user picks another chat, but not when the first message of a new chat
  // creates it (that would cancel the reply that is streaming in).
  const created = useRef<string | null>(null);
  const first = useRef(true);
  const [seed, setSeed] = useState(0);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (id && created.current === id) { created.current = null; return; }
    setSeed((n) => n + 1);
  }, [id]);
  const list = useQuery({ queryKey: keys.chats, queryFn: async () => (await api.get<{ items: ChatConversation[] }>('/chat/conversations')).items });
  const [renaming, setRenaming] = useState<ChatConversation | null>(null);
  const [deleting, setDeleting] = useState<ChatConversation | null>(null);
  const [title, setTitle] = useState('');

  const rename = useMutation({ mutationFn: () => api.patch(`/chat/conversations/${renaming!.id}`, { title }), onSuccess: () => { qc.invalidateQueries({ queryKey: keys.chats }); setRenaming(null); }, onError: (e) => toast.error(errorText(e)) });
  const del = useMutation({ mutationFn: () => api.del(`/chat/conversations/${deleting!.id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: keys.chats }); if (deleting!.id === id) nav('/chatbot'); setDeleting(null); toast.success(t.deleted); }, onError: (e) => toast.error(errorText(e)) });

  const sidebar = (
    <nav aria-label={t.conversations} className="flex h-full flex-col">
      <div className="border-b border-border p-3"><Button className="w-full" icon={<Plus className="h-4 w-4" />} onClick={() => { nav('/chatbot'); setDrawer(false); }}>{t.newChat}</Button></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {list.isLoading ? <Skeleton className="m-2 h-24" /> : list.isError ? <ErrorState onRetry={() => list.refetch()} className="m-2" /> : !list.data?.length ? <p className="p-3 text-sm text-muted">{t.emptyList}</p> : (
          <ul className="space-y-0.5">{list.data.map((c) => (
            <li key={c.id} className={cx('group relative flex items-center rounded-lg transition-colors', c.id === id ? 'bg-primary-soft before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gilt' : 'hover:bg-surface-2')}>
              <button type="button" onClick={() => { nav(`/chatbot/${c.id}`); setDrawer(false); }} aria-current={c.id === id ? 'page' : undefined} className="min-w-0 flex-1 px-3 py-2 text-left">
                <div className={cx('truncate text-sm', c.id === id ? 'font-semibold text-primary' : 'font-medium')}>{c.title}</div><div className="text-xs text-muted">{timeAgo(c.updatedAt)}</div></button>
              <button type="button" aria-label={`${t.rename}: ${c.title}`} onClick={() => { setRenaming(c); setTitle(c.title); }} className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition hover:bg-surface hover:text-fg"><Pencil className="h-3.5 w-3.5" aria-hidden /></button>
              <button type="button" aria-label={`${S.common.delete}: ${c.title}`} onClick={() => setDeleting(c)} className="mr-1 flex h-8 w-8 items-center justify-center rounded-md text-muted transition hover:bg-danger-soft hover:text-danger"><Trash2 className="h-3.5 w-3.5" aria-hidden /></button>
            </li>))}</ul>)}
      </div>
    </nav>
  );

  return (
    <div className="card flex h-[calc(100dvh-8.5rem)] min-h-[30rem] overflow-hidden p-0">
      <aside className="hidden w-72 shrink-0 border-r border-border bg-surface-2/40 lg:block">{sidebar}</aside>
      {drawer && (<div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-scrim/55" onClick={() => setDrawer(false)} aria-hidden />
        <div role="dialog" aria-modal="true" aria-label={t.conversations} className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-border bg-surface shadow-lift"><button type="button" onClick={() => setDrawer(false)} aria-label={S.common.close} className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-2"><X className="h-4 w-4" aria-hidden /></button>{sidebar}</div></div>)}
      <section data-tour="chat-area" className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2 lg:hidden"><button type="button" onClick={() => setDrawer(true)} aria-label={t.openList} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-2"><Menu className="h-5 w-5" aria-hidden /></button><span className="truncate font-serif text-base">{list.data?.find((c) => c.id === id)?.title ?? t.title}</span></div>
        <Conversation key={seed} id={id} onCreated={(cid) => { created.current = cid; nav(`/chatbot/${cid}`, { replace: true }); }} />
      </section>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title={t.rename} footer={<><Button variant="secondary" onClick={() => setRenaming(null)}>{S.common.cancel}</Button><Button loading={rename.isPending} disabled={!title.trim()} onClick={() => rename.mutate()}>{t.renameSave}</Button></>}>
        <Input label={t.renameLabel} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && title.trim()) rename.mutate(); }} />
      </Modal>
      <ConfirmDialog open={!!deleting} title={t.deleteTitle} message={t.deleteBody} confirmLabel={S.common.delete} danger loading={del.isPending} onConfirm={() => del.mutate()} onClose={() => setDeleting(null)} />
    </div>
  );
}
