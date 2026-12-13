import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Award, Briefcase, Check, GraduationCap, Rocket, Target } from 'lucide-react';
import type { ExperienceLevel } from '@/services/types';
import { S } from '@/content/strings';
import { Button, Input, Select, useToast } from '@/components/ui';
import { api } from '@/services/api';
import { errorText } from '@/hooks/useApiError';
import { useMutation, useQueryClient, keys } from '@/services/queries';
import { useAuth } from '@/context/AuthContext';

type Level = ExperienceLevel;
type Answers = { experienceLevel: Level | ''; targetRole: string; degree: string; fieldOfStudy: string; institution: string; graduationYear: string };

const LEVEL_ICONS: Record<Level, typeof Rocket> = { fresher: GraduationCap, '0-1': Rocket, '1-3': Briefcase, '3-5': Award };

/**
 * The welcome questions, asked once right after the first login.
 * Three short steps, one question each, all answers optional except the first,
 * and everything lands in the real profile so nothing is asked twice.
 */
export function Welcome({ onDone }: { onDone: () => void }) {
  const t = S.welcome;
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({ experienceLevel: '', targetRole: '', degree: '', fieldOfStudy: '', institution: '', graduationYear: '' });
  const [err, setErr] = useState('');
  const [first, setFirst] = useState('resume');
  const set = <K extends keyof Answers>(k: K) => (v: Answers[K]) => { setA((x) => ({ ...x, [k]: v })); setErr(''); };

  const finish = useMutation({
    mutationFn: (skip: boolean) =>
      skip
        ? api.post('/onboarding/skip', {})
        : api.post('/onboarding', {
            experienceLevel: a.experienceLevel,
            ...(a.targetRole.trim() && { targetRole: a.targetRole.trim() }),
            ...(a.degree && { degree: a.degree }),
            ...(a.fieldOfStudy.trim() && { fieldOfStudy: a.fieldOfStudy.trim() }),
            ...(a.institution.trim() && { institution: a.institution.trim() }),
            ...(a.graduationYear.trim() && { graduationYear: Number(a.graduationYear) }),
          }),
    onSuccess: async (_d, skipped) => {
      await refreshUser().catch(() => undefined);
      for (const k of [keys.profile, keys.dashboard, keys.onboarding]) qc.invalidateQueries({ queryKey: k });
      // Take the user where they said they wanted to start.
      const target = skipped ? null : t.firstActions.find((a) => a.key === first)?.to;
      if (target && target !== '/dashboard') navigate(target);
      onDone();
    },
    onError: (e) => { setErr(errorText(e)); toast.error(errorText(e)); },
  });

  const year = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 16 }, (_, i) => String(year + 5 - i)), [year]);

  type Step = { title: string; body: string; valid: () => true | string; content: React.ReactNode };
  const steps: Step[] = [
    {
      title: t.introTitle,
      body: t.introBody,
      valid: () => true,
      content: (
        <ul className="grid gap-3 sm:grid-cols-2">
          {t.intro.map((x, i) => (
            <li key={x.title} className="rounded-2xl border border-border bg-surface-2/60 p-4 transition hover:border-gilt/50">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-gilt font-display text-sm text-gilt-ink">{i + 1}</span>
              <p className="mt-2.5 font-semibold">{x.title}</p>
              <p className="mt-0.5 text-xs text-muted">{x.body}</p>
            </li>
          ))}
        </ul>
      ),
    },
    {
      title: t.q1Title,
      body: t.q1Body,
      valid: () => Boolean(a.experienceLevel) || t.q1Error,
      content: (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['fresher', '0-1', '1-3', '3-5'] as Level[]).map((lv) => {
            const Icon = LEVEL_ICONS[lv];
            const on = a.experienceLevel === lv;
            return (
              <button key={lv} type="button" role="radio" aria-checked={on} onClick={() => set('experienceLevel')(lv)}
                className={`option p-4 text-left ${on ? 'option-selected' : ''}`}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${on ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted'}`}><Icon className="h-5 w-5" aria-hidden /></span>
                <span className="mt-3 block font-semibold">{t.levels[lv].label}</span>
                <span className="mt-0.5 block text-xs text-muted">{t.levels[lv].hint}</span>
              </button>
            );
          })}
        </div>
      ),
    },
    {
      title: t.q2Title,
      body: t.q2Body,
      valid: () => (a.targetRole.length <= 60 ? true : t.q2Error),
      content: (
        <div>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t.q2Title}>
            {t.roleIdeas.map((r) => (
              <button key={r} type="button" aria-pressed={a.targetRole === r} onClick={() => set('targetRole')(a.targetRole === r ? '' : r)}
                className={`option inline-flex items-center gap-1.5 px-3 ${a.targetRole === r ? 'option-selected' : ''}`}>
                {a.targetRole === r && <Check className="h-3.5 w-3.5" aria-hidden />}{r}
              </button>
            ))}
          </div>
          <Input label={t.q2Label} placeholder={t.q2Placeholder} maxLength={60} value={a.targetRole} onChange={(e) => set('targetRole')(e.target.value)} />
          <p className="mt-2 text-xs text-muted">{t.q2Hint}</p>
        </div>
      ),
    },
    {
      title: t.q3Title,
      body: t.q3Body,
      valid: () => true,
      content: (
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label={t.degree} placeholder={t.choose} value={a.degree} onChange={(e) => set('degree')(e.target.value)} options={t.degrees.map((d) => ({ value: d, label: d }))} />
          <Select label={t.gradYear} placeholder={t.choose} value={a.graduationYear} onChange={(e) => set('graduationYear')(e.target.value)} options={years.map((y) => ({ value: y, label: y }))} />
          <Input label={t.field} placeholder={t.fieldPlaceholder} maxLength={80} value={a.fieldOfStudy} onChange={(e) => set('fieldOfStudy')(e.target.value)} />
          <Input label={t.institution} placeholder={t.institutionPlaceholder} maxLength={120} value={a.institution} onChange={(e) => set('institution')(e.target.value)} />
        </div>
      ),
    },
  ];

  steps.push({
    title: t.lastTitle,
    body: t.lastBody,
    valid: () => true,
    content: (
      <div className="grid gap-3 sm:grid-cols-3">
        {t.firstActions.map((a) => {
          const on = first === a.key;
          return (
            <button key={a.key} type="button" aria-pressed={on} onClick={() => setFirst(a.key)}
              className={`option p-4 text-left ${on ? 'option-selected' : ''}`}>
              <span className="block font-semibold">{a.title}</span>
              <span className="mt-0.5 block text-xs text-muted">{a.body}</span>
            </button>
          );
        })}
      </div>
    ),
  });

  const cur = steps[step]!;
  const last = step === steps.length - 1;
  const next = () => {
    const v = cur.valid();
    if (v !== true) return setErr(v as string);
    if (last) finish.mutate(false);
    else setStep(step + 1);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-scrim/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="wq-title">
      <div className="max-h-[92vh] w-full max-w-2xl animate-fade-in overflow-y-auto rounded-t-3xl border border-border bg-surface shadow-pop sm:rounded-3xl">
        <div className="relative overflow-hidden border-b border-border bg-sidebar px-6 py-6 text-sidebar-fg">
          <div className="pointer-events-none absolute inset-0 opacity-[0.035] [mask-image:linear-gradient(90deg,transparent,black_55%)] [background-image:repeating-linear-gradient(180deg,transparent_0_23px,rgb(247_247_244)_23px_24px)]" aria-hidden />
          <div className="relative flex items-center justify-between gap-3">
            <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-gilt">{t.step(step + 1, steps.length)}</p>
            <div className="flex gap-1.5" aria-hidden>
              {steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${i === step ? 'w-6 bg-gilt' : i < step ? 'w-3 bg-gilt/50' : 'w-3 bg-[rgb(255_255_255/0.18)]'}`} />)}
            </div>
          </div>
          <h2 key={step} id="wq-title" className="relative mt-3 animate-fade-in text-[1.75rem] text-sidebar-fg">{step === 0 ? t.hello(user?.name?.split(' ')[0] ?? '') : cur.title}</h2>
          <p className="relative mt-1 text-sm text-sidebar-muted">{cur.body}</p>
        </div>

        <div key={step} className="animate-fade-in px-6 py-6">
          {cur.content}
          {err && <p className="mt-3 text-sm font-medium text-danger" role="alert">{err}</p>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-4">
          <Button variant="ghost" size="sm" disabled={finish.isPending} onClick={() => finish.mutate(true)}>{t.skip}</Button>
          <div className="flex gap-2">
            {step > 0 && <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />} disabled={finish.isPending} onClick={() => { setStep(step - 1); setErr(''); }}>{S.tour.back}</Button>}
            <Button icon={last ? <Target className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />} loading={finish.isPending} onClick={next}>{last ? t.finish : S.tour.next}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
