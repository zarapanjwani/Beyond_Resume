import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, ChevronDown, Download, History, RotateCw, X } from 'lucide-react';
import { S } from '@/content/strings';
import { BackLink, Badge, Button, ErrorState, InlineNotice, PageHeader, Reveal, ScoreTile, SectionTitle, Skeleton, buttonClass, useToast } from '@/components/ui';
import { PercentBars, RoundBars } from '@/components/charts/Charts';
import { api, downloadFile } from '@/services/api';
import { keys, useQuery } from '@/services/queries';
import type { InterviewReport, ReportQuestion, RoundType, SummaryJson } from '@/services/types';
import { cx, formatDateTime, formatDuration } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { letter, roundName, scoreTone } from './util';

const t = S.interview.report;
const List = ({ title, items }: { title: string; items: string[] | undefined }) => !items?.length ? null : (<div className="min-w-0"><h4 className="eyebrow mb-2">{title}</h4><ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-gilt">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>);
const pct = (n: number | null) => (n === null ? t.noScore : `${Math.round(n)}%`);

export default function Report() {
  useDocumentTitle(t.title);
  const { id = '' } = useParams();
  const toast = useToast();
  const q = useQuery({ queryKey: keys.interviewReport(id), queryFn: () => api.get<InterviewReport>(`/interview/sessions/${id}/report`) });
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <><p className="sr-only" role="status">{t.loading}</p><Skeleton className="h-96" /></>;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} message={q.error instanceof Error ? q.error.message : undefined} />;
  const r = q.data;
  const s = r.session;

  return (
    <>
      <BackLink to="/interview">{t.back}</BackLink>
      <PageHeader title={`${t.title}: ${s.role}`} subtitle={`${S.interview.difficulty[s.difficulty as 'beginner']} · ${S.interview.level[s.level === 'experienced' ? 'experienced' : 'fresher']} · ${s.resumeLabel}`}
        actions={<>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={busy} onClick={async () => { setBusy(true); try { await downloadFile(`/interview/sessions/${id}/report/pdf`, 'interview-report.pdf'); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); } }}>{t.pdf}</Button>
          <Link to={`/interview?role=${encodeURIComponent(s.role)}`} className={buttonClass()}><RotateCw className="h-4 w-4" aria-hidden />{t.retake}</Link></>} />

      <Reveal className="mb-4 grid gap-4 md:grid-cols-3">
        <section aria-label={t.overall} className="flex">
          {s.overallScore === null ? (
            <div className="card card-framed flex w-full flex-col items-center justify-center p-7 text-center">
              <div className="eyebrow">{t.overall}</div>
              <div className="stat-num my-3 text-6xl text-muted">—</div>
              <Badge tone="neutral">{t.noScore}</Badge>
              <div className="mt-2 text-xs text-muted">{t.overallNote}</div>
            </div>
          ) : (
            <ScoreTile className="w-full" label={t.overall} score={Math.round(s.overallScore)} note={t.overallNote}
              badge={<Badge tone={scoreTone(s.overallScore)}>{s.overallScore >= 70 ? 'Strong' : s.overallScore >= 40 ? 'Fair' : 'Low'}</Badge>} />
          )}
        </section>
        <section className="card p-5 md:col-span-2" aria-labelledby="rp-rounds">
          <SectionTitle id="rp-rounds" title={t.roundScores} />
          <ul className="space-y-2">{r.rounds.map((x) => (
            <li key={x.id} className="panel flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span className="font-semibold">{roundName(x.type, s.roleCategory)}</span>
              <span className="flex flex-wrap items-center gap-2">
                {x.basicEvaluation && <Badge tone="warning">{t.basicBadge}</Badge>}
                {x.partial && <Badge>{t.partial}</Badge>}
                <Badge tone={x.status === 'completed' ? 'success' : x.status === 'incomplete' ? 'warning' : 'neutral'}>{t.status[x.status as 'completed'] ?? x.status}</Badge>
                <Badge tone={scoreTone(x.score)} className="tabular-nums">{pct(x.score)}</Badge>
              </span>
            </li>))}</ul>
          <p className="mt-3 text-xs text-muted">{t.duration}: {formatDuration(s.durationSec)}{s.endedAt ? ` · ${t.completedOn} ${formatDateTime(s.endedAt)}` : ''}</p>
        </section>
      </Reveal>

      {r.rounds.some((x) => x.basicEvaluation) && <InlineNotice tone="warning" className="mb-4">{t.basicNote}</InlineNotice>}

      <Reveal as="section" className="card mb-4 grid gap-5 p-5 md:grid-cols-2">
        <List title={t.strengths} items={r.overallSummary.strengths} /><List title={t.weaknesses} items={r.overallSummary.weaknesses} />
        <List title={t.improve} items={r.overallSummary.improvementAreas} /><List title={t.study} items={r.overallSummary.studyTopics} />
        <div className="md:col-span-2"><List title={t.next} items={r.overallSummary.nextSteps} /></div>
      </Reveal>

      <Reveal className="mt-8">
      <SectionTitle title={t.charts} className="ledger-rule" />
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        {r.charts.roundComparison.length > 1 && <section className="card p-5"><h3 className="mb-3">{t.roundCompare}</h3><RoundBars data={r.charts.roundComparison.map((x) => ({ name: S.interview.rounds[x.round], value: x.score }))} /></section>}
        {r.charts.aptitudeByCategory.length > 0 && <section className="card p-5"><h3 className="mb-3">{t.byCategory}</h3><PercentBars data={r.charts.aptitudeByCategory} /></section>}
        {r.charts.technicalByTopic.length > 0 && <section className="card p-5"><h3 className="mb-3">{t.byTopic}</h3><PercentBars data={r.charts.technicalByTopic} /></section>}
        {r.charts.behaviouralByCriteria.length > 0 && <section className="card p-5"><h3 className="mb-3">{t.byCriteria}</h3><PercentBars data={r.charts.behaviouralByCriteria} /></section>}
      </div>
      </Reveal>

      <div className="space-y-6">{r.rounds.filter((x) => x.questions.length || x.summary).map((x) => <RoundDetail key={x.id} round={x} category={s.roleCategory} />)}</div>

      <div className="mt-8"><Link to="/interview" className={buttonClass('secondary')}><History className="h-4 w-4" aria-hidden />{t.history}</Link></div>
    </>
  );
}

function RoundDetail({ round, category }: { round: InterviewReport['rounds'][number]; category?: 'technical' | 'non_technical' }) {
  const [open, setOpen] = useState(false);
  const sm: SummaryJson | null = round.summary;
  const type: RoundType = round.type;
  return (
    <Reveal as="section" className="card p-5">
      <div className="ledger-rule mb-4 flex flex-wrap items-center gap-2"><h2 className="mr-1">{roundName(type, category)}</h2><Badge tone={scoreTone(round.score)} className="tabular-nums">{pct(round.score)}</Badge>
        {type === 'aptitude' && round.stats.correct !== null && <Badge tone="success">{t.correct(round.stats.correct)}</Badge>}
        <span className="text-xs text-muted">{t.attempted(round.stats.attempted, round.stats.total)}</span>
        {sm?.mode === 'basic' && <Badge tone="warning">{t.basicSummary}</Badge>}</div>
      {sm && (<div className="mb-4 space-y-4"><p className="font-serif text-[0.95rem] leading-relaxed">{sm.overview}</p>
        <div className="grid gap-4 md:grid-cols-2"><List title={t.strengths} items={sm.strengths} /><List title={t.weaknesses} items={sm.weaknesses} /><List title={t.improve} items={sm.improvementAreas} /><List title={t.study} items={sm.studyTopics} /></div></div>)}
      {round.questions.length > 0 && (<>
        <Button variant="secondary" size="sm" onClick={() => setOpen(!open)} aria-expanded={open} icon={<ChevronDown className={cx('h-4 w-4 transition', open && 'rotate-180')} />}>{open ? t.hideQuestions : t.showQuestions} ({round.questions.length})</Button>
        {open && <ol className="mt-4 space-y-3">{round.questions.map((qq) => <li key={qq.orderNo}>{qq.kind === 'mcq' ? <McqItem q={qq} /> : <OpenItem q={qq} />}</li>)}</ol>}
      </>)}
    </Reveal>
  );
}

function McqItem({ q }: { q: ReportQuestion }) {
  const none = q.selectedIndex === null;
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 flex-1 basis-56 font-serif text-base leading-relaxed"><span className="mr-1 text-gilt-ink tabular-nums">{q.orderNo}.</span>{q.text}</p>
        <Badge tone={q.correct ? 'success' : none ? 'neutral' : 'danger'}>{q.correct ? <><Check className="mr-1 inline h-3 w-3" aria-hidden />{t.correctLabel}</> : none ? t.skippedLabel : <><X className="mr-1 inline h-3 w-3" aria-hidden />{t.wrongLabel}</>}</Badge></div>
      {q.category && <p className="eyebrow mb-2">{q.category}</p>}
      <ul className="space-y-1.5 text-sm">{q.options?.map((o, i) => (
        <li key={i} className={cx('flex gap-2 rounded-lg px-3 py-1.5', i === q.correctIndex ? 'bg-success-soft' : i === q.selectedIndex ? 'bg-danger-soft' : 'bg-surface-2')}>
          <span className="font-bold">{letter(i)}</span><span className="min-w-0 flex-1 break-words">{o}</span>
          {i === q.correctIndex && <span className="text-xs font-semibold text-success">{t.correctAnswer}</span>}{i === q.selectedIndex && i !== q.correctIndex && <span className="text-xs font-semibold text-danger">{t.yourChoice}</span>}</li>))}</ul>
      {q.explanation && <p className="mt-3 text-sm"><span className="font-semibold">{t.explanation}:</span> {q.explanation}</p>}
    </div>
  );
}

function OpenItem({ q }: { q: ReportQuestion }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 flex-1 basis-56 font-serif text-base leading-relaxed"><span className="mr-1 text-gilt-ink tabular-nums">{q.orderNo}.</span>{q.text}</p>
        <span className="flex flex-wrap gap-1.5">{q.isFollowUp && <Badge>{t.followUp}</Badge>}{q.isFallback && <Badge>{t.fallbackQ}</Badge>}{q.mode === 'basic' && <Badge tone="warning">{t.basicBadge}</Badge>}
          {q.score !== null && q.maxScore !== null && <Badge tone={scoreTone((q.score / q.maxScore) * 100)}>{t.marks(Math.round(q.score * 10) / 10, q.maxScore)}</Badge>}</span></div>
      <div className="panel mb-3 p-3 text-sm"><div className="eyebrow mb-1">{t.yourAnswer}{q.submittedBy === 'timeout' ? ` · ${t.timeout}` : ''}</div>{q.answer?.trim() ? <p className="whitespace-pre-wrap">{q.answer}</p> : <p className="text-muted">{t.noAnswer}</p>}
        {q.understoodAs && q.understoodAs !== q.answer && <><div className="eyebrow mb-1 mt-3">{t.understoodAs}</div><p className="whitespace-pre-wrap">{q.understoodAs}</p></>}</div>
      {q.insufficient && <InlineNotice tone="warning" className="mb-3">{t.insufficient}</InlineNotice>}
      {q.summary && <p className="mb-3 text-sm">{q.summary}</p>}
      <div className="grid gap-4 md:grid-cols-2"><List title={t.wentWell} items={q.whatWentWell} /><List title={t.missing} items={q.whatWasMissing} /><List title={t.howImprove} items={q.howToImprove} /><List title={t.expected} items={q.expectedConcepts} /></div>
      {q.dimensions && q.dimensions.length > 0 && (<div className="mt-4"><h4 className="eyebrow mb-2">{t.dimensions}</h4>
        <ul className="space-y-1.5 text-sm">{q.dimensions.map((d) => <li key={d.key} className="rounded-lg bg-surface-2 px-3 py-1.5"><div className="flex justify-between gap-2"><span>{d.label}</span><span className="shrink-0 font-semibold tabular-nums">{Math.round(d.score * 10) / 10} / {d.max}</span></div>{d.evidence && <p className="mt-0.5 text-xs italic text-muted">{t.evidence}: “{d.evidence}”</p>}</li>)}</ul></div>)}
    </div>
  );
}
