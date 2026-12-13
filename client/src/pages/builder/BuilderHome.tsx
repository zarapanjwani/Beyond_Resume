import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, PenLine, Sparkles } from 'lucide-react';
import { S } from '@/content/strings';
import { BackLink, Badge, Button, IconTile, PageHeader, SectionTitle, Stagger, StaggerItem, buttonClass, useToast } from '@/components/ui';
import { api } from '@/services/api';
import { keys, useCosts, useMutation, useQuery } from '@/services/queries';
import type { Draft } from '@/services/types';
import { formatDateTime } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function BuilderHome() {
  useDocumentTitle(S.builder.title);
  const t = S.builder;
  const nav = useNavigate();
  const costs = useCosts();
  const toast = useToast();
  const drafts = useQuery({ queryKey: keys.drafts, queryFn: async () => (await api.get<{ items: Draft[] }>('/resume-builder/drafts')).items });
  const create = useMutation({
    mutationFn: (mode: 'ai' | 'manual') => api.post<Draft>('/resume-builder/drafts', { mode }),
    onSuccess: (d) => nav(`/resume/builder/${d.id}`),
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <>
      <BackLink to="/resume">{S.resume.title}</BackLink>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <SectionTitle title={t.chooseTitle} />
      <Stagger className="grid gap-5 md:grid-cols-2">
        <StaggerItem className="card card-framed card-interactive flex flex-col p-6 sm:p-7">
          <IconTile tone="solid" size="lg" className="mb-5"><Sparkles className="h-6 w-6" aria-hidden /></IconTile>
          <h3 className="font-serif text-xl font-normal">{t.aiTitle}</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{t.aiBody}</p>
          <p className="mt-4"><Badge tone="gilt">{t.aiCost(costs.RESUME_AI_BUILD!)}</Badge></p>
          <Button className="mt-5" size="lg" onClick={() => create.mutate('ai')} loading={create.isPending && create.variables === 'ai'} disabled={create.isPending}>{t.aiTitle}</Button>
        </StaggerItem>
        <StaggerItem className="card card-interactive flex flex-col p-6 sm:p-7">
          <IconTile tone="neutral" size="lg" className="mb-5"><PenLine className="h-6 w-6" aria-hidden /></IconTile>
          <h3 className="font-serif text-xl font-normal">{t.manualTitle}</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{t.manualBody}</p>
          <p className="mt-4"><Badge tone="success">{t.free}</Badge></p>
          <Button variant="secondary" size="lg" className="mt-5" onClick={() => create.mutate('manual')} loading={create.isPending && create.variables === 'manual'} disabled={create.isPending}>{t.manualTitle}</Button>
        </StaggerItem>
      </Stagger>
      {drafts.data && drafts.data.length > 0 && (
        <section className="mt-10" aria-labelledby="dr"><SectionTitle id="dr" title={t.resumeDrafts} />
          <ul className="space-y-3">{drafts.data.map((d) => (
            <li key={d.id} className="card card-interactive flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate font-serif text-[1.05rem]">{d.data.personal.fullName || 'Untitled resume'}</span><Badge tone={d.mode === 'ai' ? 'gilt' : 'neutral'}>{d.mode === 'ai' ? t.aiTitle : t.manualTitle}</Badge></div><div className="mt-0.5 text-xs text-muted">{formatDateTime(d.updatedAt)}</div></div>
              <Link to={`/resume/builder/${d.id}`} className={buttonClass('secondary', 'sm')}>{t.continueDraft}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
            </li>))}</ul>
        </section>
      )}
    </>
  );
}
