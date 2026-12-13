import { Link } from 'react-router-dom';
import { Bookmark, ExternalLink, MapPin, Wallet, Clock, Briefcase } from 'lucide-react';
import { useQuery, useQueryClient, useMutation, type InfiniteData } from '@tanstack/react-query';
import { S } from '@/content/strings';
import { Badge, buttonClass, useToast } from '@/components/ui';
import { api } from '@/services/api';
import { errorText } from '@/hooks/useApiError';
import { cx, timeAgo } from '@/utils/format';
import type { JobCard, JobCriteria, JobDetail, JobRefine, JobSearchResult, JobsMeta, SiteLink } from '@/services/types';

export const t = S.jobs;

/* ------------------------------------------------------------------ queries */

export const jobKeys = {
  meta: ['jobs', 'meta'] as const,
  search: ['jobs', 'search'] as const,
  saved: ['jobs', 'saved'] as const,
  detail: (id: string) => ['jobs', 'detail', id] as const,
};
export const useJobsMeta = () => useQuery({ queryKey: jobKeys.meta, queryFn: () => api.get<JobsMeta>('/jobs/meta'), staleTime: 5 * 60_000 });

/** Save or unsave a job. Every cached copy of the job flips at once, so cards and the detail page agree. */
export function useSaveToggle() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (j: Pick<JobCard, 'id' | 'saved'>) => {
      if (j.saved) await api.del(`/jobs/${j.id}/saved`); else await api.put(`/jobs/${j.id}/saved`);
      return { id: j.id, saved: !j.saved };
    },
    onSuccess: ({ id, saved }) => {
      qc.setQueriesData<InfiniteData<JobSearchResult>>({ queryKey: jobKeys.search }, (d) => d && ({ ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === id ? { ...x, saved } : x)) })) }));
      qc.setQueryData<JobDetail>(jobKeys.detail(id), (d) => d && { ...d, saved });
      qc.invalidateQueries({ queryKey: jobKeys.saved });
      toast.success(saved ? t.savedToast : t.unsavedToast);
    },
    onError: (e) => toast.error(errorText(e)),
  });
}

/* ------------------------------------------------------------------ the last search, kept for this tab */

export type RoleChoice = { id?: number; text: string };
export type SearchForm = Omit<JobCriteria, 'roleId' | 'roleText'> & { role: RoleChoice };
export type StoredSearch = { form: SearchForm; refine: JobRefine };

const KEY = 'cp.jobs.search';
export const DEFAULT_REFINE: JobRefine = { companies: [], sources: [], requiredSkills: [], salaryListed: false, verifiedOnly: false, sort: 'relevant', view: 'matches' };

export function loadSearch(): StoredSearch | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as StoredSearch;
    return v?.form?.role && Array.isArray(v.form.modes) ? { form: v.form, refine: { ...DEFAULT_REFINE, ...v.refine } } : null;
  } catch { return null; }
}
export function storeSearch(v: StoredSearch | null) {
  try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}
export const toCriteria = ({ role, ...f }: SearchForm): JobCriteria => ({ ...f, ...(role.id ? { roleId: role.id } : { roleText: role.text.trim() }) });

/* ------------------------------------------------------------------ small pieces */

/** timeAgo, but in the middle of a sentence. */
export const ago = (iso: string) => { const a = timeAgo(iso); return a === 'Just now' ? 'just now' : a; };
export const expText = (e: JobCard['experience']) => (e ? t.expRange(e.min, e.max) : null);
export const postedText = (j: Pick<JobCard, 'postedAt' | 'firstSeenAt'>) => (j.postedAt ? t.posted_(ago(j.postedAt)) : t.found(ago(j.firstSeenAt)));
export const modeText = (j: Pick<JobCard, 'workMode' | 'remoteRegion'>) => (j.workMode === 'unknown' ? null : j.workMode === 'remote' && j.remoteRegion ? `${t.modeLabels.remote} · ${j.remoteRegion}` : t.modeLabels[j.workMode]);

/**
 * The match score: a gilt ring with a serif numeral. The one bold mark on a job card.
 * No number at all when there is nothing honest to compare.
 */
export function MatchRing({ score, size = 'md' }: { score: number | null; size?: 'md' | 'lg' }) {
  const d = size === 'lg' ? 112 : 58;
  const stroke = size === 'lg' ? 5 : 3.5;
  const r = (d - stroke) / 2 - 1;
  const c = 2 * Math.PI * r;
  const has = score !== null;
  return (
    <div className="relative shrink-0" style={{ width: d, height: d }} role="img" aria-label={has ? t.scoreLabel(score) : t.noScoreWhy} title={has ? undefined : t.noScoreWhy}>
      <svg viewBox={`0 0 ${d} ${d}`} className="-rotate-90" width={d} height={d} aria-hidden>
        <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="rgb(var(--rule))" strokeWidth={stroke} strokeDasharray={has ? undefined : '3 4'} />
        {has && <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="rgb(var(--gilt))" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} className="transition-[stroke-dashoffset] duration-700 ease-ledger" />}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        {has
          ? <span className={cx('stat-num text-fg', size === 'lg' ? 'text-[2.6rem]' : 'text-[1.35rem]')}>{score}</span>
          : <span className={cx('font-serif italic text-muted', size === 'lg' ? 'text-sm' : 'text-[0.68rem] leading-tight')}>{t.noScore}</span>}
      </span>
    </div>
  );
}

export function SaveButton({ job, compact }: { job: Pick<JobCard, 'id' | 'saved' | 'title'>; compact?: boolean }) {
  const toggle = useSaveToggle();
  return (
    <button type="button" onClick={() => toggle.mutate(job)} disabled={toggle.isPending} aria-pressed={job.saved} aria-label={compact ? `${job.saved ? t.saved : t.save}: ${job.title}` : undefined}
      className={cx(buttonClass('secondary', compact ? 'sm' : 'md'), job.saved && 'border-gilt/60 bg-gilt-soft text-gilt-ink hover:bg-gilt-soft')}>
      <Bookmark className={cx('h-4 w-4', job.saved && 'fill-current')} aria-hidden />
      <span className={cx(compact && 'sr-only sm:not-sr-only')}>{job.saved ? t.saved : t.save}</span>
    </button>
  );
}

export const ApplyLink = ({ url, size = 'sm', long }: { url: string; size?: 'sm' | 'md' | 'lg'; long?: boolean }) => (
  <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', size)}>
    {long ? t.applyLong : t.apply}<ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
  </a>
);

export function StatusBadge({ status }: { status: JobCard['status'] }) {
  if (status === 'closed') return <Badge tone="danger">{t.closed}</Badge>;
  if (status === 'expired') return <Badge tone="warning">{t.expired}</Badge>;
  return null;
}

/** One job in a list. Score on the left, facts in the middle, actions at the foot. */
export function JobRow({ job, from, showScore = true }: { job: JobCard; from: 'search' | 'saved'; showScore?: boolean }) {
  const exp = expText(job.experience);
  const mode = modeText(job);
  const m = job.match;
  const gone = job.status === 'closed' || job.status === 'expired';
  return (
    <article className={cx('card flex gap-4 p-4 sm:gap-5 sm:p-5', gone && 'opacity-80')} aria-labelledby={`job-${job.id}`}>
      {showScore && <div className="pt-0.5"><MatchRing score={m?.score ?? null} /></div>}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold text-muted">{job.company}</span>
          {job.freshness && <Badge tone={job.freshness === 'new' ? 'gilt' : 'primary'}>{t.fresh[job.freshness]}</Badge>}
          <StatusBadge status={job.status} />
        </div>
        <h3 id={`job-${job.id}`} className="mt-0.5 font-serif text-[1.2rem] font-normal leading-snug">
          <Link to={`/jobs/${job.id}`} state={{ from }} className="transition hover:text-primary focus-visible:text-primary">{job.title}</Link>
        </h3>

        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
          {(job.location || job.workMode === 'remote') && (
            <li className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-gilt-ink" aria-hidden />
              {job.location ?? t.modeLabels.remote}{job.distanceKm ? <span className="text-muted/80">({t.km(job.distanceKm)})</span> : null}</li>
          )}
          {mode && <li className="inline-flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5 text-gilt-ink" aria-hidden />{mode}{job.employmentType !== 'unknown' && job.employmentType !== 'full_time' ? `, ${t.typeLabels[job.employmentType]?.toLowerCase()}` : ''}</li>}
          {exp && <li>{exp}</li>}
          {job.salary && <li className="inline-flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5 text-gilt-ink" aria-hidden />{job.salary}</li>}
          <li className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-gilt-ink" aria-hidden />{postedText(job)}</li>
        </ul>

        {m && (m.matched.length > 0 || m.missing.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            {m.matched.length > 0 && <span className="mr-0.5 font-semibold text-success">{t.have}</span>}
            {m.matched.slice(0, 4).map((s) => <span key={s} className="chip border-success/25 bg-success-soft text-success">{s}</span>)}
            {m.missing.length > 0 && <span className={cx('mr-0.5 font-semibold text-muted', m.matched.length > 0 && 'ml-2')}>{t.missing}</span>}
            {m.missing.slice(0, 3).map((s) => <span key={s} className="chip border-dashed bg-transparent text-muted">{s}</span>)}
          </div>
        )}
        {!m && job.skills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">{job.skills.slice(0, 5).map((s) => <span key={s} className="chip text-muted">{s}</span>)}</div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="min-w-0 truncate text-xs text-muted">{t.via(job.source.name)}{job.alsoOn.length > 0 ? `, ${t.alsoOn(job.alsoOn.length)}` : ''}</p>
          <div className="flex items-center gap-2">
            <SaveButton job={job} compact />
            {!gone && <ApplyLink url={job.applyUrl} />}
          </div>
        </div>
      </div>
    </article>
  );
}

/** LinkedIn, Naukri and Internshala: the same search, opened on their site. */
export function SiteLinks({ links }: { links: SiteLink[] }) {
  if (links.length === 0) return null;
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="site-links">
      <h2 id="site-links" className="text-base">{t.sitesTitle}</h2>
      <p className="mt-0.5 text-xs text-muted">{t.sitesBody}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {links.map((l) => (
          <a key={l.site} href={l.url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm')}>
            {l.label}<ExternalLink className="h-3.5 w-3.5 text-gilt-ink" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
          </a>
        ))}
      </div>
    </section>
  );
}

