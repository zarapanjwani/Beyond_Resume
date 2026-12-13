import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { Activity as ActivityIcon, ArrowRight, BadgeCheck, Briefcase, Check, Coins, Compass, FileText, Gauge, Hammer, MessageSquare, Mic, ScanSearch, Sparkles, Target, Upload } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, CountUp, EmptyState, ErrorState, IconTile, PageHeader, SectionTitle, Skeleton, Stagger, StaggerItem, Stat, buttonClass } from '@/components/ui';
import { ScoreLine } from '@/components/charts/Charts';
import { PaperStack } from '@/components/brand/PaperStack';
import { useAuth } from '@/context/AuthContext';
import { useDashboard } from '@/services/queries';
import type { Activity, Dashboard as DashboardT } from '@/services/types';
import { cx, formatDate, formatLongDate, timeAgo } from '@/utils/format';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const ACTIVITY: Record<string, { icon: typeof FileText; link: (m: Record<string, unknown>) => string }> = {
  RESUME_UPLOADED: { icon: Upload, link: () => '/resume' },
  RESUME_UPDATED: { icon: FileText, link: () => '/resume' },
  RESUME_DELETED: { icon: FileText, link: () => '/resume' },
  RESUME_BUILT: { icon: FileText, link: () => '/resume' },
  ROLES_GENERATED: { icon: Compass, link: () => '/career' },
  ROLE_SELECTED: { icon: Target, link: () => '/career' },
  JD_MATCH_DONE: { icon: ScanSearch, link: (m) => (m.matchId ? `/jd-match/${m.matchId}` : '/jd-match') },
  ROADMAP_CREATED: { icon: Compass, link: (m) => (m.roadmapId ? `/career/roadmaps/${m.roadmapId}` : '/career') },
  INTERVIEW_STARTED: { icon: Mic, link: () => '/interview' },
  INTERVIEW_COMPLETED: { icon: BadgeCheck, link: (m) => (m.sessionId ? `/interview/report/${m.sessionId}` : '/interview') },
  INTERVIEW_ENDED_EARLY: { icon: Mic, link: (m) => (m.sessionId ? `/interview/report/${m.sessionId}` : '/interview') },
  CHAT_STARTED: { icon: MessageSquare, link: () => '/chatbot' },
  CREDITS_REFUNDED: { icon: Coins, link: () => '/credits' },
  CREDITS_REFILLED: { icon: Coins, link: () => '/credits' },
  PROFILE_UPDATED: { icon: Briefcase, link: () => '/profile' },
  FEATURE_EXPLORED: { icon: Sparkles, link: () => '/dashboard' },
  ACCOUNT_CREATED: { icon: Sparkles, link: () => '/dashboard' },
};

/** Half-circle dial with tick marks; the arc draws itself in. */
function Dial({ score }: { score: number }) {
  const r = 70, c = Math.PI * r;
  return (
    <div className="relative w-full max-w-[250px]">
      <svg viewBox="0 0 180 104" className="w-full" role="img" aria-label={`${S.dashboard.readiness}: ${score} / 100`}>
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="12" strokeLinecap="round" />
        <m.path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgb(var(--gilt))" strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 1.3, ease: [0.22, 0.8, 0.24, 1] }} />
        {Array.from({ length: 11 }).map((_, i) => {
          const a = Math.PI - (i / 10) * Math.PI;
          return <line key={i} x1={90 + Math.cos(a) * 52} y1={90 - Math.sin(a) * 52} x2={90 + Math.cos(a) * 57} y2={90 - Math.sin(a) * 57} stroke="rgb(var(--muted))" strokeOpacity=".45" strokeWidth="1" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center" aria-hidden>
        <span className="stat-num text-[3.25rem]"><CountUp value={score} /></span><span className="ml-1 text-xs text-muted">/ 100</span>
      </div>
    </div>
  );
}

function Readiness({ data }: { data: DashboardT }) {
  const d = S.dashboard;
  const { score, factors } = data.readiness;
  const weakest = [...factors].sort((a, b) => (b.weight * (100 - b.score)) - (a.weight * (100 - a.score)))[0]!;
  return (
    <section aria-labelledby="ready" data-tour="readiness" className="card card-framed grid gap-8 p-6 sm:p-8 md:grid-cols-[260px_1fr] md:items-center">
      <div className="flex flex-col items-center text-center">
        <h2 id="ready" className="eyebrow mb-2 font-sans">{d.readiness}</h2>
        <Dial score={score} />
        <p className="mt-2 max-w-[15rem] text-xs text-muted">{d.readinessHint}</p>
      </div>
      <div className="space-y-5">
        {score < 100 && (
          <Link to={weakest.to} className="group flex items-center justify-between gap-3 rounded-xl border-l-[3px] border-oxblood bg-oxblood-soft px-4 py-3.5 transition hover:shadow-lift">
            <span><span className="block text-2xs font-semibold uppercase tracking-[0.14em] text-oxblood">{d.nextUp}</span><span className="mt-0.5 block font-serif text-[1.05rem] text-fg">{weakest.tip}</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-oxblood transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        )}
        <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
          {factors.map((f, i) => (
            <li key={f.key}>
              <Link to={f.to} className="group block">
                <div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold transition-colors group-hover:text-primary">{d.factors[f.key]}</span><span className="tabular-nums text-muted">{f.score}%</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <m.div className={cx('h-full rounded-full', f.score >= 70 ? 'bg-success' : f.score >= 35 ? 'bg-warning' : 'bg-danger')} style={{ originX: 0 }}
                    initial={{ scaleX: 0 }} animate={{ scaleX: f.score / 100 }} transition={{ duration: 1, delay: 0.2 + i * 0.06, ease: [0.22, 0.8, 0.24, 1] }} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Where the user stands on the five-step journey, read from their own numbers. */
function Journey({ data }: { data: DashboardT }) {
  const d = S.dashboard;
  const done = [data.stats.resumes.count > 0, data.stats.jdMatches > 0, data.stats.roadmaps > 0, data.stats.interviewsCompleted > 0, false];
  const to = ['/resume', '/jd-match', '/career', '/interview', '/jobs'];
  const current = done.findIndex((x) => !x);
  return (
    <nav aria-label={d.journey} className="card overflow-x-auto p-2">
      <ol className="flex min-w-[560px] items-center">
        {d.journeySteps.map((s, i) => (
          <li key={s} className="flex flex-1 items-center">
            <Link to={to[i]!} className={cx('group flex flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 transition hover:bg-surface-2', i === current && 'bg-gilt-soft/70')}>
              <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition',
                done[i] ? 'border-success bg-success text-success-fg' : i === current ? 'border-gilt bg-surface text-gilt-ink' : 'border-border text-muted')}>
                {done[i] ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={cx('text-sm font-semibold', !done[i] && i !== current && 'text-muted')}>{s}</span>
            </Link>
            {i < d.journeySteps.length - 1 && <span aria-hidden className={cx('mx-1 h-px w-4 shrink-0', done[i] ? 'bg-success' : 'bg-border')} />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function ActivityRow({ a }: { a: Activity }) {
  const cfg = ACTIVITY[a.type] ?? { icon: ActivityIcon, link: () => '/dashboard' };
  const Icon = cfg.icon;
  return (
    <li>
      <Link to={cfg.link(a.meta)} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-surface-2">
        <IconTile size="sm" tone="neutral" className="rounded-full transition group-hover:bg-gilt-soft group-hover:text-gilt-ink"><Icon className="h-4 w-4" aria-hidden /></IconTile>
        <span className="min-w-0 flex-1 truncate text-sm">{a.title}</span>
        <time className="shrink-0 text-xs tabular-nums text-muted" dateTime={a.createdAt}>{timeAgo(a.createdAt)}</time>
      </Link>
    </li>
  );
}

const DashSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label={S.common.loading}>
    <Skeleton className="h-64" />
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
    <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
  </div>
);

export default function Dashboard() {
  useDocumentTitle(S.dashboard.title);
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboard();
  const d = S.dashboard;

  return (
    <>
      <PageHeader eyebrow={formatLongDate(data?.today ?? new Date())} title={(data?.isNewUser ? d.greeting : d.welcome)((data?.name ?? user?.name ?? '').split(' ')[0] ?? '', new Date().getHours())} />
      {isLoading ? <DashSkeleton /> : isError || !data ? <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} /> : (
        <div className="space-y-6">
          {data.isNewUser ? (
            <section className="card card-framed relative overflow-hidden p-6 sm:p-10">
              <div className="grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
                <div>
                  <p className="eyebrow">{d.journeySteps[0]}</p>
                  <h2 className="mt-2 text-[1.9rem] leading-tight">{d.newUserTitle}</h2>
                  <p className="mt-3 max-w-md text-muted">{d.newUserBody}</p>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Link to="/resume" className={buttonClass('primary', 'lg')}><Upload className="h-4 w-4" aria-hidden />{d.newUserButton}</Link>
                    <Link to="/resume/builder" className={buttonClass('secondary', 'lg')}><Hammer className="h-4 w-4" aria-hidden />{d.newUserBuild}</Link>
                    {/* A new user who closed the tour can still start it from here. */}
                    <button type="button" className={buttonClass('ghost', 'lg')} onClick={() => window.dispatchEvent(new CustomEvent('cp:tour'))}><Compass className="h-4 w-4" aria-hidden />{S.nav.tour}</button>
                  </div>
                </div>
                <m.div className="hidden md:block" initial={{ opacity: 0, rotate: 2, y: 12 }} animate={{ opacity: 1, rotate: 0, y: 0 }} transition={{ duration: 0.8 }}>
                  <PaperStack className="mx-auto max-w-[320px]" />
                </m.div>
              </div>
            </section>
          ) : <Readiness data={data} />}

          <Journey data={data} />

          <Stagger as="section" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              <Stat key="c" to="/credits" icon={<Coins className="h-4 w-4" />} label={d.stats.credits} value={<><CountUp value={data.stats.dailyLeft} /><span className="ml-1 text-base text-muted">/ {data.stats.dailyLimit}</span></>} sub={d.stats.creditsSub(data.stats.creditsBalance)} />,
              <Stat key="r" to="/resume" icon={<FileText className="h-4 w-4" />} label={d.stats.resumes} value={data.stats.resumes.count} sub={data.stats.resumes.latestLabel ?? d.noResumeYet} />,
              <Stat key="t" to="/career" icon={<Target className="h-4 w-4" />} label={d.stats.targetRole} value={data.stats.targetRole ? <span className="font-serif text-xl">{data.stats.targetRole}</span> : <span className="text-base font-semibold text-muted">{d.noTarget}</span>} />,
              <Stat key="j" to="/jd-match" icon={<ScanSearch className="h-4 w-4" />} label={d.stats.jdMatches} value={data.stats.jdMatches} />,
              <Stat key="rm" to="/career" icon={<Compass className="h-4 w-4" />} label={d.stats.roadmaps} value={data.stats.roadmaps} />,
              <Stat key="i" to="/interview" icon={<Mic className="h-4 w-4" />} label={d.stats.interviews} value={data.stats.interviewsCompleted} />,
              <Stat key="a" to="/interview" icon={<Gauge className="h-4 w-4" />} label={d.stats.avgScore} value={data.stats.averageInterviewScore === null ? <span className="text-base font-semibold text-muted">{d.noScore}</span> : data.stats.averageInterviewScore} sub={data.stats.averageInterviewScore === null ? undefined : 'out of 100'} />,
              <Link key="qa" to="/chatbot" className="card card-interactive flex flex-col justify-between bg-sidebar p-4 text-sidebar-fg">
                <MessageSquare className="h-5 w-5 text-gilt" aria-hidden />
                <span className="mt-3 flex items-center justify-between gap-2 font-serif text-lg">{d.actions.chat}<ArrowRight className="h-4 w-4 text-gilt" aria-hidden /></span>
              </Link>,
            ].map((el, i) => <StaggerItem key={i} className="[&>*]:h-full">{el}</StaggerItem>)}
          </Stagger>

          <section aria-labelledby="qa">
            <SectionTitle id="qa" title={d.quickActions} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[{ to: '/resume', label: d.actions.upload, icon: Upload }, { to: '/jd-match', label: d.actions.jd, icon: ScanSearch }, { to: '/interview', label: d.actions.interview, icon: Mic }, { to: '/jobs', label: S.nav.findJobs, icon: Briefcase }].map(({ to, label, icon: I }) => (
                <Link key={to} to={to} className="card card-interactive group flex items-center gap-3 p-4 text-sm font-semibold">
                  <IconTile tone="solid" className="transition-transform duration-300 group-hover:-rotate-6"><I className="h-5 w-5" aria-hidden /></IconTile>
                  <span className="min-w-0 flex-1">{label}</span>
                  <ArrowRight className="h-4 w-4 -translate-x-1 text-muted opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100" aria-hidden />
                </Link>
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card p-5 sm:p-6 lg:col-span-2" aria-labelledby="prog">
              <SectionTitle id="prog" title={d.progress} />
              {data.progress.length === 0 ? <EmptyState icon={<Mic className="h-6 w-6" aria-hidden />} message={d.progressEmpty} action={<Link to="/interview" className={buttonClass('secondary')}>{d.actions.interview}</Link>} />
                : <ScoreLine data={data.progress.map((p, i) => ({ label: `#${i + 1}`, score: p.score, tip: `${p.role}, ${formatDate(p.date)}` }))} />}
            </section>
            <section className="card p-5 sm:p-6" aria-labelledby="focus">
              <SectionTitle id="focus" title={d.focus} />
              {data.currentFocus.roadmap ? (
                <div className="space-y-4">
                  <div><div className="eyebrow">{S.profile.targetRole}</div><div className="mt-1 font-serif text-xl leading-snug">{data.currentFocus.targetRole ?? data.currentFocus.roadmap.role}</div></div>
                  <p className="text-sm text-muted">{d.focusRoadmap(data.currentFocus.roadmap.phases, data.currentFocus.roadmap.skillsToLearn, data.currentFocus.roadmap.estimatedTotalWeeks)}</p>
                  {data.currentFocus.roadmap.readinessLevel && <Badge tone="gilt">{data.currentFocus.roadmap.readinessLevel}</Badge>}
                  <div><Link to={`/career/roadmaps/${data.currentFocus.roadmap.id}`} className="link inline-flex items-center gap-1.5 text-sm">{d.openRoadmap}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
                </div>
              ) : (
                <div className="space-y-4"><p className="text-sm text-muted">{d.focusEmpty}</p>{data.currentFocus.targetRole && <Badge tone="primary">{data.currentFocus.targetRole}</Badge>}<div><Link to="/career" className={buttonClass('secondary', 'sm')}>{d.chooseRole}</Link></div></div>
              )}
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card p-5 sm:p-6 lg:col-span-2" aria-labelledby="act">
              <SectionTitle id="act" title={d.recent} />
              {data.recentActivity.length === 0 ? <p className="py-6 text-center text-sm text-muted">{d.noActivity}</p> : <ul className="-mx-2">{data.recentActivity.map((a) => <ActivityRow key={a.id} a={a} />)}</ul>}
            </section>
            <section className="card p-5 sm:p-6" aria-labelledby="lr">
              <SectionTitle id="lr" title={d.latestResume} />
              {data.latestResume ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3"><IconTile tone="gilt"><FileText className="h-5 w-5" aria-hidden /></IconTile><div className="min-w-0"><div className="truncate font-semibold">{data.latestResume.label}</div><div className="text-xs text-muted">{formatDate(data.latestResume.createdAt)}</div></div></div>
                  <p className="text-sm text-muted">{d.resumeMeta(data.latestResume.skillsCount, data.latestResume.projectsCount)}</p>
                  <Link to="/resume" className={buttonClass('secondary', 'sm')}>{d.manage}</Link>
                </div>
              ) : <div className="space-y-4"><p className="text-sm text-muted">{d.latestResumeEmpty}</p><Link to="/resume" className={buttonClass('secondary', 'sm')}>{d.actions.upload}</Link></div>}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
