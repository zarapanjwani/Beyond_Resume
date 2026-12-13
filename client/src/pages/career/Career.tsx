import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Award, Check, Map, Play, Sparkles, Target } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, EmptyState, ErrorState, Input, PageHeader, SectionTitle, Skeleton, Stagger, StaggerItem, TabPanel, Tabs, buttonClass, useToast, Working } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { keys, useCareerHistory, useLatestResume, useMutation, useQueryClient, useRecommendations, useRefreshCredits } from '@/services/queries';
import type { RoleCheck, Roadmap, RoleRec } from '@/services/types';
import { cx, formatDate } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';

const t = S.career;
type Tab = 'roles' | 'history';

export default function Career() {
  useDocumentTitle(t.title);
  useExplore('career');
  const [tab, setTab] = useState<Tab>('roles');
  const [params] = useSearchParams();
  const resume = useLatestResume();
  const history = useCareerHistory();
  const { user } = useAuth();
  if (resume.isLoading) return <Skeleton className="h-64" />;
  if (resume.isError) return <ErrorState onRetry={() => resume.refetch()} />;
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      {!resume.data ? <EmptyState title={t.noResumeTitle} message={t.noResumeBody} action={<Link to="/resume" className={buttonClass('primary')}>{t.noResumeCta}</Link>} /> : (
        <>
          <FlowSteps picked={Boolean(user?.targetRole) || (history.data?.roadmaps.length ?? 0) > 0} levels={(history.data?.roadmaps.length ?? 0) > 0} />
          <Tabs label={t.tabsLabel} value={tab} onChange={setTab} tabs={[{ id: 'roles', label: t.tabs.roles }, { id: 'history', label: t.tabs.history }]} />
          <TabPanel id="roles" value={tab}><Roles resumeLabel={resume.data.label} fromResume={params.get('from') === 'resume'} roadmaps={history.data?.roadmaps ?? []} /></TabPanel>
          <TabPanel id="history" value={tab}><History /></TabPanel>
        </>
      )}
    </>
  );
}

/** Upload, pick, clear: where the user is on the way, from real data only. */
function FlowSteps({ picked, levels }: { picked: boolean; levels: boolean }) {
  const states = [true, picked, levels];
  const nowIdx = states.findIndex((x) => !x);
  return (
    <nav aria-label={t.flowLabel} className="mb-6">
      <ol className="grid grid-cols-3 gap-2">
        {t.flowSteps.map((label, i) => {
          const done = states[i]!;
          const now = i === nowIdx;
          return (
            <li key={label} aria-current={now ? 'step' : undefined} className={cx('relative flex flex-col items-start gap-2 rounded-xl border p-2.5 sm:flex-row sm:items-center sm:p-3', now ? 'border-gilt bg-gilt-soft' : done ? 'border-success/30 bg-success-soft' : 'border-border bg-surface')}>
              <span aria-hidden className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-[0_3px_0_rgb(var(--shadow)/0.2)]', done ? 'bg-success text-success-fg' : now ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>{done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
              <span className="text-xs font-semibold leading-snug sm:text-sm">{label}<span className="sr-only">{done ? `, ${t.flowDone}` : now ? `, ${t.flowNow}` : ''}</span></span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Roles({ resumeLabel, fromResume, roadmaps }: { resumeLabel: string; fromResume: boolean; roadmaps: Array<{ id: string; role: string }> }) {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { user, refreshUser } = useAuth();
  const refresh = useRefreshCredits();
  const recs = useRecommendations();
  const [building, setBuilding] = useState<string | null>(null);

  const gen = useMutation({ mutationFn: () => api.post('/career/recommendations'), onSuccess: () => { qc.invalidateQueries({ queryKey: keys.recs }); }, onError: (e) => toast.error(errorText(e)) });
  const target = useMutation({
    mutationFn: (v: { role: string; custom: boolean }) => api.post<{ targetRole: string }>('/career/target-role', v),
    onSuccess: (d) => { refreshUser(); for (const k of [keys.dashboard, keys.profile, keys.interviewSetup]) qc.invalidateQueries({ queryKey: k }); toast.success(t.targetSet(d.targetRole)); },
    onError: (e) => toast.error(errorText(e)),
  });
  const roadmap = useMutation({
    mutationFn: (role: string) => { setBuilding(role); return api.post<Roadmap>('/career/roadmaps', { role }); },
    onSuccess: (d) => { refresh(); qc.invalidateQueries({ queryKey: ['career'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); nav(`/career/roadmaps/${d.id}`); },
    onError: (e) => { setBuilding(null); toast.error(errorText(e)); },
  });

  if (roadmap.isPending) return <Working title={t.roadmapBusy} note={`${building} · ${t.roadmapBusyNote}`} steps={t.roadmapSteps} secondsEach={8} />;
  if (recs.isLoading) return <Skeleton className="h-64" />;
  if (recs.isError) return <ErrorState onRetry={() => recs.refetch()} />;
  const roles: RoleRec[] = recs.data?.recommendation?.roles ?? [];

  return (
    <div className="space-y-8">
      {fromResume && (
        <div className="card card-framed flex items-start gap-3 p-4 sm:p-5" role="status">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gilt text-[rgb(20_24_20)] shadow-[0_4px_0_rgb(var(--shadow)/0.25)]"><Sparkles className="h-5 w-5" /></span>
          <div><h2 className="text-lg">{t.fromResumeTitle}</h2><p className="mt-0.5 text-sm text-muted">{roles.length ? t.fromResumeBody : t.fromResumeEmpty}</p></div>
        </div>
      )}
      <section>
        <SectionTitle className="flex-wrap" title={t.topRoles} sub={t.basedOn(recs.data?.recommendation?.resumeLabel ?? resumeLabel)}
          right={<Button variant={roles.length ? 'secondary' : 'primary'} icon={<Sparkles className="h-4 w-4" />} loading={gen.isPending} onClick={() => gen.mutate()}>{gen.isPending ? t.generating : roles.length ? t.regenerate : t.generate}</Button>} />
        {!roles.length ? <div className="card"><EmptyState message={t.subtitle} /></div> : (
          <Stagger as="ul" className="grid gap-4 md:grid-cols-2">
            {roles.map((r) => {
              const isTarget = user?.targetRole?.toLowerCase() === r.role.toLowerCase();
              const existing = roadmaps.find((x) => x.role.toLowerCase() === r.role.toLowerCase());
              return (
                <StaggerItem as="li" key={r.role} className={isTarget ? 'card card-framed flex flex-col p-5 sm:p-6' : 'card flex flex-col p-5 sm:p-6'}>
                  <div className="mb-3 flex flex-wrap items-center gap-2"><h3 className="font-serif text-lg font-normal leading-snug">{r.role}</h3><Badge tone="primary">{r.category === 'technical' ? t.technical : t.nonTechnical}</Badge>{isTarget && <Badge tone="gilt"><Check className="h-3 w-3" aria-hidden />{t.targetBadge}</Badge>}</div>
                  <p className="eyebrow mb-1">{t.matchReason}</p><p className="mb-4 text-sm leading-relaxed">{r.match_reason}</p>
                  {r.matched_skills.length > 0 && <div className="mb-3"><p className="eyebrow mb-1.5">{t.haveSkills}</p><div className="flex flex-wrap gap-1.5">{r.matched_skills.map((s) => <Badge key={s} tone="success">{s}</Badge>)}</div></div>}
                  {r.missing_core_skills.length > 0 && <div className="mb-3"><p className="eyebrow mb-1.5">{t.needSkills}</p><div className="flex flex-wrap gap-1.5">{r.missing_core_skills.map((s) => <Badge key={s} tone="warning">{s}</Badge>)}</div></div>}
                  <div className="mt-auto border-t border-border pt-4">
                    {!existing && <p className="mb-2.5 text-xs text-muted">{t.pickHint}</p>}
                    <div className="flex flex-wrap gap-2">
                      {existing && <Link to={`/career/roadmaps/${existing.id}`} className={buttonClass('primary', 'sm')}><Play className="h-4 w-4" aria-hidden />{t.continueRoadmap}</Link>}
                      <Button size="sm" variant={existing ? 'secondary' : 'primary'} icon={<Map className="h-4 w-4" />} onClick={() => roadmap.mutate(r.role)}>{t.makeRoadmap}</Button>
                      <Button size="sm" variant="secondary" icon={<Target className="h-4 w-4" />} disabled={isTarget} loading={target.isPending && target.variables?.role === r.role} onClick={() => target.mutate({ role: r.role, custom: false })}>{t.setTarget}</Button>
                      <Link to={`/certifications?role=${encodeURIComponent(r.role)}`} className={buttonClass('secondary', 'sm')}><Award className="h-4 w-4" aria-hidden />{t.certifications}</Link>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
        )}
      </section>
      <CustomRole onTarget={(role) => target.mutate({ role, custom: true })} onRoadmap={(role) => roadmap.mutate(role)} busy={target.isPending} />
    </div>
  );
}

function CustomRole({ onTarget, onRoadmap, busy }: { onTarget: (r: string) => void; onRoadmap: (r: string) => void; busy: boolean }) {
  const toast = useToast();
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [action, setAction] = useState<'roadmap' | 'target'>('roadmap');
  // Any role is accepted. Gibberish gets a plain "valid role" message, nothing else is explained.
  const check = useMutation({
    mutationFn: () => api.post<RoleCheck>('/career/validate-role', { role: role.replace(/\s+/g, ' ').trim() }),
    onSuccess: (d) => {
      if (!d.valid || !d.normalizedRole) return setError(d.verified ? d.message ?? t.roleInvalid : t.roleUnverified);
      setError('');
      (action === 'roadmap' ? onRoadmap : onTarget)(d.normalizedRole);
    },
    onError: (e) => { setError(errorText(e)); toast.error(errorText(e)); },
  });
  const go = (a: 'roadmap' | 'target') => {
    const v = role.replace(/\s+/g, ' ').trim();
    if (!v) return setError(t.roleEmpty);
    if (v.length > 60) return setError(t.roleTooLong);
    setError(''); setAction(a); check.mutate();
  };
  return (
    <section className="card p-5 sm:p-6" data-tour="career-role">
      <h2>{t.customTitle}</h2><p className="mb-5 mt-1 text-sm text-muted">{t.customBody}</p>
      <form onSubmit={(e) => { e.preventDefault(); go('roadmap'); }} className="space-y-3">
        <Input label={t.customLabel} placeholder={t.customPlaceholder} value={role} maxLength={60} error={error} onChange={(e) => { setRole(e.target.value); setError(''); }} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" icon={<Map className="h-4 w-4" />} loading={check.isPending && action === 'roadmap'} disabled={check.isPending}>{check.isPending && action === 'roadmap' ? t.validating : t.makeRoadmap}</Button>
          <Button type="button" variant="secondary" icon={<Target className="h-4 w-4" />} loading={(check.isPending && action === 'target') || busy} disabled={check.isPending} onClick={() => go('target')}>{t.setTarget}</Button>
        </div>
      </form>
    </section>
  );
}

function History() {
  const q = useCareerHistory();
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const h = q.data;
  const Block = ({ title, children, empty }: { title: string; children: React.ReactNode; empty: boolean }) => (<section className="card h-full p-5"><h3 className="ledger-rule mb-3 font-serif text-lg font-normal">{title}</h3>{empty ? <p className="text-sm text-muted">{t.historyEmpty}</p> : <ul className="divide-y divide-border">{children}</ul>}</section>);
  return (
    <Stagger className="grid gap-4 lg:grid-cols-3">
      <StaggerItem><Block title={t.historyRoles} empty={!h.roleSelections.length}>{h.roleSelections.map((r) => <li key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-sm"><span className="min-w-0">{r.role} {r.custom && <Badge>{t.custom}</Badge>}</span><span className="shrink-0 text-xs text-muted">{formatDate(r.createdAt)}</span></li>)}</Block></StaggerItem>
      <StaggerItem><Block title={t.historyRoadmaps} empty={!h.roadmaps.length}>{h.roadmaps.map((r) => <li key={r.id} className="py-2.5 text-sm"><Link to={`/career/roadmaps/${r.id}`} className="link">{r.role}</Link><div className="mt-0.5 text-xs text-muted">{formatDate(r.createdAt)}</div></li>)}</Block></StaggerItem>
      <StaggerItem><Block title={t.historyJd} empty={!h.jdAnalyses.length}>{h.jdAnalyses.map((r) => <li key={r.id} className="py-2.5 text-sm"><Link to={`/jd-match/${r.id}`} className="link">{r.jobTitle ?? S.jd.untitled}</Link><div className="mt-0.5 text-xs text-muted">{r.score === null ? '' : `${r.score}% · `}{formatDate(r.createdAt)}</div></li>)}</Block></StaggerItem>
    </Stagger>
  );
}
