import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GitCompare } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, EmptyState, ErrorState, Input, Select, Skeleton, InlineNotice, SectionTitle, Stagger, StaggerItem, buttonClass } from '@/components/ui';
import { ScoreLine } from '@/components/charts/Charts';
import { api } from '@/services/api';
import { keys, useQuery } from '@/services/queries';
import type { InterviewHistory as HistoryT } from '@/services/types';
import { formatDateTime, formatDuration, cx } from '@/utils/format';
import { keepPreviousData } from '@tanstack/react-query';

const t = S.interview.history;
const tone = (s: number | null) => (s === null ? 'neutral' : s >= 70 ? 'success' : s >= 40 ? 'warning' : 'danger') as 'neutral' | 'success' | 'warning' | 'danger';
const statusTone = (s: string) => (s === 'completed' ? 'success' : s === 'in_progress' ? 'primary' : s === 'abandoned' ? 'neutral' : 'warning') as 'success' | 'primary' | 'neutral' | 'warning';

export function InterviewHistory() {
  const nav = useNavigate();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('');
  const [round, setRound] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [warn, setWarn] = useState('');
  const qs = new URLSearchParams({ page: String(page), limit: '10', ...(role.trim() && { role: role.trim() }), ...(round && { round }), ...(status && { status }) }).toString();
  const q = useQuery({ queryKey: keys.interviewHistory(qs), queryFn: () => api.get<HistoryT>(`/interview/sessions?${qs}`), placeholderData: keepPreviousData });
  const filtered = Boolean(role.trim() || round || status);

  const toggle = (id: string) => { setWarn(''); setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1]!, id] : [...p, id])); };
  const compare = () => { if (picked.length !== 2) return setWarn(S.interview.compare.invalid); nav(`/interview/compare?a=${picked[0]}&b=${picked[1]}`); };

  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2" aria-labelledby="ih-progress"><SectionTitle id="ih-progress" title={t.progress} />
          {d.progress.length < 1 ? <p className="text-sm text-muted">{t.progressEmpty}</p> : <ScoreLine data={d.progress.map((p) => ({ label: new Date(p.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), score: p.score, tip: p.role }))} />}</section>
        <section className="card p-5" aria-labelledby="ih-focus"><SectionTitle id="ih-focus" title={t.focus} sub={t.focusBody} />
          {!d.focusAreas.length ? <p className="text-sm text-muted">{t.focusEmpty}</p> : <ul className="divide-y divide-border">{d.focusAreas.map((f) => <li key={`${f.kind}-${f.name}`} className="flex items-start justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"><span className="min-w-0 break-words">{f.name}</span><span className="shrink-0 text-right"><Badge tone={f.kind === 'weak_area' ? 'warning' : 'primary'}>{f.kind === 'weak_area' ? t.weak : t.missed}</Badge><span className="mt-0.5 block text-xs text-muted">{t.focusTimes(f.times)}</span></span></li>)}</ul>}</section>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="w-44"><Input label={t.filterRole} value={role} maxLength={60} onChange={(e) => { setRole(e.target.value); setPage(1); }} /></div>
          <div className="w-40"><Select label={t.filterRound} value={round} placeholder={t.all} onChange={(e) => { setRound(e.target.value); setPage(1); }} options={(['aptitude', 'technical', 'hr'] as const).map((r) => ({ value: r, label: S.interview.rounds[r] }))} /></div>
          <div className="w-44"><Select label={t.filterStatus} value={status} placeholder={t.all} onChange={(e) => { setStatus(e.target.value); setPage(1); }} options={(Object.keys(t.statusOptions) as Array<keyof typeof t.statusOptions>).map((k) => ({ value: k, label: t.statusOptions[k] }))} /></div>
          <Button variant="secondary" className="ml-auto" icon={<GitCompare className="h-4 w-4" />} onClick={compare}>{t.compare}</Button>
        </div>
        <p className="mb-3 text-xs text-muted">{t.compareHint}</p>
        {warn && <InlineNotice tone="warning" className="mb-3">{warn}</InlineNotice>}

        {!d.items.length ? <EmptyState message={filtered ? t.emptyFiltered : t.empty} /> : (
          <Stagger as="ul" className="space-y-2">{d.items.map((i) => {
            const selectable = i.status !== 'in_progress' && i.status !== 'initializing';
            return (
              <StaggerItem as="li" key={i.id} className={cx('card flex flex-wrap items-center gap-3 p-4 transition-colors sm:flex-nowrap', picked.includes(i.id) && 'border-primary shadow-[inset_3px_0_0_rgb(var(--gilt))]')}>
                <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" disabled={!selectable} checked={picked.includes(i.id)} onChange={() => toggle(i.id)} aria-label={t.selectOne(`${i.role} ${formatDateTime(i.createdAt)}`)} />
                <div className="min-w-0 flex-1 basis-40">
                  <div className="flex flex-wrap items-center gap-2"><span className="break-words font-semibold">{i.role}</span><Badge tone={statusTone(i.status)}>{t.statusLabel[i.status as keyof typeof t.statusLabel] ?? i.status}</Badge></div>
                  <div className="mt-0.5 text-xs text-muted">{formatDateTime(i.createdAt)} · {i.rounds.map((r) => S.interview.rounds[r.type]).join(', ')} · {S.interview.difficulty[i.difficulty as 'beginner']} · {formatDuration(i.durationSec)}</div>
                </div>
                <Badge tone={tone(i.overallScore)} className="tabular-nums">{i.overallScore === null ? t.none : `${Math.round(i.overallScore)}%`}</Badge>
                {i.status === 'in_progress' ? <Link to={`/interview/live/${i.id}`} className={buttonClass('primary', 'sm')}>{t.continue}</Link> : <Link to={`/interview/report/${i.id}`} className={buttonClass('secondary', 'sm')}>{t.viewReport}</Link>}
              </StaggerItem>
            );
          })}</Stagger>
        )}
        {d.total > d.limit && (<div className="mt-4 flex items-center justify-between"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{S.common.previous}</Button><span className="text-sm text-muted">{S.common.page(page, Math.ceil(d.total / d.limit))}</span><Button variant="secondary" size="sm" disabled={page * d.limit >= d.total} onClick={() => setPage(page + 1)}>{S.common.next}</Button></div>)}
      </section>
    </div>
  );
}
