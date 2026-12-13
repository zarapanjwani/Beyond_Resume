import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { m, useReducedMotion } from 'motion/react';
import { Briefcase, Check, ExternalLink, Sparkles } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, Seal, buttonClass } from '@/components/ui';
import type { Phase, ProjectIdea, RoadmapData } from '@/services/types';
import { cx } from '@/utils/format';
import { XP_PER_STEP, type LevelState } from './levels';

const t = S.career;
type Toggle = (key: string, on: boolean) => void;

export const Chips = ({ items, tone = 'neutral' }: { items: string[]; tone?: 'neutral' | 'success' | 'warning' | 'primary' }) => <div className="flex flex-wrap gap-1.5">{items.map((x) => <Badge key={x} tone={tone}>{x}</Badge>)}</div>;
const Bullets = ({ title, items }: { title?: string; items: string[] }) => !items?.length ? null : (<div>{title && <h4 className="mb-1.5 text-sm font-semibold">{title}</h4>}<ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>);

/** A tickable step. A real checkbox role, so screen readers announce the state. */
export function Check1({ checked, disabled, label, onToggle }: { checked: boolean; disabled?: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} disabled={disabled} onClick={onToggle}
      className={cx('flex min-h-[44px] w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-60', checked ? 'border-success/40 bg-success-soft' : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-2')}>
      <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition', checked ? 'scale-110 border-success bg-success text-success-fg' : 'border-border bg-surface')}>{checked && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}</span>
      <span className={checked ? 'text-muted line-through decoration-success/60' : ''}>{label}</span>
    </button>
  );
}

/** Progress ring. The number in the middle is the real count of ticked steps. */
export function Ring({ done, total, size = 72, label }: { done: number; total: number; size?: number; label: string }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const pct = total === 0 ? 0 : done / total;
  const full = total > 0 && done === total;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={7} stroke="rgb(var(--surface-2))" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={7} strokeLinecap="round" stroke={full ? 'rgb(var(--success))' : 'rgb(var(--gilt))'}
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.22,.8,.24,1)' }} />
      </svg>
      <span aria-hidden className="absolute inset-0 flex items-center justify-center font-display text-lg tabular-nums">{full ? <Check className="h-6 w-6 text-success" strokeWidth={3} /> : `${done}/${total}`}</span>
    </div>
  );
}

function Ideas({ phase, level }: { phase: Phase; level: string }) {
  const i = phase.ideas;
  if (!i) return null;
  const tiles = [
    { k: 'beginner', label: t.idea.beginner, tone: 'success' as const, v: i.beginner },
    { k: 'intermediate', label: t.idea.intermediate, tone: 'warning' as const, v: i.intermediate },
    { k: 'advanced', label: t.idea.advanced, tone: 'warning' as const, v: i.advanced },
    { k: 'jobReady', label: t.ideaJobReady(level), tone: 'primary' as const, v: i.jobReady },
  ];
  return (
    <ul className="grid gap-2 sm:grid-cols-2">{tiles.map((x) => (
      <li key={x.k} className="panel p-3.5">
        <Badge tone={x.tone}>{x.label}</Badge>
        <div className="mt-2 font-serif text-[0.95rem] leading-snug">{x.v.title}</div>
        <p className="mt-0.5 text-xs text-muted">{x.v.summary}</p>
      </li>))}</ul>
  );
}

/** Searches, not curated links: we do not claim a course is the right one. */
function Resources({ topics }: { topics: string[] }) {
  const list = topics.slice(0, 4);
  if (list.length === 0) return null;
  const sites = [
    { label: 'YouTube', url: (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q} tutorial`)}` },
    { label: 'freeCodeCamp', url: (q: string) => `https://www.freecodecamp.org/news/search?query=${encodeURIComponent(q)}` },
    { label: 'Google', url: (q: string) => `https://www.google.com/search?q=${encodeURIComponent(`${q} documentation`)}` },
  ];
  return (
    <div>
      <h4 className="mb-1 text-sm font-semibold">{t.resources}</h4>
      <p className="mb-2 text-xs text-muted">{t.resourcesHint}</p>
      <ul className="space-y-2">
        {list.map((topic) => (
          <li key={topic} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="w-full font-medium sm:w-auto">{topic}</span>
            {sites.map((x) => (
              <a key={x.label} href={x.url(topic)} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 font-medium text-muted transition hover:border-gilt/60 hover:text-primary">
                {x.label}<ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One step of a lesson: a numbered marker on a rail, like a level map in miniature. */
function Step({ n, title, done, last, children }: { n: number; title: string; done?: boolean; last?: boolean; children: ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-6 last:pb-0">
      {!last && <span aria-hidden className={cx('absolute left-[15px] top-9 bottom-1 w-0.5 rounded', done ? 'bg-success/60' : 'bg-border')} />}
      <span aria-hidden className={cx('relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold shadow-[0_3px_0_rgb(var(--shadow)/0.18)]', done ? 'border-success bg-success text-success-fg' : 'border-gilt/70 bg-gilt-soft text-gilt-ink')}>
        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="mb-2 text-[0.95rem]">{title}</h3>
        <div className="space-y-4">{children}</div>
      </div>
    </li>
  );
}

/** True only when the level flips to cleared while it is open, so reopening a cleared level does not celebrate again. */
function useJustCleared(cleared: boolean) {
  const was = useRef(cleared);
  const [fire, setFire] = useState(false);
  useEffect(() => { if (cleared && !was.current) setFire(true); if (!cleared) setFire(false); was.current = cleared; }, [cleared]);
  return [fire, () => setFire(false)] as const;
}

const CONFETTI = ['--gilt', '--success', '--primary', '--oxblood', '--warning'];

/** A short burst of confetti and a seal. With reduced motion it is the seal alone, no movement. */
function Celebration({ title, xp, next, announce, actions }: { title: string; xp: number; next: string; announce: string; actions: ReactNode }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('a,button')?.focus(); }, []);
  return (
    <div ref={box} className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden rounded-2xl bg-surface/95 p-6 backdrop-blur-sm">
      <p className="sr-only" role="status">{announce}</p>
      {!reduce && Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2;
        const dist = 110 + (i % 4) * 34;
        return (
          <m.span key={i} aria-hidden className="absolute left-1/2 top-[42%] block h-2.5 w-1.5 rounded-[2px]"
            style={{ background: `rgb(var(${CONFETTI[i % CONFETTI.length]}))` }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
            animate={{ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist + 60, opacity: 0, rotate: 260 + i * 25, scale: 1 }}
            transition={{ duration: 1.3, ease: [0.16, 0.8, 0.3, 1], delay: (i % 3) * 0.04 }} />
        );
      })}
      <div className="relative text-center">
        <m.div initial={reduce ? false : { scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="mx-auto w-fit">
          <Seal className="h-20 w-20 drop-shadow-[0_6px_0_rgb(var(--shadow)/0.25)]" />
        </m.div>
        <h2 className="mt-4 text-2xl">{title}</h2>
        <m.p initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 }}
          className="stat-num mt-2 text-3xl text-gilt-ink">{t.celebrateXp(xp)}</m.p>
        <p className="mt-2 text-sm text-muted">{next}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </div>
  );
}

export function PhaseLesson({ p, n, state, done, onToggle, saving, level, onNext }: { p: Phase; n: number; state: LevelState; done: ReadonlySet<string>; onToggle: Toggle; saving: boolean; level: string; onNext: () => void }) {
  const [celebrate, stop] = useJustCleared(state.cleared);
  const learnTopics = p.learningTopics.length ? p.learningTopics : p.skillsToLearn;
  const steps: Array<{ title: string; done?: boolean; body: ReactNode }> = [];
  if (p.goals.length) steps.push({ title: t.stepGoals, body: <Bullets items={p.goals} /> });
  if (p.skillsToLearn.length || learnTopics.length) steps.push({ title: t.stepLearn, body: <>
    {p.skillsToLearn.length > 0 && <div><h4 className="mb-1.5 text-sm font-semibold">{t.skills}</h4><Chips items={p.skillsToLearn} tone="warning" /></div>}
    <Bullets title={t.topics} items={p.learningTopics} />
    <Resources topics={learnTopics} />
  </> });
  steps.push({ title: t.stepPractice, done: state.cleared, body: <>
    <p className="text-xs text-muted">{t.practiceHint}</p>
    <div className="space-y-2">
      {p.practiceTasks.length
        ? p.practiceTasks.map((task, i) => { const k = `p${p.order}t${i}`; return <Check1 key={k} checked={done.has(k)} disabled={saving} label={task} onToggle={() => onToggle(k, !done.has(k))} />; })
        : <Check1 checked={done.has(`p${p.order}`)} disabled={saving} label={p.milestone} onToggle={() => onToggle(`p${p.order}`, !done.has(`p${p.order}`))} />}
    </div>
  </> });
  if (p.milestone) steps.push({ title: t.stepMilestone, done: state.cleared, body: <p className="rounded-lg border-l-[3px] border-gilt bg-gilt-soft p-3 text-sm">{p.milestone}</p> });
  if (p.ideas) steps.push({ title: t.stepBuild, body: <><h4 className="sr-only">{t.ideasTitle}</h4><Ideas phase={p} level={level} /></> });

  const total = state.keys.length;
  return (
    <div>
      <LessonHead done={state.doneCount} total={total} weeks={p.durationWeeks} cleared={state.cleared} foundation={n === 1} />
      <h3 className="sr-only">{t.lessonSteps}</h3>
      <ol className="mt-5">{steps.map((s, i) => <Step key={s.title} n={i + 1} title={s.title} done={s.done} last={i === steps.length - 1}>{s.body}</Step>)}</ol>
      {/* The next node is the following phase or the job-ready level; both are level n + 1. */}
      {celebrate && (
        <Celebration title={t.celebrateTitle(n)} xp={total * XP_PER_STEP} next={t.celebrateNext(n + 1)} announce={t.celebrateAnnounce(n, total * XP_PER_STEP)}
          actions={<><Button onClick={() => { stop(); onNext(); }}>{t.celebrateGo(n + 1)}</Button><Button variant="ghost" onClick={stop}>{t.celebrateStay}</Button></>} />
      )}
    </div>
  );
}

function LessonHead({ done, total, weeks, cleared, foundation }: { done: number; total: number; weeks?: number; cleared: boolean; foundation?: boolean }) {
  return (
    <div className="panel flex items-center gap-4 p-3.5">
      <Ring done={done} total={total} label={t.ring(done, total)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {cleared ? <Badge tone="success"><Seal className="h-3.5 w-3.5" />{t.cleared}</Badge> : <Badge tone="gilt">{t.youAreHere}</Badge>}
          {foundation && <Badge>{t.foundation}</Badge>}
          {weeks !== undefined && <span className="text-xs text-muted">{t.weeks(weeks)}</span>}
        </div>
        <p className="mt-1.5 text-sm font-semibold">{t.stepsDone(done, total)}</p>
        <p className="text-xs text-muted">{t.xp(done * XP_PER_STEP)} / {t.xp(total * XP_PER_STEP)}</p>
      </div>
    </div>
  );
}

export function FinalLesson({ r, projects, done, onToggle, saving }: { r: RoadmapData; projects: ProjectIdea[]; done: ReadonlySet<string>; onToggle: Toggle; saving: boolean }) {
  const [showProjects, setShowProjects] = useState(false);
  const count = r.jobReadyChecklist.filter((_, i) => done.has(`c${i}`)).length;
  const all = count === r.jobReadyChecklist.length;
  const [celebrate, stop] = useJustCleared(all && r.jobReadyChecklist.length > 0);
  const xp = r.jobReadyChecklist.length * XP_PER_STEP;
  return (
    <div>
      <LessonHead done={count} total={r.jobReadyChecklist.length} cleared={all} />
      <ol className="mt-5">
        <Step n={1} title={t.checklist} done={all}>
          <p className="text-xs text-muted">{t.checklistHint}</p>
          <div className="space-y-2">{r.jobReadyChecklist.map((c, i) => <Check1 key={i} checked={done.has(`c${i}`)} disabled={saving} label={c} onToggle={() => onToggle(`c${i}`, !done.has(`c${i}`))} />)}</div>
          {all && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/25 bg-success-soft p-3"><Seal className="h-6 w-6" /><span className="text-sm font-semibold">{t.finalDone}</span><Link to="/jobs" className={buttonClass('primary', 'sm', 'sm:ml-auto')}><Briefcase className="h-4 w-4" aria-hidden />{t.findJobs}</Link></div>}
        </Step>
        {projects.length > 0 && (
          <Step n={2} title={t.capstone} last>
            <button type="button" onClick={() => setShowProjects(!showProjects)} aria-expanded={showProjects} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary"><Sparkles className="h-4 w-4" aria-hidden />{showProjects ? t.hideMore : `${t.capstone} (${projects.length})`}</button>
            {showProjects && (
              <ul className="grid gap-3 lg:grid-cols-2">{projects.map((p) => (
                <li key={p.title} className="panel p-3.5">
                  <div className="mb-1 flex flex-wrap items-center gap-2"><h4 className="font-serif text-[0.95rem] leading-snug">{p.title}</h4><Badge tone="primary">{p.difficulty}</Badge></div>
                  <p className="mb-2 text-xs text-muted">{p.description}</p>
                  <Chips items={p.techStack} />
                </li>))}</ul>
            )}
          </Step>
        )}
      </ol>
      {celebrate && (
        <Celebration title={t.celebrateFinalTitle} xp={xp} next={t.allDone} announce={t.celebrateFinalTitle}
          actions={<><Link to="/jobs" className={buttonClass('primary')}><Briefcase className="h-4 w-4" aria-hidden />{t.findJobs}</Link><Button variant="ghost" onClick={stop}>{t.celebrateStay}</Button></>} />
      )}
    </div>
  );
}
