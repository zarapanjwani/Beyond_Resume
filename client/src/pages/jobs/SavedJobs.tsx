import { Link } from 'react-router-dom';
import { Bookmark, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, PageHeader, Skeleton, Stagger, StaggerItem, buttonClass } from '@/components/ui';
import { api } from '@/services/api';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { JobCard } from '@/services/types';
import { JobRow, jobKeys, t } from './shared';

export default function SavedJobs() {
  useDocumentTitle(t.savedTitle);
  const q = useQuery({ queryKey: jobKeys.saved, queryFn: () => api.get<{ items: JobCard[] }>('/jobs/saved') });
  const items = q.data?.items ?? [];
  return (
    <>
      <PageHeader title={t.savedTitle} subtitle={t.savedSubtitle}
        actions={<Link to="/jobs" className={buttonClass('secondary')}><Search className="h-4 w-4" aria-hidden />{t.findJobs}</Link>} />
      {q.isLoading ? <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}</div>
        : q.isError ? <div className="card"><ErrorState message={errorText(q.error)} onRetry={() => q.refetch()} /></div>
        : items.length === 0 ? (
          <div className="card"><EmptyState icon={<Bookmark className="h-6 w-6" aria-hidden />} title={t.savedEmptyTitle} message={t.savedEmptyBody}
            action={<Link to="/jobs" className={buttonClass('primary')}>{t.findJobs}</Link>} /></div>
        ) : (
          <Stagger as="ul" className="max-w-4xl space-y-3">
            {items.map((j) => <StaggerItem as="li" key={j.id} className="list-none"><JobRow job={j} from="saved" showScore={false} /></StaggerItem>)}
          </Stagger>
        )}
    </>
  );
}
