import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { Award, Bookmark, Briefcase, Coins, Compass, FileText, LayoutDashboard, LogOut, Menu, MessageSquare, Mic, ScanSearch, Settings, X } from 'lucide-react';
import { S } from '@/content/strings';
import { api } from '@/services/api';
import { keys, useCredits, useOnboarding, useQueryClient } from '@/services/queries';
import { Spinner } from '@/components/ui';
import { Brand } from '@/components/brand/Brand';
import { ChatWidget } from '@/components/chat/ChatWidget';
import { NotificationBell } from '@/components/layout/Notifications';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { ContactButton, ContactHost } from '@/components/layout/Contact';
import { Tour } from '@/components/tour/Tour';
import { Welcome } from '@/components/tour/Welcome';
import { useAuth } from '@/context/AuthContext';
import { cx } from '@/utils/format';

type NavItem = { to: string; label: string; icon: typeof FileText };
/** Navigation follows the journey: prepare the resume, pick a target, apply, practise. */
const GROUPS: Array<{ label: string | null; items: NavItem[] }> = [
  { label: null, items: [{ to: '/dashboard', label: S.nav.dashboard, icon: LayoutDashboard }] },
  { label: S.nav.groups.prepare, items: [{ to: '/resume', label: S.nav.resume, icon: FileText }] },
  { label: S.nav.groups.target, items: [{ to: '/jd-match', label: S.nav.jdMatch, icon: ScanSearch }, { to: '/career', label: S.nav.career, icon: Compass }, { to: '/certifications', label: S.nav.certifications, icon: Award }] },
  { label: S.nav.groups.apply, items: [{ to: '/jobs', label: S.nav.findJobs, icon: Briefcase }, { to: '/jobs/saved', label: S.nav.savedJobs, icon: Bookmark }] },
  { label: S.nav.groups.practise, items: [{ to: '/interview', label: S.nav.interview, icon: Mic }, { to: '/chatbot', label: S.nav.chatbot, icon: MessageSquare }] },
  { label: S.nav.groups.account, items: [{ to: '/credits', label: S.nav.credits, icon: Coins }, { to: '/settings', label: S.nav.settings, icon: Settings }] },
];
const NAV = GROUPS.flatMap((g) => g.items);
const BOTTOM = ['/dashboard', '/resume', '/interview', '/chatbot'];

/** Find Jobs owns its job pages, but not Saved jobs, which has its own entry. */
const isOn = (to: string, path: string) => (to === '/jobs' ? /^\/jobs(\/(?!saved(\/|$))|$)/.test(path) : path === to || path.startsWith(`${to}/`));

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.label && <p className="mb-1.5 px-3 text-2xs font-semibold uppercase tracking-[0.16em] text-gilt">{g.label}</p>}
          <div className="flex flex-col gap-0.5">
            {g.items.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={onNavigate} data-tour={to}
                className={() => cx('group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition duration-200',
                  isOn(to, pathname) ? 'bg-[rgb(255_255_255/0.08)] text-sidebar-fg' : 'text-sidebar-muted hover:bg-[rgb(255_255_255/0.05)] hover:text-sidebar-fg')}
                aria-current={isOn(to, pathname) ? 'page' : undefined}>
                {() => { const isActive = isOn(to, pathname); return (
                  <>
                    <span aria-hidden className={cx('absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gilt transition-all duration-300', isActive ? 'opacity-100' : 'scale-y-0 opacity-0')} />
                    <Icon className={cx('h-[18px] w-[18px] transition-colors', isActive ? 'text-gilt' : 'text-sidebar-muted group-hover:text-sidebar-fg')} aria-hidden />{label}
                  </>
                ); }}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function UserBlock({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <div className="border-t border-[rgb(255_255_255/0.1)] pt-3">
      <ContactButton onClick={onNavigate} />
      <NavLink to="/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-[rgb(255_255_255/0.05)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gilt/60 font-display text-base text-gilt" aria-hidden>{user.name.charAt(0).toUpperCase()}</span>
        <span className="min-w-0"><span className="block truncate text-sm font-semibold text-sidebar-fg">{user.name}</span><span className="block truncate text-xs text-sidebar-muted">{S.nav.profile}</span></span>
      </NavLink>
      <button onClick={async () => { onNavigate?.(); await logout(); navigate('/login', { replace: true }); }} className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition hover:bg-[rgb(255_255_255/0.05)] hover:text-sidebar-fg">
        <LogOut className="h-[18px] w-[18px]" aria-hidden />{S.nav.logout}
      </button>
    </div>
  );
}

const PageFallback = () => <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>;

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <div className="relative px-2"><Brand to="/dashboard" tone="light" /></div>
      <div className="relative flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]"><NavList onNavigate={onNavigate} /></div>
      <div className="relative"><UserBlock onNavigate={onNavigate} /></div>
    </>
  );
}

export function AppLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const [tour, setTour] = useState(false);
  const qc = useQueryClient();
  const onboarding = useOnboarding();

  // First run is tracked on the account, not in this browser: the welcome
  // questions come first, then the tour, right after the first login.
  const needsWelcome = Boolean(user) && onboarding.data?.needsOnboarding === true;
  useEffect(() => {
    if (!onboarding.data || needsWelcome || tour) return undefined;
    if (!onboarding.data.needsTour) return undefined;
    if (loc.pathname !== '/dashboard') return undefined;
    const id = setTimeout(() => setTour(true), 500);
    return () => clearTimeout(id);
  }, [onboarding.data, needsWelcome, tour, loc.pathname]);

  // Anything else (profile menu, the new-user card) can ask for the tour too.
  useEffect(() => {
    const open = () => { api.post('/onboarding/tour-reset', {}).catch(() => undefined); setTour(true); };
    window.addEventListener('cp:tour', open);
    return () => window.removeEventListener('cp:tour', open);
  }, []);

  const closeTour = () => {
    setTour(false);
    api.post('/onboarding/tour-done', {}).catch(() => undefined).finally(() => qc.invalidateQueries({ queryKey: keys.onboarding }));
  };

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  // A live interview uses the whole screen.
  const focus = /^\/interview\/live\//.test(loc.pathname);

  const creditsData = useCredits().data;
  const left = creditsData?.dailyLeft ?? user?.creditsBalance ?? 0;
  const limit = creditsData?.dailyLimit ?? 50;
  const pct = limit ? Math.min(100, (left / limit) * 100) : 0;

  const credits = (
    <NavLink to="/credits" data-tour="credits-pill" className="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface py-1.5 pl-2 pr-3 text-xs font-semibold shadow-card transition hover:border-gilt/60" aria-label={S.nav.creditsToday(left, limit)} title={S.credits.dailyNote}>
      <svg viewBox="0 0 20 20" className="h-5 w-5 -rotate-90" aria-hidden>
        <circle cx="10" cy="10" r="7.5" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="3" />
        <circle cx="10" cy="10" r="7.5" fill="none" stroke={left === 0 ? 'rgb(var(--danger))' : 'rgb(var(--gilt))'} strokeWidth="3" strokeDasharray="47.1" strokeDashoffset={47.1 * (1 - pct / 100)} strokeLinecap="round" className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <span className="tabular-nums">{left}</span><span className="hidden font-normal text-muted min-[400px]:inline">/ {limit}</span>
    </NavLink>
  );

  if (focus) return <main id="main" className="min-h-screen bg-bg"><Suspense fallback={<PageFallback />}><Outlet /></Suspense></main>;

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">{S.common.skipToContent}</a>
      <aside className="sticky top-0 hidden h-screen w-[17rem] shrink-0 flex-col gap-7 overflow-hidden bg-sidebar px-3 py-6 lg:flex">
        <Sidebar />
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/85 px-4 backdrop-blur-md lg:px-8">
          <button onClick={() => setOpen(true)} aria-label={S.nav.menu} className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-surface-2 lg:hidden"><Menu className="h-5 w-5" aria-hidden /></button>
          <div className="lg:hidden [&_span]:hidden min-[440px]:[&_span]:inline"><Brand to="/dashboard" /></div>
          <div className="ml-auto flex items-center gap-2">{credits}<ThemeToggle /><NotificationBell /><ProfileMenu onTour={() => setTour(true)} /></div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-7 outline-none sm:px-6 lg:px-10 lg:pb-14 lg:pt-10">
          <Suspense fallback={<PageFallback />}>
            {/* Each route fades in, keyed by path. Opacity only: a transform here would trap the page's fixed dialogs and drawers. */}
            <m.div key={loc.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
              <Outlet />
            </m.div>
          </Suspense>
        </main>
      </div>

      <ChatWidget />
      <ContactHost />
      {needsWelcome && <Welcome onDone={() => qc.invalidateQueries({ queryKey: keys.onboarding })} />}
      {tour && !needsWelcome && <Tour onClose={closeTour} />}

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={S.nav.menu}>
            <m.div className="absolute inset-0 bg-scrim/55" onClick={() => setOpen(false)} aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <m.div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-6 overflow-hidden bg-sidebar px-3 py-5 shadow-pop"
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%', transition: { duration: 0.2 } }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
              <button onClick={() => setOpen(false)} aria-label={S.common.close} className="absolute right-3 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-sidebar-muted hover:bg-[rgb(255_255_255/0.06)] hover:text-sidebar-fg"><X className="h-5 w-5" aria-hidden /></button>
              <Sidebar onNavigate={() => setOpen(false)} />
            </m.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile bottom navigation */}
      <nav aria-label="Quick" className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface/95 backdrop-blur-md lg:hidden">
        {NAV.filter((n) => BOTTOM.includes(n.to)).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition-colors', isActive ? 'text-primary' : 'text-muted')}>
            {({ isActive }) => (
              <>
                <span aria-hidden className={cx('absolute top-0 h-[2px] w-8 rounded-b-full bg-gilt transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
                <Icon className="h-5 w-5" aria-hidden />{label.split(' ')[0]}
              </>
            )}
          </NavLink>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted"><Menu className="h-5 w-5" aria-hidden />{S.nav.more}</button>
      </nav>
    </div>
  );
}
