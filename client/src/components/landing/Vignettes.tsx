import { Check, Clock, MapPin, Mic } from 'lucide-react';
import { CountUp, Seal } from '@/components/ui';
import { cx } from '@/utils/format';

/**
 * Small, faithful excerpts of the real screens, drawn in HTML so they follow the theme,
 * stay sharp, and weigh nothing. They illustrate each chapter of the journey on the landing page.
 */

const Frame = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cx('card overflow-hidden p-5 shadow-lift', className)}>{children}</div>
);
const Line = ({ w, o = 'bg-fg/15' }: { w: string; o?: string }) => <span className={cx('block h-2 rounded-full', o)} style={{ width: w }} />;

export function ResumeVignette() {
  return (
    <Frame>
      <div className="flex items-center justify-between">
        <span className="font-display text-xl">Aarav Mehta</span>
        <span className="rounded-full border border-success/30 bg-success-soft px-2 py-0.5 text-2xs font-semibold text-success">Read</span>
      </div>
      <div className="mt-2 space-y-1.5"><Line w="60%" /></div>
      <div className="my-4 h-px bg-gradient-to-r from-gilt/70 to-transparent" />
      <p className="eyebrow">Skills found</p>
      <div className="mt-2 flex flex-wrap gap-1.5">{['React', 'SQL', 'Python', 'Figma', 'Node.js', 'Git'].map((s) => <span key={s} className="chip bg-primary-soft text-primary">{s}</span>)}</div>
      <p className="eyebrow mt-4">Projects</p>
      <ul className="mt-2 space-y-2">{['Campus events app', 'Sales dashboard'].map((p) => <li key={p} className="flex items-center gap-2 text-sm"><Check className="h-3.5 w-3.5 text-success" aria-hidden />{p}</li>)}</ul>
    </Frame>
  );
}

export function MatchVignette() {
  const rows = [{ n: 'React', ok: true }, { n: 'REST APIs', ok: true }, { n: 'TypeScript', ok: true }, { n: 'Docker', ok: false }];
  return (
    <Frame>
      <div className="flex items-center gap-5">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="10" />
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgb(var(--success))" strokeWidth="10" strokeLinecap="round" strokeDasharray="264" strokeDashoffset={264 * 0.22} />
          </svg>
          <span className="stat-num absolute inset-0 flex items-center justify-center text-3xl"><CountUp value={78} /></span>
        </div>
        <div className="min-w-0"><p className="eyebrow">JD match</p><p className="mt-1 font-serif text-lg leading-snug">Frontend Developer</p><p className="text-xs text-muted">Strong fit</p></div>
      </div>
      <ul className="mt-5 space-y-2">
        {rows.map((r) => (
          <li key={r.n} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5 text-sm">
            {r.n}<span className={cx('text-2xs font-semibold uppercase tracking-wider', r.ok ? 'text-success' : 'text-warning')}>{r.ok ? 'Have' : 'Missing'}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export function RoadmapVignette() {
  const levels = [{ t: 'Foundations', s: 'done' }, { t: 'Core skills', s: 'done' }, { t: 'Projects', s: 'now' }, { t: 'Job ready', s: 'locked' }];
  return (
    <Frame>
      <p className="eyebrow">Roadmap · Data Analyst</p>
      <ol className="relative mt-4 space-y-4 pl-9 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-border">
        {levels.map((l, i) => (
          <li key={l.t} className="relative">
            <span className={cx('absolute -left-9 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold',
              l.s === 'done' ? 'border-success bg-success text-success-fg' : l.s === 'now' ? 'border-gilt bg-gilt-soft text-gilt-ink' : 'border-border bg-surface text-muted')}>
              {l.s === 'done' ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
            </span>
            <p className={cx('text-sm font-semibold', l.s === 'locked' && 'text-muted')}>{l.t}</p>
            {l.s === 'now' && <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"><div className="h-full w-[45%] rounded-full bg-gilt" /></div>}
          </li>
        ))}
      </ol>
    </Frame>
  );
}

export function InterviewVignette() {
  return (
    <Frame>
      <div className="flex items-center justify-between">
        <p className="eyebrow">Technical round · Q3 of 5</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular-nums text-muted"><Clock className="h-3 w-3" aria-hidden />01:42</span>
      </div>
      <p className="mt-3 font-serif text-lg leading-snug">How would you find slow queries in a production database?</p>
      <div className="mt-4 rounded-xl border border-border bg-surface-2/60 p-3">
        <div className="space-y-1.5"><Line w="92%" /><Line w="80%" /><Line w="64%" /></div>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-muted">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-oxblood text-[rgb(247_247_244)]"><Mic className="h-3.5 w-3.5" aria-hidden /></span>
        <span className="flex items-end gap-0.5" aria-hidden>{[6, 12, 8, 14, 10, 5, 11].map((h, i) => <span key={i} className="w-1 rounded-full bg-oxblood/70" style={{ height: h }} />)}</span>
        Speaking your answer
      </div>
    </Frame>
  );
}

export function OfferVignette() {
  const cols = [{ t: 'Applied', n: 6 }, { t: 'Interview', n: 2 }, { t: 'Offer', n: 1 }];
  return (
    <Frame>
      <p className="eyebrow">Applications</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {cols.map((c) => (
          <div key={c.t} className={cx('rounded-xl border p-2.5', c.t === 'Offer' ? 'border-gilt bg-gilt-soft' : 'border-border bg-surface-2/50')}>
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted">{c.t}</p>
            <p className="stat-num mt-1 text-2xl"><CountUp value={c.n} /></p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-gilt/50 bg-surface p-3">
        <Seal className="h-8 w-8" />
        <div className="min-w-0"><p className="text-sm font-semibold">Offer received</p><p className="truncate text-xs text-muted">Product Analyst · Bengaluru</p></div>
      </div>
    </Frame>
  );
}

export function ScoreVignette() {
  const parts = [{ l: 'Skills', v: 80 }, { l: 'Projects', v: 67 }, { l: 'Interview', v: 74 }, { l: 'Roadmap', v: 30 }];
  const r = 40, c = Math.PI * r;
  return (
    <Frame>
      <p className="eyebrow">Career readiness</p>
      <div className="mt-2 flex items-end gap-4">
        <div className="relative h-[66px] w-[110px] shrink-0">
          <svg viewBox="0 0 100 58" className="h-full w-full" aria-hidden>
            <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="9" strokeLinecap="round" />
            <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="rgb(var(--gilt))" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * 0.28} />
          </svg>
          <span className="stat-num absolute inset-x-0 bottom-0 text-center text-3xl"><CountUp value={72} /></span>
        </div>
        <p className="pb-1 text-xs leading-snug text-muted">Next step: <span className="font-semibold text-fg">Roadmap level 3</span></p>
      </div>
      <ul className="mt-4 space-y-2.5">
        {parts.map((p) => (
          <li key={p.l}>
            <div className="mb-1 flex justify-between text-xs"><span className="font-semibold">{p.l}</span><span className="tabular-nums text-muted">{p.v}%</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cx('h-full rounded-full', p.v >= 70 ? 'bg-success' : p.v >= 35 ? 'bg-warning' : 'bg-danger')} style={{ width: `${p.v}%` }} /></div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export function JobsVignette() {
  const jobs = [{ t: 'Frontend Developer', c: 'Pune', m: 82 }, { t: 'Data Analyst', c: 'Bengaluru', m: 74 }, { t: 'QA Engineer', c: 'Hyderabad', m: 61 }];
  return (
    <Frame>
      <p className="eyebrow">Jobs that fit you</p>
      <ul className="mt-3 space-y-2">
        {jobs.map((j, i) => (
          <li key={j.t} className={cx('flex items-center gap-3 rounded-xl border px-3 py-2.5', i === 0 ? 'border-gilt/60 bg-gilt-soft/60' : 'border-border')}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{j.t}</p>
              <p className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" aria-hidden />{j.c}</p>
            </div>
            <span className="stat-num text-xl">{j.m}<span className="text-xs text-muted">%</span></span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Apply on the company site</p>
    </Frame>
  );
}

export const VIGNETTES = { resume: ResumeVignette, match: MatchVignette, roadmap: RoadmapVignette, interview: InterviewVignette, offer: OfferVignette, score: ScoreVignette, jobs: JobsVignette } as const;
