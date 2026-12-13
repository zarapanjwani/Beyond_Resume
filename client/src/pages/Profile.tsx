import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { S } from '@/content/strings';
import { Button, ErrorState, Input, PageHeader, Select, Skeleton, useToast } from '@/components/ui';
import { ApiError, api } from '@/services/api';
import { keys, useMutation, useProfile, useQueryClient } from '@/services/queries';
import type { Profile as ProfileT } from '@/services/types';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const DEGREES = ['B.Tech', 'B.E.', 'BCA', 'B.Sc', 'B.Com', 'BBA', 'MCA', 'M.Tech', 'M.Sc', 'MBA', 'Diploma', 'Other'];

/** Same rule as the server (PRD 10), using the browser date. The server date is authoritative. */
export function gradYearError(raw: string): string | null {
  const y = Number(raw);
  const cy = new Date().getFullYear();
  if (!/^\d{4}$/.test(raw.trim())) return 'Enter a valid year.';
  // Experienced users graduated years ago, so past years are valid.
  if (y < cy - 50) return S.profile.gradYearError;
  if (y > cy + 10) return `Graduation year cannot be more than ${cy + 10}.`;
  return null;
}

export default function Profile() {
  useDocumentTitle(S.profile.title);
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useProfile();
  const [v, setV] = useState({ degree: '', fieldOfStudy: '', institution: '', graduationYear: '', experienceLevel: '' });
  const [fields, setFields] = useState<Record<string, string>>({});

  useEffect(() => {
    if (data) setV({ degree: data.degree ?? '', fieldOfStudy: data.fieldOfStudy ?? '', institution: data.institution ?? '', graduationYear: data.graduationYear ? String(data.graduationYear) : '', experienceLevel: data.experienceLevel ?? '' });
  }, [data]);

  const save = useMutation({
    mutationFn: () => api.put<ProfileT>('/profile', { ...v, graduationYear: Number(v.graduationYear) }),
    onSuccess: (p) => { qc.setQueryData(keys.profile, p); qc.invalidateQueries({ queryKey: keys.interviewSetup }); toast.success(S.profile.saved); },
    onError: (e) => { if (e instanceof ApiError) setFields(e.fields); toast.error(errorText(e)); },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const f: Record<string, string> = {};
    if (!v.degree) f.degree = 'Choose your degree.';
    if (v.fieldOfStudy.trim().length < 2) f.fieldOfStudy = 'Field / Branch must be at least 2 characters.';
    if (v.institution.trim().length < 2) f.institution = 'Institution must be at least 2 characters.';
    const g = gradYearError(v.graduationYear);
    if (g) f.graduationYear = g;
    if (!v.experienceLevel) f.experienceLevel = 'Choose your experience level.';
    setFields(f);
    if (Object.keys(f).length === 0) save.mutate();
  }
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  return (
    <>
      <PageHeader title={S.profile.title} subtitle={S.profile.subtitle} />
      {isLoading ? <Skeleton className="h-96" /> : isError ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={submit} noValidate className="card space-y-5 p-5 sm:p-7 lg:col-span-2">
            {!data?.isComplete && <div className="rounded-xl border-l-[3px] border-gilt bg-gilt-soft p-4 text-sm"><div className="font-serif text-[1.05rem] text-fg">{S.profile.firstTimePrompt}</div><p className="mt-0.5 text-muted">{S.profile.firstTimeBody}</p></div>}
            <Select label={S.profile.degree} placeholder={S.profile.degreePlaceholder} options={DEGREES.map((d) => ({ value: d, label: d }))} value={v.degree} onChange={set('degree')} error={fields.degree} />
            <Input label={S.profile.field} value={v.fieldOfStudy} onChange={set('fieldOfStudy')} error={fields.fieldOfStudy} maxLength={80} />
            <Input label={S.profile.institution} value={v.institution} onChange={set('institution')} error={fields.institution} maxLength={120} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={S.profile.gradYear} hint={S.profile.gradYearHint} inputMode="numeric" value={v.graduationYear} onChange={set('graduationYear')} error={fields.graduationYear} maxLength={4} />
              <Select label={S.profile.level} placeholder={S.profile.levelPlaceholder} options={Object.entries(S.profile.levels).map(([value, label]) => ({ value, label }))} value={v.experienceLevel} onChange={set('experienceLevel')} error={fields.experienceLevel} />
            </div>
            <Button type="submit" loading={save.isPending}>{save.isPending ? S.common.saving : S.profile.save}</Button>
          </form>
          <aside className="card card-framed h-fit p-6">
            <h2 className="ledger-rule">{S.profile.targetRole}</h2>
            {data?.targetRole ? <p className="mt-3 font-serif text-2xl leading-snug text-primary">{data.targetRole}</p> : <p className="mt-3 text-sm text-muted">{S.profile.targetNone}</p>}
            <Link to="/career" className="link mt-4 inline-block text-sm">{S.profile.targetChange}</Link>
          </aside>
        </div>
      )}
    </>
  );
}
