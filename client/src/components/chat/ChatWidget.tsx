import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { ExternalLink, MessageSquare, Plus, X } from 'lucide-react';
import { S } from '@/content/strings';
import { Conversation } from '@/components/chat/Conversation';

const KEY = 'cp_widget_chat';
const iconBtn = 'flex h-8 w-8 items-center justify-center rounded-lg text-sidebar-muted transition hover:bg-[rgb(255_255_255/0.08)] hover:text-sidebar-fg';
const read = () => { try { return sessionStorage.getItem(KEY) || undefined; } catch { return undefined; } };
const write = (v?: string) => { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* storage can be blocked */ } };

/**
 * A round chat button at the bottom right. It opens a small assistant on top of any page,
 * with a link to the full Chatbot page. The conversation is kept for this browser tab.
 */
export function ChatWidget() {
  const t = S.chat;
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | undefined>(read);
  const [seed, setSeed] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // The full Chatbot page already is the chat.
  if (loc.pathname.startsWith('/chatbot')) return null;

  const fresh = () => { write(undefined); setId(undefined); setSeed((n) => n + 1); };

  return (
    <>
      <AnimatePresence>
      {open && (
        <m.section role="dialog" aria-label={t.widgetTitle}
          initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.16 } }}
          className="fixed inset-x-3 bottom-36 z-40 flex h-[min(34rem,calc(100dvh-11rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-pop sm:inset-x-auto sm:right-5 sm:w-[23rem] lg:bottom-24">
          <header className="flex items-center gap-1 border-b border-border bg-sidebar px-3 py-2.5 text-sidebar-fg">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gilt/50 text-gilt" aria-hidden><MessageSquare className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1 truncate px-1 font-serif text-base">{t.widgetTitle}</span>
            <button type="button" onClick={fresh} aria-label={t.newChat} title={t.newChat} className={iconBtn}><Plus className="h-4 w-4" aria-hidden /></button>
            <Link to={id ? `/chatbot/${id}` : '/chatbot'} onClick={() => setOpen(false)} aria-label={t.openFull} title={t.openFull} className={iconBtn}><ExternalLink className="h-4 w-4" aria-hidden /></Link>
            <button type="button" onClick={() => setOpen(false)} aria-label={t.widgetClose} className={iconBtn}><X className="h-4 w-4" aria-hidden /></button>
          </header>
          <Conversation key={seed} id={id} compact onCreated={(cid) => { write(cid); setId(cid); }} />
        </m.section>
      )}
      </AnimatePresence>
      <button type="button" data-tour="chat-widget" onClick={() => setOpen((o) => !o)} aria-label={open ? t.widgetClose : t.widgetOpen} aria-expanded={open}
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-fg shadow-pop ring-1 ring-gilt/50 ring-offset-2 ring-offset-bg transition duration-300 hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 sm:right-5 lg:bottom-6">
        <AnimatePresence mode="wait" initial={false}>
          <m.span key={open ? 'x' : 'chat'} className="flex" initial={{ rotate: -60, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 60, opacity: 0, transition: { duration: 0.12 } }}>
            {open ? <X className="h-6 w-6" aria-hidden /> : <MessageSquare className="h-6 w-6" aria-hidden />}
          </m.span>
        </AnimatePresence>
      </button>
    </>
  );
}
