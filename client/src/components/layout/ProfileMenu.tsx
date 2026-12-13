import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { CircleHelp, Compass, LogOut, MessageSquare, UserRound } from 'lucide-react';
import { S } from '@/content/strings';
import { useAuth } from '@/context/AuthContext';
import { openContact } from './Contact';

export function ProfileMenu({ onTour }: { onTour: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  if (!user) return null;
  const item = 'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-2';
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={S.nav.account}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-gilt/50 bg-primary font-display text-base text-primary-fg shadow-card transition hover:brightness-110">{user.name.charAt(0).toUpperCase()}</button>
      <AnimatePresence>
        {open && (
          <m.div role="menu" className="absolute right-0 z-50 mt-2 w-60 origin-top-right overflow-hidden rounded-2xl border border-border bg-surface py-1 shadow-pop"
            initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}>
            <div className="border-b border-border px-4 py-3"><div className="truncate font-serif text-base">{user.name}</div><div className="truncate text-xs text-muted">{user.email}</div></div>
            <Link role="menuitem" to="/profile" onClick={() => setOpen(false)} className={item}><UserRound className="h-4 w-4 text-muted" aria-hidden />{S.nav.profile}</Link>
            <button role="menuitem" onClick={() => { setOpen(false); onTour(); }} className={item}><Compass className="h-4 w-4 text-muted" aria-hidden />{S.nav.tour}</button>
            <Link role="menuitem" to="/faq" onClick={() => setOpen(false)} className={item}><CircleHelp className="h-4 w-4 text-muted" aria-hidden />{S.nav.faq}</Link>
            <button role="menuitem" onClick={() => { setOpen(false); openContact(); }} className={item}><MessageSquare className="h-4 w-4 text-muted" aria-hidden />{S.nav.contact}</button>
            <button role="menuitem" onClick={async () => { setOpen(false); await logout(); navigate('/login', { replace: true }); }} className={`${item} border-t border-border text-danger`}><LogOut className="h-4 w-4" aria-hidden />{S.nav.logout}</button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
