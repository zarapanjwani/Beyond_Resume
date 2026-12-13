import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Briefcase, Download, FilePlus2, Trash2 } from 'lucide-react';
import { S } from '@/content/strings';
import { BackLink, Badge, Button, ConfirmDialog, ErrorState, InlineNotice, PageHeader, ProgressBar, Reveal, ScoreTile, Skeleton, buttonClass, useToast } from '@/components/ui';
import { api, downloadFile } from '@/services/api';
import { keys, useMutation, useQuery, useQueryClient } from '@/services/queries';
import type { JdMatch } from '@/services/types';
import { useCosts, useCreditGate } from '@/services/queries';
import { formatDate } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { scoreTone } from './JdMatch';

const t = S.jd;
const List = ({ title, items }: { title: string; items: string[] }) => !items.length ? null : (
  <section className="card p-5 sm:p-6"><h3 className="mb-3 font-serif text-lg font-normal">{title}</h3><ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-gilt">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></section>
);
const Chips = ({ items, tone }: { items: string[]; tone: 'success' | 'danger' }) => items.length ? <div className="flex flex-wrap gap-1.5">{items.map((x) => <Badge key={x} tone={tone}>{x}</Badge>)}</div> : <span className="text-xs text-muted">{t.noSkills}</span>;

export default function JdResult() {
  useDocumentTitle(t.title);
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: keys.jd(id), queryFn: () => api.get<JdMatch>(`/jd-matches/${id}`) });
  const costs = useCosts();
  const gate = useCreditGate(costs.RESUME_AI_BUILD!);
  const tailor = useMutation({
    mutationFn: () => api.post<{ draft: { id: string }; complete: boolean }>(`/jd-matches/${id}/tailor`),
    onSuccess: (d) => { toast.info(d.complete ? S.tailor.ready : S.tailor.needDetails); nav(`/resume/builder/${d.draft.id}`); },
    onError: (e) => toast.error(errorText(e)),
  });
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const del = useMutation({ mutationFn: () => api.del(`/jd-matches/${id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['jd'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); qc.invalidateQueries({ queryKey: keys.careerHistory }); toast.success(t.deleted); nav('/jd-match'); }, onError: (e) => toast.error(errorText(e)) });

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data?.result) return <ErrorState onRetry={() => q.refetch()} message={q.error instanceof Error ? q.error.message : undefined} />;
  const r = q.data.result;

  return (
    <>
      <BackLink to="/jd-match">{t.back}</BackLink>
      <PageHeader title={q.data.jobTitle ?? t.untitled} subtitle={`${q.data.resumeLabel} · ${formatDate(q.data.createdAt)}`}
        actions={<><Button icon={<FilePlus2 className="h-4 w-4" />} loading={tailor.isPending} disabled={!gate.enough} disabledReason={gate.message} onClick={() => tailor.mutate()}>{S.tailor.button}</Button>
          <Link to={`/jobs?role=${encodeURIComponent(q.data.jobTitle ?? '')}`} className={buttonClass('secondary')}><Briefcase className="h-4 w-4" aria-hidden />{S.tailor.findJobs}</Link>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={busy} onClick={async () => { setBusy(true); try { await downloadFile(`/jd-matches/${id}/pdf`, 'jd-match.pdf'); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); } }}>{t.download}</Button>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm(true)}>{S.common.delete}</Button></>} />
      <p className="-mt-2 mb-4 text-xs text-muted">{gate.enough ? S.tailor.note : gate.message}</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {r.score === null ? (
          <section className="card card-framed flex flex-col items-center justify-center p-7 text-center">
            <div className="eyebrow">{t.score}</div>
            <div className="stat-num my-3 text-6xl text-muted" aria-label={`${t.score}: ${t.scoreNone}`}>—</div>
            <Badge tone={scoreTone(r.score)}>{t.scoreNone}</Badge>
            <p className="mt-2 text-xs text-muted">{t.scoreNote}</p>
          </section>
        ) : (
          <ScoreTile label={t.score} score={r.score} badge={<Badge tone={scoreTone(r.score)}>{r.score >= 70 ? 'Strong' : r.score >= 40 ? 'Fair' : 'Low'}</Badge>} note={t.scoreNote} />
        )}
        <section className="card p-5 sm:p-6 lg:col-span-2"><h3 className="mb-2 font-serif text-lg font-normal">{t.summary}</h3><p className="text-sm leading-relaxed">{r.summary}</p>
          {r.experienceRequired && <p className="mt-3 text-sm"><span className="font-semibold">{t.experience}:</span> {r.experienceRequired}</p>}</section>
      </div>
      <Reveal className="mt-4 grid gap-4 md:grid-cols-2">
        {([[t.required, r.matchedRequired, r.missingRequired, r.requiredPct], [t.preferred, r.matchedPreferred, r.missingPreferred, r.preferredPct]] as const).map(([title, m, x, pct]) => (
          <section key={title} className="card space-y-3 p-5 sm:p-6"><div className="flex items-baseline justify-between gap-3"><h3 className="font-serif text-lg font-normal">{title}</h3>{pct !== null && <span className="stat-num text-2xl">{Math.round(pct)}%</span>}</div>
            {pct !== null && <ProgressBar value={pct} label={title} tone={pct >= 70 ? 'success' : 'primary'} />}
            <div><div className="eyebrow mb-1.5">{t.matched}</div><Chips items={m} tone="success" /></div>
            <div><div className="eyebrow mb-1.5">{t.missing}</div><Chips items={x} tone="danger" /></div></section>))}
      </Reveal>
      <Reveal className="mt-4 grid gap-4 md:grid-cols-2">
        <List title={t.strengths} items={r.strengths} />
        <section className="card p-5 sm:p-6"><h3 className="mb-3 font-serif text-lg font-normal">{t.gaps}</h3>{r.skillGaps.length ? <ul className="divide-y divide-border text-sm">{r.skillGaps.map((g) => <li key={g.skill} className="py-2.5 first:pt-0 last:pb-0"><div className="font-semibold">{g.skill}</div><div className="mt-0.5 text-muted">{g.why}</div></li>)}</ul> : <InlineNotice tone="success">{t.noSkills}</InlineNotice>}</section>
        <List title={t.improve} items={r.improvementAreas} />
        <List title={t.suggestions} items={r.resumeSuggestions} />
        <List title={t.responsibilities} items={r.responsibilities} />
      </Reveal>
      <ConfirmDialog open={confirm} title={t.deleteTitle} message={t.deleteBody} confirmLabel={S.common.delete} danger loading={del.isPending} onConfirm={() => del.mutate()} onClose={() => setConfirm(false)} />
    </>
  );
}
