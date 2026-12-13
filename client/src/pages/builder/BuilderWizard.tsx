import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Download, Plus, Sparkles, Trash2 } from 'lucide-react';
import { S } from '@/content/strings';
import { BackLink, Button, Checkbox, ErrorState, Field, IconTile, InlineNotice, Input, ProgressBar, SectionTitle, Skeleton, Textarea, useToast } from '@/components/ui';
import { ChipInput } from '@/components/ChipInput';
import { ApiError, api, downloadFile } from '@/services/api';
import { keys, useCosts, useCreditGate, useMutation, useQuery, useQueryClient, useRefreshCredits } from '@/services/queries';
import type { BuilderData, Draft, TemplateName } from '@/services/types';
import { compact, stepOfKey, validateBuilder } from '@/utils/builderValidation';
import { cx } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PreviewFrame } from './PreviewFrame';

const t = S.builder;
const TEMPLATES: TemplateName[] = ['classic', 'modern', 'creative', 'professional'];
const lines = (s: string) => s.split('\n');
const splitLines = (s: string) => s.split('\n').map((x) => x.trim());

function Repeat<T>({ items, onChange, make, render, addLabel, max, title }: { items: T[]; onChange: (v: T[]) => void; make: () => T; render: (item: T, set: (p: Partial<T>) => void, i: number) => React.ReactNode; addLabel: string; max: number; title: (n: number) => string }) {
  return (
    <div className="space-y-4">
      {items.map((item, i) => (
        <div key={i} className="panel p-4">
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="eyebrow">{title(i + 1)}</h3>
            <button type="button" onClick={() => onChange(items.filter((_, x) => x !== i))} aria-label={`${S.common.remove} ${title(i + 1)}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-danger transition hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden /></button></div>
          <div className="space-y-4">{render(item, (p) => onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x))), i)}</div>
        </div>
      ))}
      <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} disabled={items.length >= max} onClick={() => onChange([...items, make()])}>{addLabel}</Button>
    </div>
  );
}

export default function BuilderWizard() {
  useDocumentTitle(S.builder.title);
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const costs = useCosts();
  const refreshCredits = useRefreshCredits();
  const q = useQuery({ queryKey: keys.draft(id), queryFn: () => api.get<Draft>(`/resume-builder/drafts/${id}`), staleTime: Infinity, refetchOnMount: 'always' });
  const [data, setData] = useState<BuilderData | null>(null);
  const [step, setStep] = useState(0);
  const [template, setTemplate] = useState<TemplateName>('classic');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [aiResult, setAiResult] = useState<Draft['aiResult']>(null);
  const loaded = useRef(false);

  const isAi = q.data?.mode === 'ai';
  const labels = useMemo(() => (isAi ? [...t.steps.slice(0, 6), t.stepAi, t.steps[6]!] : [...t.steps]), [isAi]);
  const TEMPLATE_STEP = labels.length - 1;
  const AI_STEP = isAi ? TEMPLATE_STEP - 1 : -1;

  useEffect(() => {
    if (q.data && !loaded.current) {
      loaded.current = true;
      setData(q.data.data); setTemplate(q.data.template); setAiResult(q.data.aiResult);
      setStep(Math.min(q.data.step, q.data.mode === 'ai' ? 7 : 6));
    }
  }, [q.data]);

  /* Autosave (debounced) */
  const save = useMutation({ mutationFn: (b: { data: BuilderData; step: number; template: TemplateName }) => api.put<Draft>(`/resume-builder/drafts/${id}`, b) });
  useEffect(() => {
    if (!data || !loaded.current) return;
    setSaveState('saving');
    const timer = setTimeout(() => save.mutate({ data, step, template }, { onSuccess: () => setSaveState('saved'), onError: () => setSaveState('idle') }), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, step, template]);

  /* A required list step opens with one empty entry, so the person starts typing straight away. */
  useEffect(() => {
    if (!data || !loaded.current) return;
    if (step === 1 && !data.education.length) setData({ ...data, education: [{ degree: '', field: '', institution: '', startYear: '', endYear: '', score: '' }] });
    else if (step === 2 && !data.skills.length) setData({ ...data, skills: [{ category: '', items: [] }] });
    else if (step === 3 && !data.projects.length) setData({ ...data, projects: [{ title: '', techStack: [], description: '', link: '' }] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, !!data]);

  const patch = useCallback((p: Partial<BuilderData>) => setData((d) => (d ? { ...d, ...p } : d)), []);
  const err = (k: string) => errors[k];

  const goNext = () => {
    if (!data) return;
    const all = validateBuilder(data);
    const mine = Object.fromEntries(Object.entries(all).filter(([k]) => stepOfKey(k) === step));
    const needs = step <= 4 || (step === 5 && false);
    if (needs && Object.keys(mine).length) { setErrors(mine); toast.error(t.fixFields); return; }
    setErrors({});
    setStep((s) => Math.min(TEMPLATE_STEP, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const goBack = () => { setErrors({}); setStep((s) => Math.max(0, s - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  /* AI */
  const generate = useMutation({
    mutationFn: async () => { await api.put(`/resume-builder/drafts/${id}`, { data, step, template }); return api.post<Draft>(`/resume-builder/drafts/${id}/ai-generate`); },
    onSuccess: (d) => { setAiResult(d.aiResult); refreshCredits(); },
    onError: (e) => {
      refreshCredits();
      if (e instanceof ApiError && Object.keys(e.fields).length && data) { const all = validateBuilder(data); setErrors(all); const first = Object.keys(all)[0]; if (first) setStep(stepOfKey(first)); }
      toast.error(errorText(e));
    },
  });
  const runAi = () => {
    if (!data) return;
    const all = validateBuilder(data);
    if (Object.keys(all).length) { setErrors(all); setStep(stepOfKey(Object.keys(all)[0]!)); toast.error(t.fixFields); return; }
    generate.mutate();
  };
  const applyAi = () => {
    if (!data || !aiResult) return;
    const c = compact(data);
    setData({
      ...c,
      summary: aiResult.summary || c.summary,
      projects: c.projects.map((p, i) => ({ ...p, description: aiResult.projects[String(i)] ?? p.description })),
      experience: c.experience.map((e, i) => ({ ...e, bullets: aiResult.experience[String(i)] ?? e.bullets })),
      achievements: aiResult.achievements.length ? aiResult.achievements : c.achievements,
    });
    toast.success(t.applied);
  };

  /* Finalize + PDF */
  const finalize = useMutation({
    mutationFn: async () => { if (data) await api.put(`/resume-builder/drafts/${id}`, { data, step, template }); return api.post(`/resume-builder/drafts/${id}/finalize`, { template }); },
    onSuccess: () => { for (const k of [keys.resumes, keys.latestResume, keys.dashboard, keys.recs, keys.interviewSetup, keys.drafts]) qc.invalidateQueries({ queryKey: k }); toast.success(t.savedResume); nav('/resume'); },
    onError: (e) => { if (e instanceof ApiError && data) { const all = validateBuilder(data); if (Object.keys(all).length) { setErrors(all); setStep(stepOfKey(Object.keys(all)[0]!)); } } toast.error(errorText(e)); },
  });
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdf = async () => {
    if (!data) return;
    const all = validateBuilder(data);
    if (Object.keys(all).length) { setErrors(all); setStep(stepOfKey(Object.keys(all)[0]!)); toast.error(t.fixFields); return; }
    setPdfBusy(true);
    try { await api.put(`/resume-builder/drafts/${id}`, { data, step, template }); await downloadFile(`/resume-builder/drafts/${id}/pdf?template=${template}`, 'resume.pdf'); }
    catch (e) { toast.error(errorText(e)); } finally { setPdfBusy(false); }
  };

  if (q.isLoading || (!data && !q.isError)) return <Skeleton className="h-[32rem]" />;
  if (q.isError || !data) return <ErrorState onRetry={() => q.refetch()} message={q.error instanceof Error ? q.error.message : undefined} />;

  return (
    <>
      <div className="mb-1 flex flex-wrap items-start justify-between gap-x-3">
        <BackLink to="/resume/builder">{t.title}</BackLink>
        <span className="pt-0.5 text-xs text-muted" aria-live="polite">{saveState === 'saving' ? t.autosaving : saveState === 'saved' ? t.autosaved : ''}</span>
      </div>
      <div className="mb-6">
        <div className="mb-2.5 flex items-end justify-between gap-3"><span className="min-w-0 font-serif text-xl leading-tight">{labels[step]}</span><span className="eyebrow shrink-0 tabular-nums">{t.stepOf(step + 1, labels.length)}</span></div>
        <ProgressBar value={step + 1} max={labels.length} tone="gilt" label={t.stepOf(step + 1, labels.length)} />
        <ol className="mt-3 hidden gap-1 sm:flex" aria-label="Steps">{labels.map((l, i) => (
          <li key={l} className="flex-1"><button type="button" onClick={() => i <= step && setStep(i)} disabled={i > step} className={cx('w-full truncate rounded-lg px-1 py-1.5 text-xs font-medium transition', i === step ? 'bg-primary-soft text-primary shadow-[inset_0_-2px_0_rgb(var(--gilt))]' : i < step ? 'text-success hover:bg-surface-2' : 'text-muted')}>{i < step && <Check className="mr-1 inline h-3 w-3" aria-hidden />}{l}</button></li>))}</ol>
      </div>

      <div className={cx('grid gap-6', step === TEMPLATE_STEP && 'lg:grid-cols-[360px_1fr]')}>
        <div className="card space-y-5 p-5 sm:p-6">
          {step === 0 && (<>
            <Input label={t.personal.fullName} value={data.personal.fullName} maxLength={60} error={err('personal.fullName')} autoComplete="name" onChange={(e) => patch({ personal: { ...data.personal, fullName: e.target.value } })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={t.personal.email} type="email" value={data.personal.email} error={err('personal.email')} autoComplete="email" onChange={(e) => patch({ personal: { ...data.personal, email: e.target.value } })} />
              <Input label={t.personal.phone} type="tel" value={data.personal.phone} maxLength={20} error={err('personal.phone')} autoComplete="tel" onChange={(e) => patch({ personal: { ...data.personal, phone: e.target.value } })} />
            </div>
            <Input label={t.personal.location} optionalLabel value={data.personal.location} maxLength={80} onChange={(e) => patch({ personal: { ...data.personal, location: e.target.value } })} />
            <Field label={t.personal.links} optional>{() => (
              <Repeat items={data.personal.links} max={6} title={(n) => `${t.personal.links} ${n}`} addLabel={t.personal.addLink} make={() => ({ label: '', url: '' })} onChange={(links) => patch({ personal: { ...data.personal, links } })}
                render={(l, set) => (<div className="grid gap-3 sm:grid-cols-2"><Input label={t.personal.linkLabel} value={l.label} maxLength={30} onChange={(e) => set({ label: e.target.value })} /><Input label={t.personal.linkUrl} value={l.url} maxLength={200} onChange={(e) => set({ url: e.target.value })} /></div>)} />)}</Field>
            <Textarea label={t.summary} optionalLabel hint={t.summaryHint} counter={800} value={data.summary} rows={4} onChange={(e) => patch({ summary: e.target.value })} />
          </>)}

          {step === 1 && (<>
            {err('education') && <InlineNotice tone="danger">{err('education')}</InlineNotice>}
            <Repeat items={data.education} max={6} title={t.education.entry} addLabel={t.education.add} make={() => ({ degree: '', field: '', institution: '', startYear: '', endYear: '', score: '' })} onChange={(education) => patch({ education })}
              render={(e, set, i) => (<>
                <div className="grid gap-4 sm:grid-cols-2"><Input label={t.education.degree} value={e.degree} error={err(`education.${i}.degree`)} onChange={(x) => set({ degree: x.target.value })} /><Input label={t.education.field} value={e.field} error={err(`education.${i}.field`)} onChange={(x) => set({ field: x.target.value })} /></div>
                <Input label={t.education.institution} value={e.institution} error={err(`education.${i}.institution`)} onChange={(x) => set({ institution: x.target.value })} />
                <div className="grid gap-4 sm:grid-cols-3"><Input label={t.education.start} optionalLabel inputMode="numeric" maxLength={4} value={e.startYear} onChange={(x) => set({ startYear: x.target.value })} /><Input label={t.education.end} inputMode="numeric" maxLength={4} value={e.endYear} error={err(`education.${i}.endYear`)} onChange={(x) => set({ endYear: x.target.value })} /><Input label={t.education.score} optionalLabel maxLength={30} value={e.score} onChange={(x) => set({ score: x.target.value })} /></div>
              </>)} />
          </>)}

          {step === 2 && (<>
            {err('skills') && <InlineNotice tone="danger">{err('skills')}</InlineNotice>}
            <Repeat items={data.skills} max={10} title={(n) => `${t.skillsItems} ${n}`} addLabel={t.addCategory} make={() => ({ category: '', items: [] })} onChange={(skills) => patch({ skills })}
              render={(s, set) => (<><Input label={t.skillsCategory} optionalLabel value={s.category} maxLength={40} onChange={(x) => set({ category: x.target.value })} /><ChipInput label={t.skillsItems} value={s.items} onChange={(items) => set({ items })} max={40} itemMax={40} placeholder={S.resume.addSkill} hint={S.resume.skillsHint} /></>)} />
          </>)}

          {step === 3 && (<>
            {err('projects') && <InlineNotice tone="danger">{err('projects')}</InlineNotice>}
            <Repeat items={data.projects} max={8} title={t.project.entry} addLabel={t.project.add} make={() => ({ title: '', techStack: [], description: '', link: '' })} onChange={(projects) => patch({ projects })}
              render={(p, set, i) => (<>
                <Input label={t.project.title} value={p.title} maxLength={120} error={err(`projects.${i}.title`)} onChange={(x) => set({ title: x.target.value })} />
                <ChipInput label={t.project.tech} value={p.techStack} onChange={(techStack) => set({ techStack })} max={20} itemMax={40} placeholder={S.resume.addTech} />
                <Textarea label={t.project.description} value={p.description} counter={1200} rows={4} error={err(`projects.${i}.description`)} onChange={(x) => set({ description: x.target.value })} />
                <Input label={t.project.link} optionalLabel value={p.link} maxLength={200} onChange={(x) => set({ link: x.target.value })} />
              </>)} />
          </>)}

          {step === 4 && (<>
            <Checkbox label={t.experience.none} checked={data.noExperience} onChange={(e) => patch({ noExperience: e.target.checked })} />
            {!data.noExperience && (
              <Repeat items={data.experience} max={8} title={t.experience.entry} addLabel={t.experience.add} make={() => ({ role: '', company: '', startDate: '', endDate: '', current: false, bullets: [] as string[] })} onChange={(experience) => patch({ experience })}
                render={(x, set, i) => (<>
                  <div className="grid gap-4 sm:grid-cols-2"><Input label={t.experience.role} value={x.role} maxLength={80} error={err(`experience.${i}.role`)} onChange={(e) => set({ role: e.target.value })} /><Input label={t.experience.company} value={x.company} maxLength={100} error={err(`experience.${i}.company`)} onChange={(e) => set({ company: e.target.value })} /></div>
                  <div className="grid gap-4 sm:grid-cols-2"><Input label={t.experience.start} placeholder="Jun 2024" value={x.startDate} maxLength={20} error={err(`experience.${i}.startDate`)} onChange={(e) => set({ startDate: e.target.value })} /><Input label={t.experience.end} placeholder="Aug 2024" value={x.current ? '' : x.endDate} disabled={x.current} maxLength={20} error={err(`experience.${i}.endDate`)} onChange={(e) => set({ endDate: e.target.value })} /></div>
                  <Checkbox label={t.experience.current} checked={x.current} onChange={(e) => set({ current: e.target.checked })} />
                  <Textarea label={t.experience.bullets} optionalLabel rows={4} value={x.bullets.join('\n')} onChange={(e) => set({ bullets: lines(e.target.value) })} onBlur={() => set({ bullets: x.bullets.map((b) => b.trim()).filter(Boolean) })} />
                </>)} />
            )}
          </>)}

          {step === 5 && (<>
            <Textarea label={t.achievements} optionalLabel rows={5} value={data.achievements.join('\n')} onChange={(e) => patch({ achievements: lines(e.target.value) })} onBlur={() => patch({ achievements: splitLines(data.achievements.join('\n')).filter(Boolean) })} />
            <Field label={t.certs.title} optional>{() => (
              <Repeat items={data.certifications} max={10} title={(n) => `${t.certs.title} ${n}`} addLabel={t.certs.add} make={() => ({ name: '', issuer: '', year: '' })} onChange={(certifications) => patch({ certifications })}
                render={(c, set) => (<div className="grid gap-3 sm:grid-cols-3"><Input label={t.certs.name} value={c.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} /><Input label={t.certs.issuer} value={c.issuer} maxLength={100} onChange={(e) => set({ issuer: e.target.value })} /><Input label={t.certs.year} inputMode="numeric" maxLength={4} value={c.year} onChange={(e) => set({ year: e.target.value })} /></div>)} />)}</Field>
          </>)}

          {step === AI_STEP && (
            <AiStep data={data} aiResult={aiResult} loading={generate.isPending} cost={costs.RESUME_AI_BUILD!} onRun={runAi} onApply={applyAi} />
          )}

          {step === TEMPLATE_STEP && (<>
            <SectionTitle title={t.templateTitle} className="mb-0" />
            <div role="radiogroup" aria-label={t.templateTitle} className="grid gap-3">
              {TEMPLATES.map((tp) => (
                <button key={tp} type="button" role="radio" aria-checked={template === tp} onClick={() => setTemplate(tp)} className={cx('option p-4 text-left', template === tp && 'option-selected')}>
                  <div className="flex items-center justify-between font-semibold">{t.templates[tp]}{template === tp && <Check className="h-4 w-4 text-primary" aria-hidden />}</div>
                  <p className="mt-1 text-xs font-normal text-muted">{t.templateDesc[tp]}</p>
                </button>
              ))}
            </div>
            {Object.keys(errors).length > 0 && <InlineNotice tone="danger">{t.fixFields}</InlineNotice>}
            <div className="flex flex-col gap-2">
              <Button size="lg" loading={finalize.isPending} onClick={() => finalize.mutate()}>{finalize.isPending ? t.savingResume : t.save}</Button>
              <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={pdfBusy} onClick={pdf}>{t.downloadPdf}</Button>
            </div>
          </>)}
        </div>

        {step === TEMPLATE_STEP && (<div className="min-w-0"><SectionTitle title={t.preview} className="mb-3" /><PreviewFrame data={compact(data)} template={template} /></div>)}
      </div>

      {step !== TEMPLATE_STEP && (
        <div className="mt-6 flex justify-between gap-3">
          <Button variant="secondary" onClick={goBack} disabled={step === 0} icon={<ArrowLeft className="h-4 w-4" />}>{S.common.back}</Button>
          <Button onClick={goNext}>{S.common.next}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </div>
      )}
      {step === TEMPLATE_STEP && <div className="mt-6"><Button variant="secondary" onClick={goBack} icon={<ArrowLeft className="h-4 w-4" />}>{S.common.back}</Button></div>}
    </>
  );
}

function AiStep({ data, aiResult, loading, cost, onRun, onApply }: { data: BuilderData; aiResult: Draft['aiResult']; loading: boolean; cost: number; onRun: () => void; onApply: () => void }) {
  const c = compact(data);
  const gate = useCreditGate(cost);
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3"><IconTile tone="gilt"><Sparkles className="h-5 w-5" aria-hidden /></IconTile><div className="min-w-0"><h2>{t.aiTitle}</h2><p className="mt-1 text-sm text-muted">{t.aiBody}</p></div></div>
      {!gate.enough && <InlineNotice tone="danger">{gate.message}</InlineNotice>}
      {loading && <InlineNotice tone="primary">{t.generating}</InlineNotice>}
      {!aiResult ? (
        <Button size="lg" icon={<Sparkles className="h-4 w-4" />} loading={loading} disabled={!gate.enough} disabledReason={gate.message} onClick={onRun}>{t.generate(cost)}</Button>
      ) : (
        <div className="space-y-5">
          <div className="ledger-rule"><h3 className="font-serif text-lg font-normal">{t.aiReviewTitle}</h3><p className="mt-1 text-sm text-muted">{t.aiReviewBody}</p></div>
          {aiResult.keptOriginal > 0 && <InlineNotice tone="warning">{t.aiKept(aiResult.keptOriginal)}</InlineNotice>}
          <Compare label="Summary" a={c.summary || '-'} b={aiResult.summary} />
          {c.projects.map((p, i) => aiResult.projects[String(i)] !== undefined && <Compare key={`p${i}`} label={p.title} a={p.description} b={aiResult.projects[String(i)]!} />)}
          {c.experience.map((e, i) => aiResult.experience[String(i)] && <Compare key={`e${i}`} label={`${e.role}`} a={e.bullets.map((b) => `• ${b}`).join('\n') || '-'} b={aiResult.experience[String(i)]!.map((b) => `• ${b}`).join('\n')} />)}
          {aiResult.achievements.length > 0 && <Compare label="Achievements" a={c.achievements.map((b) => `• ${b}`).join('\n') || '-'} b={aiResult.achievements.map((b) => `• ${b}`).join('\n')} />}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onApply} icon={<Check className="h-4 w-4" />}>{t.aiApply}</Button>
            <Button variant="secondary" loading={loading} disabled={!gate.enough} disabledReason={gate.message} onClick={onRun}>{t.regenerate(cost)}</Button>
          </div>
          <p className="text-xs text-muted">{t.aiKeepHint}</p>
        </div>
      )}
    </div>
  );
}
const Compare = ({ label, a, b }: { label: string; a: string; b: string }) => (
  <div className="rounded-xl border border-border p-3 sm:p-4">
    <div className="mb-2 break-words text-sm font-semibold">{label}</div>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="min-w-0"><div className="mb-1 text-2xs font-semibold uppercase tracking-[0.14em] text-muted">{t.aiOriginal}</div><p className="whitespace-pre-line break-words rounded-lg bg-surface-2 p-3 text-sm">{a}</p></div>
      <div className="min-w-0"><div className="eyebrow mb-1">{t.aiImproved}</div><p className="whitespace-pre-line break-words rounded-lg border-l-2 border-gilt bg-primary-soft p-3 text-sm">{b}</p></div>
    </div>
  </div>
);
