import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { S } from '@/content/strings';
import { api } from '@/services/api';
import { useMutation, useQuery, useQueryClient } from '@/services/queries';
import type { Notifications } from '@/services/types';
import { cx, timeAgo } from '@/utils/format';

const KEY = ['notifications'];
const LINKS: Record<string, string> = { RESUME_BUILT: '/resume', JD_MATCH_DONE: '/jd-match', RESUME_TAILORED: '/resume', ROADMAP_CREATED: '/career', INTERVIEW_COMPLETED: '/interview', CREDITS_REFUNDED: '/credits', CREDITS_REFILLED: '/credits' };

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<Notifications>('/notifications'), refetchInterval: 60_000, refetchOnWindowFocus: true });
  const read = useMutation({ mutationFn: () => api.post('/notifications/read', {}), onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
  const unread = q.data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={unread ? `${S.nav.notifications}: ${unread}` : S.nav.notifications}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-muted shadow-card transition hover:border-gilt/60 hover:text-fg">
        <Bell className={cx('h-4 w-4 origin-top', unread > 0 && 'animate-[bell_2.4s_ease-in-out_1]')} aria-hidden />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-oxblood px-1 text-[10px] font-bold text-[rgb(247_247_244)] ring-2 ring-bg">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] origin-top-right animate-fade-in overflow-hidden rounded-2xl border border-border bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="font-serif text-base">{S.nav.notifications}</span>
            {unread > 0 && <button onClick={() => read.mutate()} className="text-xs font-medium text-primary hover:underline">{S.nav.markRead}</button>}
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {q.isError ? <li className="px-4 py-6 text-center text-sm text-muted">{S.common.somethingWrong}</li>
              : (q.data?.items.length ?? 0) === 0 ? <li className="px-4 py-6 text-center text-sm text-muted">{S.nav.noNotifications}</li>
              : q.data!.items.map((n) => (
                <li key={n.id}>
                  <Link to={LINKS[n.type] ?? '/dashboard'} onClick={() => setOpen(false)} className={cx('flex gap-3 border-b border-border/60 px-4 py-3 text-sm transition-colors last:border-0 hover:bg-surface-2', n.unread && 'bg-gilt-soft/40')}>
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rotate-45 rounded-[1px]', n.unread ? 'bg-gilt' : 'bg-transparent')} aria-hidden />
                    <span className="min-w-0"><span className="block">{n.title}</span><span className="text-xs text-muted">{timeAgo(n.createdAt)}</span></span>
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
