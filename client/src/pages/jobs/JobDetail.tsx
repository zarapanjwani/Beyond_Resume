import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Building2, Check, CircleSlash, ExternalLink, Loader2, Minus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackLink, Badge, ErrorState, InlineNotice, Skeleton, buttonClass } from '@/components/ui';
import { api } from '@/services/api';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx, formatDate } from '@/utils/format';
import type { JobDetail as Job, JobExplain } from '@/services/types';
import { ApplyLink, MatchRing, SaveButton, StatusBadge, expText, jobKeys, loadSearch, modeText, t, toCriteria } from './shared';

const Row = ({ label, ok, children }: { label: string; ok: boolean | null; children: ReactNode }) => (
  <li className="grid grid-cols-[1.25rem_1fr] gap-x-2.5 border-t border-border py-3 first:border-t-0">
    <span className={cx('mt-0.5 flex h-5 w-5 items-center justify-center rounded-full', ok === true ? 'bg-success-soft text-success' : ok === false ? 'bg-warning-soft text-warning' : 'bg-surface-2 text-muted')} aria-hidden>
      {ok === true ? <Check className="h-3 w-3" /> : ok === false ? <CircleSlash className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
    </span>
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
      <div className="mt-0.5 text-sm">{children}</div>
    </div>
  </li>
);

/** Why this job fits: the score, the one-line reason, and each part of the score. */
function WhyItMatches({ id }: { id: string }) {
  // The last search on this tab, so the reasons match what the user asked for.
  const stored = loadSearch();
  const body = stored ? toCriteria(stored.form) : {};
  const q = useQuery({ queryKey: ['jobs', 'explain', id, body], queryFn: () => api.post<JobExplain>(`/jobs/${id}/explain`, body), staleTime: 5 * 60_000, retry: 1 });
  const x = q.data;
  const e = x?.explanation;
  return (
    <section className="card card-framed p-5 sm:p-6" aria-labelledby="why">
      <h2 id="why" className="text-lg">{t.whyTitle}</h2>
      {q.isLoading ? <div className="mt-4 space-y-3"><Skeleton className="mx-auto h-28 w-28 rounded-full" /><Skeleton className="h-16" /></div>
        : q.isError ? <p className="mt-3 text-sm text-danger">{t.explainError} {errorText(q.error)}</p>
        : !x || !e ? <p className="mt-3 text-sm text-muted">{t.explainError}</p>
        : (
          <>
            <div className="mt-4 flex items-center gap-4">
              <MatchRing score={e.score} size="lg" />
              <p className="text-sm leading-relaxed">{e.summary}</p>
            </div>
            <p className="mt-3 text-xs text-muted">{x.hasSkills ? (x.usedResume ? t.whyResume : t.whySearch) : t.whyNoSkills}</p>
            {!x.roleMatches && <InlineNotice tone="warning" className="mt-3 text-xs">{t.whyOtherRole(x.searchedRole)}</InlineNotice>}
            {x.roleMatches && stored && !x.fitsSearch && <InlineNotice tone="primary" className="mt-3 text-xs">{t.whyOutside}</InlineNotice>}

            <ul className="mt-4">
              <Row label={t.partRole} ok>{t.roleLevel[e.role.level]}</Row>
              <Row label={t.partSkills} ok={!e.skills.known || !x.hasSkills ? null : e.skills.missing.length === 0}>
                {!e.skills.known ? <span className="text-muted">{t.skillsUnknown}</span> : (
                  <div className="space-y-2">
                    {e.skills.matched.length + e.skills.preferredMatched.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">{[...e.skills.matched, ...e.skills.preferredMatched].map((s) => <span key={s} className="chip border-success/25 bg-success-soft text-success">{s}</span>)}</div>
                    )}
                    {e.skills.missing.length > 0 && x.hasSkills && (
                      <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold text-muted">{t.missing}</span>{e.skills.missing.map((s) => <span key={s} className="chip border-dashed bg-transparent text-muted">{s}</span>)}</div>
                    )}
                  </div>
                )}
              </Row>
              <Row label={t.partExperience} ok={e.experience.status === 'not_specified' ? null : true}>
                {t.expStatus[e.experience.status]}{x.experienceLabel ? <span className="text-muted"> ({t.expRange(x.experienceLabel.min, x.experienceLabel.max)})</span> : null}
              </Row>
              <Row label={t.partLocation} ok={e.location.status === 'remote_restricted' ? false : e.location.status === 'remote_unknown' ? null : true}>
                {t.locStatus[e.location.status]!(e.location.city, e.location.km)}
              </Row>
              <Row label={t.partMode} ok={e.mode.status === 'fits' ? true : null}>{t.modeStatus[e.mode.status]}</Row>
            </ul>
            <details className="mt-3 border-t border-border pt-3 text-xs text-muted">
              <summary className="cursor-pointer font-semibold marker:text-gilt">{t.howScored}</summary>
              <p className="mt-2 leading-relaxed">{t.howScoredBody}</p>
            </details>
          </>
        )}
    </section>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium">{children}</dd></div>
);

export default function JobDetail() {
  const { id = '' } = useParams();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const qc = useQueryClient();
  const q = useQuery({ queryKey: jobKeys.detail(id), queryFn: () => api.get<Job>(`/jobs/${id}`), enabled: Boolean(id), retry: 1 });
  const j = q.data;
  useDocumentTitle(j ? `${j.title} at ${j.company}` : t.title);

  // Ask the employer board whether the job is still open. The server limits this to once an hour per job.
  const recheck = useMutation({
    mutationFn: () => api.post<{ status: Job['status']; lastCheckedAt: string; checked: boolean }>(`/jobs/${id}/recheck`),
    onSuccess: (r) => { if (r.checked) qc.setQueryData<Job>(jobKeys.detail(id), (d) => d && { ...d, status: r.status, lastCheckedAt: r.lastCheckedAt }); },
  });
  const asked = useRef('');
  useEffect(() => {
    if (j && j.canRecheck && j.status === 'active' && asked.current !== j.id) { asked.current = j.id; recheck.mutate(); }
  }, [j]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = from === 'saved' ? <BackLink to="/jobs/saved">{t.backSaved}</BackLink> : <BackLink to="/jobs">{t.back}</BackLink>;
  if (q.isLoading) return <>{back}<div className="grid gap-6 lg:grid-cols-[1fr_22rem]"><Skeleton className="h-96 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div></>;
  if (q.isError || !j) return <>{back}<div className="card"><ErrorState message={errorText(q.error)} onRetry={() => q.refetch()} /></div></>;

  const exp = expText(j.experience);
  const mode = modeText(j);
  const gone = j.status === 'closed' || j.status === 'expired';
  const facts: Array<[string, string]> = [
    [t.partLocation, j.location ?? (j.workMode === 'remote' ? t.modeLabels.remote! : t.notStated)],
    [t.partMode, mode ?? t.notStated],
    [t.types, t.typeLabels[j.employmentType] ?? t.notStated],
    [t.partExperience, exp ?? t.notStated],
  ];
  if (j.salary) facts.push([t.salary, j.salary]);

  return (
    <>
      {back}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
        <div className="min-w-0 space-y-6">
          <header className="card p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted"><Building2 className="h-4 w-4 text-gilt-ink" aria-hidden />{j.company}</span>
              {j.freshness && <Badge tone={j.freshness === 'new' ? 'gilt' : 'primary'}>{t.fresh[j.freshness]}</Badge>}
              <StatusBadge status={j.status} />
            </div>
            <h1 className="mt-2 text-[1.9rem] leading-tight sm:text-[2.2rem]">{j.title}</h1>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-3">
              {facts.map(([k, v]) => <Fact key={k} label={k}>{v}</Fact>)}
            </dl>
            {recheck.isPending && <p className="mt-4 inline-flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{t.rechecking}</p>}
            {j.status === 'closed' && <InlineNotice tone="danger" className="mt-4">{t.closedNotice}</InlineNotice>}
            {j.status === 'expired' && <InlineNotice tone="warning" className="mt-4">{t.expiredNotice}</InlineNotice>}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {!gone && <ApplyLink url={j.applyUrl} size="md" long />}
              <SaveButton job={j} />
              {j.linkedinUrl && <a href={j.linkedinUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost')}>{t.linkedin}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}
              {j.companyUrl && <a href={j.companyUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost')}>{t.company}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}
            </div>
            {!gone && <p className="mt-2 text-xs text-muted">{t.applyNote}</p>}
          </header>

          {(j.allSkills.length > 0 || j.preferredSkills.length > 0) && (
            <section className="card p-5 sm:p-7" aria-labelledby="skills">
              <h2 id="skills" className="text-lg">{t.requiredSkills}</h2>
              <div className="mt-3 flex flex-wrap gap-1.5">{j.allSkills.map((s) => <span key={s} className="chip">{s}</span>)}</div>
              {j.preferredSkills.length > 0 && (
                <>
                  <h3 className="mt-5 text-sm font-semibold">{t.preferredSkills}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">{j.preferredSkills.map((s) => <span key={s} className="chip border-dashed bg-transparent">{s}</span>)}</div>
                </>
              )}
            </section>
          )}

          <section className="card p-5 sm:p-7" aria-labelledby="about">
            <h2 id="about" className="text-lg">{t.about}</h2>
            {j.description
              ? <div className="mt-3 max-w-[70ch] whitespace-pre-line text-[0.9375rem] leading-relaxed text-fg/90">{j.description}</div>
              : <p className="mt-3 text-sm text-muted">{t.noDescription}</p>}
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20">
          <WhyItMatches id={j.id} />
          <section className="card p-5" aria-labelledby="facts">
            <h2 id="facts" className="text-base">{t.facts}</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              <div className="col-span-2"><Fact label={t.factSource}>
                <a href={j.sourceUrl} target="_blank" rel="noopener noreferrer" className="link">{j.source.name}</a>
              </Fact></div>
              <Fact label={t.factPosted}>{j.postedAt ? formatDate(j.postedAt) : t.notStated}</Fact>
              <Fact label={t.factFound}>{formatDate(j.firstSeenAt)}</Fact>
              <Fact label={t.factUpdated}>{formatDate(j.lastUpdatedAt)}</Fact>
              <div className="col-span-2"><Fact label={t.factVerified}>{t.verification[j.verification]}</Fact></div>
            </dl>
            {j.otherSources.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs text-muted">{t.otherSources}</p>
                <ul className="mt-1 space-y-1">{j.otherSources.map((o) => <li key={o.url}><a href={o.url} target="_blank" rel="noopener noreferrer" className="link text-sm">{o.name}</a></li>)}</ul>
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
