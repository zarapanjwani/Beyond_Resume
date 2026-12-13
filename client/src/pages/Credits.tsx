import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, RefreshCw } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, CountUp, EmptyState, ErrorState, InlineNotice, PageHeader, ProgressBar, SectionTitle, Skeleton, Stagger, StaggerItem, Tabs } from '@/components/ui';
import { useCredits, useTransactions } from '@/services/queries';
import type { CreditTx } from '@/services/types';
import { formatDate, formatDateTime } from '@/utils/format';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';

type Filter = 'all' | 'charges' | 'refunds' | 'refills';
const TONE = { CHARGE: 'neutral', REFUND: 'success', REFILL: 'primary', GRANT: 'primary' } as const;

function related(tx: CreditTx): string | null {
  if (!tx.related_id) return null;
  if (tx.related_type === 'jd_match') return `/jd-match/${tx.related_id}`;
  if (tx.related_type === 'interview_round') return '/interview';
  if (tx.related_type === 'resume_builder_draft') return '/resume';
  return null;
}
const reason = (tx: CreditTx) => (tx.reason_code && S.credits.reasons[tx.reason_code]) || (tx.type === 'CHARGE' ? '-' : tx.description ?? '-');
const action = (tx: CreditTx) => (tx.action && S.credits.actionLabels[tx.action]) || tx.description || '-';

export default function Credits() {
  useDocumentTitle(S.credits.title);
  useExplore('credits');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const overview = useCredits();
  const tx = useTransactions(filter, page);
  const pages = tx.data ? Math.max(1, Math.ceil(tx.data.total / tx.data.limit)) : 1;

  return (
    <>
      <PageHeader title={S.credits.title} subtitle={S.credits.subtitle} />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-sidebar p-6 text-sidebar-fg shadow-lift sm:p-7" aria-label={S.credits.today}>
          <div aria-hidden className="pointer-events-none absolute inset-2 rounded-[0.9rem] border border-gilt/35" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(180deg,transparent_0_31px,rgb(247_247_244)_31px_32px)]" />
          {overview.isLoading ? <Skeleton className="relative h-24 bg-sidebar-fg/10" /> : overview.isError ? <p className="relative text-sm">{S.common.somethingWrong}</p> : (
            <div className="relative">
              <div className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-[0.14em] text-gilt"><Coins className="h-4 w-4" aria-hidden />{S.credits.today}</div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="stat-num text-6xl text-gilt"><CountUp value={overview.data!.dailyLeft} /></span>
                <span className="stat-num text-xl text-sidebar-muted">/ {overview.data!.dailyLimit}</span>
              </div>
              <ProgressBar className="mt-4 h-1.5 !bg-sidebar-fg/15" tone="gilt" value={overview.data!.dailyLeft} max={overview.data!.dailyLimit} label={S.credits.today} />
              <div className="mt-2 text-xs text-sidebar-muted">{S.credits.dailyNote}</div>
              <dl className="mt-5 flex items-center justify-between gap-3 border-t border-gilt/25 pt-3 text-sm">
                <div><dt className="text-xs text-sidebar-muted">{S.credits.balance}</dt><dd className="stat-num mt-1 text-lg text-sidebar-fg">{overview.data!.balance} / {overview.data!.refillTarget}</dd></div>
                <div className="text-right"><dt className="text-xs text-sidebar-muted"><RefreshCw className="mr-1 inline h-3 w-3" aria-hidden />{S.credits.dailyReset}</dt><dd className="mt-1 text-xs">{S.credits.nextRefill(formatDate(overview.data!.nextRefillAt))}</dd></div>
              </dl>
            </div>
          )}
        </section>
        <section className="card p-5 sm:p-6 lg:col-span-2" aria-labelledby="costs">
          <SectionTitle id="costs" title={S.credits.costsTitle} />
          {overview.isLoading ? <Skeleton className="h-32" /> : overview.isError ? <ErrorState onRetry={() => overview.refetch()} /> : (
            <>
              <table className="w-full text-sm"><thead><tr className="text-left"><th className="eyebrow pb-2">{S.credits.action}</th><th className="eyebrow pb-2 text-right">{S.credits.costCol}</th></tr></thead>
                <tbody className="divide-y divide-border">{overview.data!.costs.map((c) => <tr key={c.action}><td className="py-2.5">{S.credits.actionLabels[c.action] ?? c.label}</td><td className="py-2.5 text-right font-semibold tabular-nums">{S.common.cost(c.cost)}</td></tr>)}</tbody></table>
              <p className="mt-3 text-xs text-muted">{S.credits.costsFree}</p>
            </>
          )}
        </section>
      </div>

      {overview.data && overview.data.dailyLeft === 0 && <InlineNotice tone="warning" className="mt-6">{S.credits.dailyDone}</InlineNotice>}

      <section className="mt-8" aria-labelledby="hist">
        <SectionTitle id="hist" title={S.credits.history} />
        <Tabs label={S.credits.history} value={filter} onChange={(f) => { setFilter(f); setPage(1); }} tabs={(Object.keys(S.credits.filters) as Filter[]).map((id) => ({ id, label: S.credits.filters[id] }))} />
        {tx.isLoading ? <Skeleton className="h-64" /> : tx.isError ? <ErrorState onRetry={() => tx.refetch()} /> : tx.data!.items.length === 0 ? (
          <div className="card"><EmptyState message={filter === 'all' ? S.credits.empty : S.credits.emptyFiltered} /></div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="card hidden overflow-hidden md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-surface-2 text-left"><tr>{Object.values(S.credits.cols).map((c, i) => <th key={c} className={`eyebrow px-4 py-3 ${i >= 3 && i <= 4 ? 'text-right' : ''}`}>{c}</th>)}<th className="px-4 py-3" /></tr></thead>
                <tbody className="divide-y divide-border">
                  {tx.data!.items.map((t) => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(t.created_at)}</td>
                      <td className="px-4 py-3"><Badge tone={TONE[t.type]}>{S.credits.types[t.type]}</Badge></td>
                      <td className="px-4 py-3">{action(t)}</td>
                      <td className={`px-4 py-3 text-right font-semibold tabular-nums ${t.amount > 0 ? 'text-success' : ''}`}>{t.amount > 0 ? `+${t.amount}` : t.amount}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{t.balance_after}</td>
                      <td className="px-4 py-3 text-muted">{reason(t)}</td>
                      <td className="px-4 py-3 text-right">{related(t) && <Link to={related(t)!} className="link text-xs">{S.credits.openRelated}</Link>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <Stagger as="ul" className="space-y-3 md:hidden">
              {tx.data!.items.map((t) => (
                <StaggerItem as="li" key={t.id} className="card list-none p-4">
                  <div className="flex items-center justify-between"><Badge tone={TONE[t.type]}>{S.credits.types[t.type]}</Badge><span className={`stat-num text-xl ${t.amount > 0 ? 'text-success' : ''}`}>{t.amount > 0 ? `+${t.amount}` : t.amount}</span></div>
                  <div className="mt-2 text-sm font-medium">{action(t)}</div>
                  <div className="mt-1 text-xs text-muted">{formatDateTime(t.created_at)} · {S.credits.cols.balance}: {t.balance_after}</div>
                  {reason(t) !== '-' && <div className="mt-1 text-xs text-muted">{reason(t)}</div>}
                  {related(t) && <Link to={related(t)!} className="link mt-2 inline-block text-xs">{S.credits.openRelated}</Link>}
                </StaggerItem>
              ))}
            </Stagger>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-muted">{S.common.page(page, pages)}</span>
              <div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{S.common.previous}</Button><Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{S.common.next}</Button></div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
