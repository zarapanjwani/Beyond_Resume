import { useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Compass, Download, Eye, FileText, Hammer, Lock, Pencil, Trash2, Upload } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, IconTile, InlineNotice, PageHeader, SectionTitle, Skeleton, Stagger, StaggerItem, buttonClass, useToast } from '@/components/ui';
import { api, downloadFile } from '@/services/api';
import { keys, useMutation, useQueryClient, useRecommendations, useResumes } from '@/services/queries';
import type { Resume as ResumeT } from '@/services/types';
import { formatDate, cx } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';

const MAX_MB = 5;

function UploadCard() {
  const t = S.resume;
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');

  const upload = useMutation({
    mutationFn: (file: File) => { const f = new FormData(); f.append('file', file); return api.upload<{ resume: ResumeT; foundNothing: boolean; rolesGenerated: boolean; rolesError: string | null }>('/resumes', f); },
    onSuccess: (d) => {
      // The resume is read and confirmed by the server. Refresh everything that depends on the latest resume.
      for (const k of [keys.resumes, keys.latestResume, keys.dashboard, keys.recs, keys.interviewSetup]) qc.invalidateQueries({ queryKey: k });
      navigate(`/resume/${d.resume.id}`, { state: { foundNothing: d.foundNothing, analyzed: !d.foundNothing, rolesGenerated: d.rolesGenerated, rolesError: d.rolesError } });
    },
    onError: (e) => { setError(errorText(e)); toast.error(errorText(e)); },
  });

  function pick(file?: File | null) {
    setError('');
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return setError(t.notPdf);
    if (file.size > MAX_MB * 1024 * 1024) return setError(t.tooBig(MAX_MB));
    upload.mutate(file);
  }
  const openChooser = () => { if (!upload.isPending) input.current?.click(); };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); };

  return (
    <section className="card card-framed flex flex-col p-5 sm:p-7" aria-labelledby="up-h" data-tour="resume-upload">
      <div className="mb-5 flex items-start gap-3">
        <IconTile tone="solid"><Upload className="h-5 w-5" aria-hidden /></IconTile>
        <div><h2 id="up-h">{t.uploadTitle}</h2><p className="mt-0.5 text-sm text-muted">{t.uploadLead}</p></div>
      </div>
      {/* The whole box opens the file chooser, not only the text link. The input sits outside so its own click does not loop. */}
      <div role="button" tabIndex={upload.isPending ? -1 : 0} aria-label={t.uploadTitle} aria-disabled={upload.isPending}
        onClick={openChooser} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChooser(); } }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
        className={cx('group relative flex flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-4 py-10 text-center outline-none transition duration-300 focus-visible:ring-2 focus-visible:ring-ring/40',
          drag ? 'scale-[1.01] border-gilt bg-gilt-soft' : 'border-rule bg-surface-2/40 hover:border-gilt/70 hover:bg-surface-2/70', upload.isPending && 'cursor-wait')}>
        <div aria-hidden className="pointer-events-none absolute inset-0 paper-lines opacity-40" />
        {/* A sheet that lifts as you hover or drag a file over */}
        <div aria-hidden className={cx('relative mb-4 h-16 w-12 rounded-[4px] border border-border bg-surface shadow-card transition duration-500 ease-ledger', drag ? '-translate-y-2 rotate-[-4deg] shadow-lift' : 'group-hover:-translate-y-1 group-hover:rotate-[-2deg] group-hover:shadow-lift')}>
          <span className="absolute left-2 right-4 top-2.5 h-1 rounded bg-primary/70" />
          {[5, 7, 9, 11].map((n) => <span key={n} className="absolute left-2 right-2 h-[3px] rounded bg-fg/15" style={{ top: n * 4 }} />)}
          {upload.isPending && <span className="absolute inset-x-0 top-0 h-1/3 animate-[shimmer_1.2s_linear_infinite] bg-gradient-to-b from-gilt/0 via-gilt/30 to-gilt/0" />}
        </div>
        {upload.isPending ? <p className="relative text-sm font-semibold" role="status">{t.uploading}</p> : (
          <>
            <p className="relative text-sm">{t.dropHere} <span className="font-semibold text-primary underline decoration-gilt underline-offset-4">{t.browse}</span></p>
            <p className="relative mt-1.5 text-xs text-muted">{t.uploadHint}</p>
          </>
        )}
      </div>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {error && (
        <InlineNotice tone="danger" className="mt-3">
          {error}
          {/* A refused file is usually the wrong PDF, so point at the way out. */}
          {/valid resume/i.test(error) && <> <Link to="/resume/builder" className="font-semibold underline">{t.buildInstead}</Link></>}
        </InlineNotice>
      )}
      <div className="mt-4 flex gap-3 rounded-xl border border-border p-4 text-xs text-muted">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gilt-ink" aria-hidden />
        <div className="space-y-1"><p className="font-semibold text-fg">{t.privacyTitle}</p><p>{t.privacyStores} {t.privacyAi} {t.privacyNever}</p></div>
      </div>
    </section>
  );
}

function BuildCard() {
  const t = S.resume;
  return (
    <section className="card flex flex-col overflow-hidden" aria-labelledby="build-h">
      <div className="relative flex-1 bg-sidebar p-5 text-sidebar-fg sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06] [mask-image:linear-gradient(180deg,transparent_25%,black_60%,transparent)] [background-image:repeating-linear-gradient(180deg,transparent_0_31px,rgb(247_247_244)_31px_32px)]" />
        <div className="relative mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gilt/60 text-gilt"><Hammer className="h-5 w-5" aria-hidden /></span>
          <div><h2 id="build-h" className="text-sidebar-fg">{t.buildTitle}</h2><p className="mt-0.5 text-sm text-sidebar-muted">{t.buildLead}</p></div>
        </div>
        {/* Four template thumbnails fanned out: hover spreads them */}
        <div className="group relative mx-auto mt-2 h-40 w-full max-w-[280px]" aria-hidden>
          {['-rotate-[9deg] -translate-x-16', '-rotate-[3deg] -translate-x-5', 'rotate-[3deg] translate-x-5', 'rotate-[9deg] translate-x-16'].map((tf, i) => (
            <div key={i} className={cx('absolute left-1/2 top-2 h-36 w-[6.5rem] -ml-[3.25rem] rounded-[4px] bg-[#FBFBF8] shadow-lift transition duration-500 ease-ledger group-hover:scale-105', tf, i === 0 && 'group-hover:-translate-x-24', i === 3 && 'group-hover:translate-x-24')}>
              <span className={cx('absolute left-2 right-2 top-3 h-2 rounded-sm', ['bg-[#16302B]', 'bg-[#7A2E2E]', 'bg-[#B8943E]', 'bg-[#14211E]'][i])} />
              {[6, 8, 10, 12, 14, 16, 18].map((n) => <span key={n} className="absolute left-2 h-[3px] rounded bg-[#14211E]/15" style={{ top: n * 6, right: n % 4 ? 10 : 22 }} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border p-4 sm:px-7">
        <span className="text-xs text-muted">{S.builder.free}</span>
        <Link to="/resume/builder" className={buttonClass('primary')}>{t.buildCta}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
    </section>
  );
}

/** After a resume is in: the one obvious next step is the roles that suit it. */
function NextStep() {
  const t = S.resume;
  const recs = useRecommendations();
  if (recs.isLoading || recs.isError) return null;
  const ready = (recs.data?.recommendation?.roles.length ?? 0) > 0;
  return (
    <section aria-labelledby="next-h" className="card card-framed flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
      <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gilt text-[rgb(20_24_20)] shadow-[0_5px_0_rgb(var(--shadow)/0.25)]"><Compass className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <h2 id="next-h">{ready ? t.nextReadyTitle : t.nextPendingTitle}</h2>
        <p className="mt-0.5 text-sm text-muted">{ready ? t.nextReadyBody : t.nextPendingBody}</p>
      </div>
      <Link to="/career?from=resume" className={buttonClass('primary', 'lg', 'w-full sm:w-auto')}><Compass className="h-4 w-4" aria-hidden />{ready ? t.viewRoles : t.findRoles}</Link>
    </section>
  );
}

function ResumeRow({ r, onDelete }: { r: ResumeT; onDelete: (r: ResumeT) => void }) {
  const t = S.resume;
  const toast = useToast();
  const dl = async () => { try { await downloadFile(`/resumes/${r.id}/file`, r.originalFilename ?? 'resume.pdf'); } catch (e) { toast.error(errorText(e)); } };
  return (
    <li className="card card-interactive flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <IconTile tone={r.isLatest ? 'gilt' : 'primary'} className="h-12 w-10 rounded-[6px]"><FileText className="h-5 w-5" aria-hidden /></IconTile>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="truncate font-serif text-[1.05rem]">{r.label}</span>{r.isLatest && <Badge tone="gilt">{S.common.latest}</Badge>}{r.isTailored && <Badge tone="primary">{S.tailor.badge}</Badge>}{!r.confirmed && <Badge tone="warning">{t.needsReview}</Badge>}</div>
          <div className="mt-0.5 text-xs text-muted">{r.source === 'uploaded' ? t.uploaded : t.built} · {formatDate(r.createdAt)} · {t.skillsCount(r.skillsCount)} · {t.projectsCount(r.projectsCount)}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to={`/resume/${r.id}`} className={buttonClass('secondary', 'sm')}>{r.confirmed ? <Eye className="h-4 w-4" aria-hidden /> : <Pencil className="h-4 w-4" aria-hidden />}{r.confirmed ? t.preview : t.review}</Link>
        {r.hasFile && <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={dl}>{t.downloadOriginal}</Button>}
        <Button variant="ghost" size="sm" className="text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => onDelete(r)} aria-label={`${S.common.delete} ${r.label}`}>{S.common.delete}</Button>
      </div>
    </li>
  );
}

export default function Resume() {
  useDocumentTitle(S.resume.title);
  useExplore('resume');
  const t = S.resume;
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useResumes();
  const [target, setTarget] = useState<ResumeT | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/resumes/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: keys.resumes }); qc.invalidateQueries({ queryKey: keys.dashboard }); qc.invalidateQueries({ queryKey: keys.recs }); qc.invalidateQueries({ queryKey: keys.interviewSetup }); toast.success(t.deleted); setTarget(null); },
    onError: (e) => { toast.error(errorText(e)); setTarget(null); },
  });

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="space-y-10">
        {data?.some((r) => r.isLatest && r.confirmed) && <NextStep />}
        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          <UploadCard />
          <BuildCard />
        </div>
        <section aria-labelledby="list-h">
          <SectionTitle id="list-h" title={t.listTitle} />
          {isLoading ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
            : isError ? <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />
            : data!.length === 0 ? <div className="card"><EmptyState title={t.listEmpty} message={t.listEmptyBody} icon={<FileText className="h-6 w-6" aria-hidden />} /></div>
            : <Stagger as="ul" className="space-y-3">{data!.map((r) => <StaggerItem as="li" key={r.id} className="list-none"><ResumeRow r={r} onDelete={setTarget} /></StaggerItem>)}</Stagger>}
        </section>
      </div>
      <ConfirmDialog open={!!target} danger title={t.deleteTitle} message={t.deleteBody} confirmLabel={S.common.delete} loading={del.isPending} onConfirm={() => target && del.mutate(target.id)} onClose={() => setTarget(null)} />
    </>
  );
}
