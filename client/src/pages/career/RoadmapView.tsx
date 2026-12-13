import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Briefcase, Flame, Play, Plus, Trash2, Trophy } from 'lucide-react';
import { S } from '@/content/strings';
import { BackLink, Badge, Button, ErrorState, IconTile, Input, Modal, PageHeader, Seal, Skeleton, buttonClass, useToast } from '@/components/ui';
import { api } from '@/services/api';
import { keys, useMutation, useProfile, useQueryClient, useRoadmap } from '@/services/queries';
import type { CustomGoal, Roadmap } from '@/services/types';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { computeLevels, computeTotals } from './levels';
import { LevelPath, buildNodes, type PathNode } from './LevelPath';
import { Check1, Chips, FinalLesson, PhaseLesson, Ring } from './LevelLesson';

const t = S.career;

/** The scoreboard: every number here is counted from the saved progress, nothing is made up. */
function Scoreboard({ nodes, steps, stepsDone, xp, missing, onContinue }: { nodes: PathNode[]; steps: number; stepsDone: number; xp: number; missing: string[]; onContinue: (i: number) => void }) {
  const clearedCount = nodes.filter((n) => n.kind === 'cleared').length;
  const current = nodes.findIndex((n) => n.kind === 'current');
  const pct = steps === 0 ? 0 : Math.round((stepsDone / steps) * 100);
  return (
    <section className="card card-framed p-4 sm:p-5" aria-labelledby="score-h">
      <h2 id="score-h" className="sr-only">{t.overall}</h2>
      <div className="flex items-center gap-4">
        <Ring done={stepsDone} total={steps} size={84} label={`${t.overall}: ${t.stepsDone(stepsDone, steps)}`} />
        <div className="min-w-0">
          <p className="stat-num text-3xl">{pct}%</p>
          <p className="mt-1 text-xs text-muted">{t.stepsDone(stepsDone, steps)}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2">
        <div className="panel p-3">
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Flame className="h-4 w-4 text-gilt-ink" aria-hidden />{t.levelsDone}</dt>
          <dd className="stat-num mt-1.5 text-2xl">{clearedCount}<span className="text-base text-muted">/{nodes.length}</span></dd>
        </div>
        <div className="panel p-3">
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Seal className="h-4 w-4" />{t.xpLabel}</dt>
          <dd className="stat-num mt-1.5 text-2xl text-gilt-ink">{xp}</dd>
        </div>
      </dl>
      <p className="mt-2 text-2xs text-muted">{t.xpHint}</p>
      <div className="mt-4">
        {current >= 0
          ? <Button block size="lg" icon={<Play className="h-4 w-4" />} onClick={() => onContinue(current)}>{nodes[current]!.final ? t.openFinal : nodes[current]!.done > 0 ? t.continueLevel(current + 1) : t.startLevel(current + 1)}</Button>
          : <div className="flex items-center justify-center gap-2 rounded-xl border border-success/30 bg-success-soft p-3 text-sm font-semibold"><Trophy className="h-4 w-4 text-success" aria-hidden />{t.allDone}</div>}
      </div>
      {missing.length > 0 && <div className="mt-5 border-t border-border pt-4"><p className="mb-2 text-xs font-semibold text-muted">{t.missingSkills}</p><Chips items={missing.slice(0, 12)} tone="warning" /></div>}
    </section>
  );
}

/** Goals the user writes themselves. They sit outside the levels and are never locked. */
function Goals({ id, goals, done, onToggle, saving }: { id: string; goals: CustomGoal[]; done: ReadonlySet<string>; onToggle: (k: string, on: boolean) => void; saving: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: keys.roadmap(id) });
  const add = useMutation({
    mutationFn: () => api.post(`/career/roadmaps/${id}/goals`, { text: text.trim() }),
    onSuccess: () => { setText(''); setOpen(false); refresh(); },
    onError: (e) => toast.error(errorText(e)),
  });
  const del = useMutation({
    mutationFn: (goalId: string) => api.del(`/career/roadmaps/${id}/goals/${goalId}`),
    onSuccess: refresh,
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="goals">
      <div className="flex items-center justify-between gap-3">
        <h2 id="goals" className="text-lg">{t.goalsTitle}</h2>
        {!open && <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>{t.goalAdd}</Button>}
      </div>
      <p className="mt-1 text-xs text-muted">{goals.length === 0 && !open ? t.goalsEmpty : t.goalsHint}</p>
      {open && (
        <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim().length >= 3) add.mutate(); }}>
          <Input label={t.goalLabel} value={text} maxLength={120} autoFocus onChange={(e) => setText(e.target.value)} placeholder={t.goalPlaceholder} />
          <div className="flex items-end gap-2">
            <Button type="submit" loading={add.isPending} disabled={text.trim().length < 3}>{t.goalSave}</Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setText(''); }}>{S.common.cancel}</Button>
          </div>
        </form>
      )}
      {goals.length > 0 && (
        <ul className="mt-3 space-y-2">
          {goals.map((g) => (
            <li key={g.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><Check1 checked={done.has(g.id)} disabled={saving} label={g.text} onToggle={() => onToggle(g.id, !done.has(g.id))} /></div>
              <button type="button" onClick={() => del.mutate(g.id)} disabled={del.isPending} aria-label={`${S.common.delete}: ${g.text}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-danger-soft hover:text-danger"><Trash2 className="h-4 w-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function RoadmapView() {
  useDocumentTitle(t.title);
  const { id = '' } = useParams();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useRoadmap(id);
  const profile = useProfile();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: (v: { key: string; done: boolean }) => api.put<{ done: string[] }>(`/career/roadmaps/${id}/progress`, v),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.roadmap(id) });
      const prev = qc.getQueryData<Roadmap>(keys.roadmap(id));
      if (prev) { const set = new Set(prev.progress.done); if (v.done) set.add(v.key); else set.delete(v.key); qc.setQueryData<Roadmap>(keys.roadmap(id), { ...prev, progress: { done: [...set] } }); }
      return { prev };
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(keys.roadmap(id), ctx.prev); toast.error(errorText(e) || t.savingFailed); },
    onSettled: () => { qc.invalidateQueries({ queryKey: keys.roadmap(id) }); },
  });

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} message={q.error instanceof Error ? q.error.message : undefined} />;
  const { roadmap: r, projects } = q.data;
  const custom = q.data.custom ?? [];
  const done = new Set(q.data.progress?.done ?? []);
  const { levels, finalOpen } = computeLevels(r.phases, done);
  const checklistDone = r.jobReadyChecklist.filter((_, i) => done.has(`c${i}`)).length;
  const nodes = buildNodes(r.phases, levels, finalOpen, checklistDone, r.jobReadyChecklist.length);
  const totals = computeTotals(r, custom, done);
  const level = profile.data?.experienceLevel === '1-3' || profile.data?.experienceLevel === '3-5' ? 'experienced' : 'fresher';
  const onToggle = (key: string, on: boolean) => save.mutate({ key, done: on });
  const finalIdx = r.phases.length;
  const onLocked = (i: number) => toast.info(i === finalIdx ? t.finalLocked : t.lockedToast(i + 1));
  const opened = openIdx === null ? null : nodes[openIdx];
  // A node opens only when the same lock rules say it may; a stale index never shows a locked level.
  const canShow = opened && opened.kind !== 'locked';

  return (
    <>
      <BackLink to="/career">{t.back}</BackLink>
      <PageHeader title={q.data.role} subtitle={r.summary} actions={<Badge tone="gilt">{t.total(r.estimatedTotalWeeks)}</Badge>} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="lg:col-start-2 lg:row-start-1">
          <Scoreboard nodes={nodes} steps={totals.steps} stepsDone={totals.stepsDone} xp={totals.xp} missing={r.missingSkills} onContinue={setOpenIdx} />
        </div>

        <section aria-labelledby="path-h" className="lg:col-start-1 lg:row-span-3 lg:row-start-1">
          <h2 id="path-h" className="sr-only">{t.phasesTitle}</h2>
          <LevelPath nodes={nodes} label={t.pathLabel(q.data.role)} onOpen={setOpenIdx} onLocked={onLocked} />
        </section>

        <div className="lg:col-start-2">
          <Goals id={id} goals={custom} done={done} onToggle={onToggle} saving={save.isPending} />
        </div>

        {/* The roadmap ends where applying starts, so the next step is one click away. */}
        <section className="card flex flex-col gap-3 p-4 sm:p-5 lg:col-start-2">
          <div className="flex items-start gap-3">
            <IconTile><Briefcase className="h-5 w-5" aria-hidden /></IconTile>
            <div className="flex-1"><h2 className="text-lg">{t.pipelineTitle}</h2><p className="text-sm text-muted">{t.pipelineBody}</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/jobs?role=${encodeURIComponent(q.data.role)}`} className={buttonClass('secondary', 'sm')}>{t.findJobs}</Link>
            <Link to="/jobs/saved" className={buttonClass('primary', 'sm')}>{t.pipelineCta}</Link>
          </div>
        </section>
      </div>

      <Modal open={!!canShow} onClose={() => setOpenIdx(null)} size="lg" title={opened ? `${opened.name}: ${opened.title}` : ''}>
        {canShow && openIdx !== null && (openIdx < finalIdx
          ? <PhaseLesson key={openIdx} p={r.phases[openIdx]!} n={openIdx + 1} state={levels[openIdx]!} done={done} onToggle={onToggle} saving={save.isPending} level={level} onNext={() => setOpenIdx(openIdx + 1)} />
          : <FinalLesson key="final" r={r} projects={projects} done={done} onToggle={onToggle} saving={save.isPending} />)}
      </Modal>
    </>
  );
}
