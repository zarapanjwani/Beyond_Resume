import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Compass } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { S } from '@/content/strings';
import { BackLink, Button, ErrorState, IconTile, InlineNotice, PageHeader, Skeleton, buttonClass, useToast } from '@/components/ui';
import { ResumeEditor, validateResumeContent, type ResumeContent } from '@/components/ResumeEditor';
import { ApiError, api } from '@/services/api';
import { keys, useMutation, useProfile, useQueryClient } from '@/services/queries';
import type { Resume } from '@/services/types';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type ConfirmResult = { resume: Resume; rolesGenerated: boolean; rolesError: string | null };

export default function ResumeReview() {
  useDocumentTitle(S.resume.reviewTitle);
  const t = S.resume;
  const { id = '' } = useParams();
  const loc = useLocation();
  const toast = useToast();
  const qc = useQueryClient();
  const hint = loc.state as { foundNothing?: boolean; analyzed?: boolean; rolesGenerated?: boolean; rolesError?: string | null } | null;
  const { data: profile } = useProfile();
  const q = useQuery({ queryKey: keys.resume(id), queryFn: () => api.get<Resume>(`/resumes/${id}`) });
  const [content, setContent] = useState<ResumeContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<ConfirmResult | null>(null);

  useEffect(() => { if (q.data) { setContent({ skills: q.data.skills, projects: q.data.projects }); setDirty(false); } }, [q.data]);

  const invalidate = () => { for (const k of [keys.resumes, keys.latestResume, keys.dashboard, keys.recs, keys.interviewSetup]) qc.invalidateQueries({ queryKey: k }); qc.invalidateQueries({ queryKey: keys.resume(id) }); };
  const onErr = (e: unknown) => { if (e instanceof ApiError && Object.keys(e.fields).length) setErrors(e.fields); toast.error(errorText(e)); };

  const confirm = useMutation({
    mutationFn: () => api.post<ConfirmResult>(`/resumes/${id}/confirm`, content),
    onSuccess: (d) => { invalidate(); setDone(d); if (d.rolesGenerated) toast.success(t.rolesReady); else toast.success(t.confirmed); },
    onError: onErr,
  });
  const save = useMutation({
    mutationFn: () => api.patch<Resume>(`/resumes/${id}`, content),
    onSuccess: () => { invalidate(); setDirty(false); toast.success(t.updated); },
    onError: onErr,
  });

  const resume = q.data;
  const confirmed = resume?.confirmed ?? false;
  const run = (kind: 'confirm' | 'save') => {
    if (!content) return;
    const errs = validateResumeContent(content, kind === 'confirm');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    (kind === 'confirm' ? confirm : save).mutate();
  };

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !resume || !content) return <ErrorState message={q.error instanceof Error ? q.error.message : undefined} onRetry={() => q.refetch()} />;

  if (done) {
    return (
      <div className="card card-framed mx-auto max-w-xl p-6 text-center sm:p-8">
        <IconTile size="xl" tone="success" className="mx-auto mb-4"><CheckCircle2 className="h-7 w-7" aria-hidden /></IconTile>
        <h1 className="text-2xl">{t.confirmed}</h1>
        {done.rolesGenerated && <p className="mt-2 text-sm text-muted">{t.rolesReady}</p>}
        {done.rolesError && <InlineNotice tone="warning" className="mt-4 text-left">{t.rolesFailed}</InlineNotice>}
        {profile && !profile.isComplete && <InlineNotice tone="primary" className="mt-4 text-left">{t.profilePrompt} <Link to="/profile" className="link">{t.profileButton}</Link></InlineNotice>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {done.rolesGenerated && <Link to="/career?from=resume" className={buttonClass()}><Compass className="h-4 w-4" aria-hidden />{t.viewRoles}</Link>}
          <Link to="/resume" className={buttonClass('secondary')}>{t.discard}</Link>
        </div>
      </div>
    );
  }

  const nothing = content.skills.length === 0 && content.projects.length === 0;
  return (
    <>
      <BackLink to="/resume">{t.discard}</BackLink>
      <PageHeader title={confirmed ? resume.label : t.reviewTitle} subtitle={confirmed ? undefined : t.reviewSub} />
      {hint?.analyzed && (
        <InlineNotice tone="success" className="mb-5">
          {t.analyzed(resume.skillsCount, resume.projectsCount)}{' '}
          {hint.rolesGenerated ? <Link to="/career?from=resume" className="link">{t.viewRoles}</Link> : hint.rolesError ? t.rolesFailed : null}
        </InlineNotice>
      )}
      {(hint?.foundNothing || (nothing && !confirmed)) && <InlineNotice tone="warning" className="mb-5">{t.foundNothing}</InlineNotice>}
      {!hint?.foundNothing && resume.extractionConfidence === 'low' && !confirmed && <InlineNotice tone="warning" className="mb-5">{t.lowConfidence}</InlineNotice>}
      <ResumeEditor value={content} onChange={(v) => { setContent(v); setDirty(true); }} errors={errors} />
      <div className="sticky bottom-20 z-10 mt-6 flex justify-end gap-3 rounded-2xl border border-border border-t-gilt/50 bg-surface p-3 pr-20 shadow-lift lg:bottom-4">
        {confirmed
          ? <Button onClick={() => run('save')} loading={save.isPending} disabled={!dirty} disabledReason="Make a change first">{save.isPending ? S.common.saving : t.saveChanges}</Button>
          : <Button size="lg" onClick={() => run('confirm')} loading={confirm.isPending}>{t.confirmButton}</Button>}
      </div>
    </>
  );
}
