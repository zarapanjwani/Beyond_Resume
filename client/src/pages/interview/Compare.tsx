import { useSearchParams } from 'react-router-dom';
import { S } from '@/content/strings';
import { BackLink, Badge, ErrorState, InlineNotice, PageHeader, Reveal, SectionTitle, Skeleton } from '@/components/ui';
import { api } from '@/services/api';
import { keys, useQuery } from '@/services/queries';
import type { Compare as CompareT } from '@/services/types';
import { formatDateTime } from '@/utils/format';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { scoreTone } from './util';

const t = S.interview.compare;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function Compare() {
  useDocumentTitle(t.title);
  const [p] = useSearchParams();
  const a = p.get('a') ?? '', b = p.get('b') ?? '';
  const valid = uuid.test(a) && uuid.test(b) && a !== b;
  const q = useQuery({ queryKey: keys.compare(a, b), queryFn: () => api.get<CompareT>(`/interview/compare?a=${a}&b=${b}`), enabled: valid });
  const back = <BackLink to="/interview">{t.back}</BackLink>;
  if (!valid) return <>{back}<InlineNotice tone="warning">{t.invalid}</InlineNotice></>;
  if (q.isLoading) return <>{back}<Skeleton className="h-64" /></>;
  if (q.isError || !q.data) return <>{back}<ErrorState onRetry={() => q.refetch()} message={q.error instanceof Error ? q.error.message : undefined} /></>;
  const d = q.data;
  const head = (x: CompareT['a'], label: string) => (<div className="card min-w-0 p-4"><div className="eyebrow">{label}</div><div className="mt-1 break-words font-serif text-lg leading-snug">{x.role}</div><div className="mt-0.5 text-xs text-muted">{formatDateTime(x.createdAt)} · {S.interview.difficulty[x.difficulty as 'beginner']}</div></div>);

  return (
    <>
      {back}
      <PageHeader title={t.title} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">{head(d.a, t.first)}{head(d.b, t.second)}</div>
      {!d.rounds.length ? <InlineNotice tone="warning">{t.noCommon}</InlineNotice> : (
        <div className="space-y-6">{d.rounds.map((r) => (
          <Reveal key={r.type} as="section" className="card p-5">
            <SectionTitle className="ledger-rule flex-wrap" title={S.interview.rounds[r.type]} right={r.overallDiff !== null && <Badge tone={r.overallDiff > 0 ? 'success' : r.overallDiff < 0 ? 'danger' : 'neutral'}>{t.diff(Math.round(r.overallDiff))}</Badge>} />
            <div className="mb-4 grid gap-3 sm:grid-cols-2">{[r.a, r.b].map((x, i) => <div key={i} className="panel flex flex-col items-center gap-1.5 p-3 text-center"><div className="eyebrow">{i === 0 ? t.first : t.second} · {t.score}</div><Badge tone={scoreTone(x.score)} className="tabular-nums">{x.score === null ? t.notScored : `${Math.round(x.score)}%`}</Badge></div>)}</div>
            {r.categories.length > 0 && (<div className="mb-4"><h3 className="eyebrow mb-2">{t.categories}</h3>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-2xs uppercase tracking-[0.12em] text-muted"><th className="py-1.5 pr-3 font-medium"> </th><th className="px-3 font-medium">{t.first}</th><th className="px-3 font-medium">{t.second}</th><th className="px-3 font-medium">Δ</th></tr></thead>
                <tbody>{r.categories.map((c) => <tr key={c.name} className="border-t border-border"><td className="py-2 pr-3">{c.name}</td><td className="px-3 tabular-nums">{Math.round(c.a)}%</td><td className="px-3 tabular-nums">{Math.round(c.b)}%</td><td className={`px-3 font-semibold tabular-nums ${c.diff > 0 ? 'text-success' : c.diff < 0 ? 'text-danger' : 'text-muted'}`}>{c.diff > 0 ? '+' : ''}{Math.round(c.diff)}</td></tr>)}</tbody></table></div></div>)}
            {r.changes.length > 0 && <div><h3 className="eyebrow mb-2">{t.changes}</h3><ul className="list-disc space-y-1 pl-5 text-sm">{r.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
          </Reveal>))}</div>
      )}
    </>
  );
}
