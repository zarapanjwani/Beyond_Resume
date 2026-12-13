import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { m } from 'motion/react';
import { BadgeCheck, Building2, ExternalLink, X } from 'lucide-react';
import { api } from '@/services/api';
import type { JobBrowseResult } from '@/services/types';
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { cx } from '@/utils/format';
import { JobRow, t } from './shared';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

/**
 * Trusted companies and their latest openings, straight from each company's own careers page.
 * No search needed: open the page and the jobs are there. Apply opens the company's page.
 */
export function Browse() {
  const [company, setCompany] = useState('');
  const [shown, setShown] = useState(6);
  const pick = (c: string) => { setCompany(c); setShown(6); };
  const q = useInfiniteQuery({
    queryKey: ['jobs', 'browse', company],
    queryFn: ({ pageParam }) => api.get<JobBrowseResult>(`/jobs/browse?company=${encodeURIComponent(company)}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    staleTime: 10 * 60_000,
  });
  const first = q.data?.pages[0];
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const companies = first?.companies ?? [];
  const picked = companies.find((c) => c.name === company);

  return (
    <div className="mb-10 space-y-8">
      <section aria-labelledby="trusted-h">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow inline-flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />{t.browseEyebrow}</p>
            <h2 id="trusted-h" className="mt-1 text-[1.5rem]">{t.browseTitle}</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">{t.browseBody}</p>
          </div>
        </div>
        {q.isLoading ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : companies.length > 0 && (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label={t.browseTitle}>
            {companies.map((c, i) => {
              const on = c.name === company;
              return (
                <m.li key={c.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
                  <button type="button" aria-pressed={on} onClick={() => pick(on ? '' : c.name)}
                    className={cx('group flex h-full w-full items-center gap-3 rounded-2xl border bg-surface p-3 text-left transition',
                      'hover:-translate-y-0.5 hover:border-gilt/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      on ? 'border-primary ring-1 ring-primary' : 'border-border')}>
                    <span aria-hidden className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl font-display text-base',
                      on ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-fg group-hover:bg-primary group-hover:text-primary-fg')}>{initials(c.name)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{c.name}</span>
                      <span className="block text-xs text-muted">{t.openJobs(c.openJobs)}</span>
                    </span>
                  </button>
                </m.li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="openings-h">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-gilt-ink" aria-hidden />
            <h2 id="openings-h" className="text-[1.2rem]">{company ? t.openingsAt(company) : t.latestOpenings}</h2>
            {first && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-2xs tabular-nums text-muted">{first.total.toLocaleString('en-IN')}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {picked?.careersUrl && (
              <a href={picked.careersUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 text-sm">
                {t.careersPage(picked.name)}<ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            {company && <Button variant="ghost" size="sm" icon={<X className="h-4 w-4" />} onClick={() => pick('')}>{t.allCompanies}</Button>}
          </div>
        </div>

        {q.isLoading ? (
          <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36" />)}</div>
        ) : q.isError && !first ? (
          <ErrorState message={t.browseError} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title={t.browseEmptyTitle} message={t.browseEmpty} />
        ) : (
          <>
            <div className="space-y-3">{items.slice(0, shown).map((j) => <JobRow key={j.id} job={j} from="search" showScore={false} />)}</div>
            {(shown < items.length || q.hasNextPage) && (
              <div className="mt-6 flex justify-center">
                <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => {
                  if (shown + 12 > items.length && q.hasNextPage) void q.fetchNextPage();
                  setShown((n) => n + 12);
                }}>{t.loadMore}</Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
