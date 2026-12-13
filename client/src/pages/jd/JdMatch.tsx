import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Upload, X } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, EmptyState, ErrorState, IconTile, InlineNotice, PageHeader, SectionTitle, Skeleton, Stagger, StaggerItem, Tabs, Textarea, buttonClass, useToast, Working } from '@/components/ui';
import { api } from '@/services/api';
import { keys, useCosts, useCreditGate, useLatestResume, useMutation, useQuery, useQueryClient, useRefreshCredits } from '@/services/queries';
import type { JdMatch as JdMatchT, Paged } from '@/services/types';
import { formatDate } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';

const t = S.jd;
const MIN = 100, MAX = 15000, MAX_MB = 4;

export const scoreTone = (n: number | null) => (n === null ? 'neutral' : n >= 70 ? 'success' : n >= 40 ? 'warning' : 'danger') as 'neutral' | 'success' | 'warning' | 'danger';

export default function JdMatch() {
  useDocumentTitle(t.title);
  useExplore('jd-match');
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const costs = useCosts();
  const gate = useCreditGate(costs.JD_MATCH!);
  const refresh = useRefreshCredits();
  const resume = useLatestResume();
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: keys.jdList(page), queryFn: () => api.get<Paged<JdMatchT>>(`/jd-matches?page=${page}&limit=10`) });
  const [mode, setMode] = useState<'text' | 'pdf'>('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const run = useMutation({
    mutationFn: () => {
      const f = new FormData();
      if (mode === 'text') f.append('jdText', text.trim()); else if (file) f.append('jdFile', file);
      return api.upload<JdMatchT>('/jd-matches', f);
    },
    onSuccess: (d) => { refresh(); qc.invalidateQueries({ queryKey: ['jd'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); nav(`/jd-match/${d.id}`); },
    onError: (e) => { refresh(); setError(errorText(e)); toast.error(errorText(e)); },
  });

  const submit = () => {
    setError('');
    if (mode === 'text') {
      const n = text.trim().length;
      if (!n) return setError(t.needInput);
      if (n < MIN) return setError(t.tooShort(MIN));
      if (n > MAX) return setError(t.tooLong(MAX));
    } else if (!file) return setError(t.needInput);
    run.mutate();
  };
  const pick = (f?: File | null) => {
    setError('');
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) return setError(t.notPdf);
    if (f.size > MAX_MB * 1024 * 1024) return setError(t.tooBig(MAX_MB));
    setFile(f);
  };

  if (resume.isLoading) return <Skeleton className="h-64" />;
  if (resume.isError) return <ErrorState onRetry={() => resume.refetch()} />;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      {!resume.data ? (
        <EmptyState title={t.noResumeTitle} message={t.noResumeBody} action={<Link to="/resume" className={buttonClass('primary')}>{t.noResumeCta}</Link>} />
      ) : (
        <section className="card mb-10 p-5 sm:p-7">
          <p className="mb-4 text-sm text-muted">{t.usingResume(resume.data.label)}</p>
          {run.isPending ? (
            <Working title={t.analysing} note={t.analysingNote} steps={t.analysingSteps} secondsEach={5} />
          ) : (
            <>
              <Tabs label={t.title} value={mode} onChange={(m) => { setMode(m); setError(''); }} tabs={[{ id: 'text', label: t.pasteTab }, { id: 'pdf', label: t.pdfTab }]} />
              {mode === 'text' ? (
                <div data-tour="jd-input"><Textarea label={t.textLabel} placeholder={t.textPlaceholder} hint={t.textHint(MIN, MAX)} counter={MAX} rows={10} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} /></div>
              ) : (
                <div>
                  {file ? (
                    <div className="panel flex items-center justify-between gap-3 p-3 text-sm"><span className="flex min-w-0 items-center gap-3"><IconTile size="sm" tone="gilt"><FileText className="h-4 w-4" aria-hidden /></IconTile><span className="min-w-0 break-words">{t.pdfSelected(file.name)}</span></span>
                      <button type="button" onClick={() => setFile(null)} aria-label={t.pdfClear} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" aria-hidden /></button></div>
                  ) : (
                    <button type="button" onClick={() => input.current?.click()} className="group relative flex w-full flex-col items-center overflow-hidden rounded-2xl border border-dashed border-rule bg-surface-2/40 px-4 py-10 text-sm transition duration-300 hover:border-gilt/70 hover:bg-surface-2/70"><span aria-hidden className="pointer-events-none absolute inset-0 paper-lines opacity-40" /><IconTile tone="gilt" className="relative mb-3 transition duration-300 group-hover:-translate-y-0.5"><Upload className="h-5 w-5" aria-hidden /></IconTile><span className="relative font-semibold text-primary underline decoration-gilt underline-offset-4">{t.pickPdf}</span><span className="relative mt-1.5 text-xs text-muted">{t.pdfHint}</span></button>
                  )}
                  <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label={t.pickPdf} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
                </div>
              )}
              {error && <InlineNotice tone="danger" className="mt-3">{error}</InlineNotice>}
              {!gate.enough && <InlineNotice tone="danger" className="mt-3">{gate.message}</InlineNotice>}
              <Button className="mt-5" size="lg" loading={run.isPending} disabled={!gate.enough} disabledReason={gate.message} onClick={submit}>{t.analyse(costs.JD_MATCH!)}</Button>
            </>
          )}
        </section>
      )}

      <SectionTitle title={t.historyTitle} />
      {list.isLoading ? <Skeleton className="h-32" /> : list.isError ? <ErrorState onRetry={() => list.refetch()} /> : !list.data?.items.length ? <div className="card"><EmptyState message={t.historyEmpty} /></div> : (
        <>
          <Stagger as="ul" className="space-y-2.5">{list.data.items.map((i) => (
            <StaggerItem as="li" key={i.id} className="list-none"><Link to={`/jd-match/${i.id}`} className="card card-interactive flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><div className="truncate font-serif text-[1.05rem]">{i.jobTitle ?? t.untitled}</div><div className="mt-0.5 text-xs text-muted">{i.resumeLabel} · {formatDate(i.createdAt)}</div></div>
              <Badge tone={scoreTone(i.score)} className="tabular-nums">{i.score === null ? t.scoreNone : `${i.score}%`}</Badge></Link></StaggerItem>))}</Stagger>
          {list.data.total > list.data.limit && (
            <div className="mt-4 flex items-center justify-between"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{S.common.previous}</Button>
              <span className="text-sm text-muted">{S.common.page(page, Math.ceil(list.data.total / list.data.limit))}</span>
              <Button variant="secondary" size="sm" disabled={page * list.data.limit >= list.data.total} onClick={() => setPage(page + 1)}>{S.common.next}</Button></div>)}
        </>
      )}
    </>
  );
}
