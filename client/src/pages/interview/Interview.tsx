import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mic, Play, Volume2 } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, EmptyState, ErrorState, InlineNotice, Input, Modal, PageHeader, Skeleton, TabPanel, Tabs, buttonClass, useToast, Working } from '@/components/ui';
import { ApiError, api } from '@/services/api';
import { keys, useMutation, useQuery, useQueryClient, useRefreshCredits } from '@/services/queries';
import type { InterviewSetup, RoundType } from '@/services/types';
import { cx } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useExplore } from '@/hooks/useExplore';
import { speak, speechSupported, stopSpeaking, watchMicLevel } from './micCheck';
import { InterviewHistory } from './InterviewHistory';

const t = S.interview;
const ROUND_ORDER: RoundType[] = ['aptitude', 'technical', 'hr'];
type Difficulty = 'beginner' | 'intermediate' | 'advanced';
type Level = 'fresher' | 'experienced';

export default function Interview() {
  useDocumentTitle(t.title);
  useExplore('interview');
  const [tab, setTab] = useState<'new' | 'history'>('new');
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <Tabs label={t.tabsLabel} value={tab} onChange={setTab} tabs={[{ id: 'new', label: t.tabs.new }, { id: 'history', label: t.tabs.history }]} />
      <TabPanel id="new" value={tab}><Setup /></TabPanel>
      <TabPanel id="history" value={tab}><InterviewHistory /></TabPanel>
    </>
  );
}

function Radio<T extends string>({ legend, value, options, onChange, error }: { legend: string; value: T | null; options: Array<{ id: T; label: string; desc?: string }>; onChange: (v: T) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="eyebrow mb-2.5">{legend}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
            className={cx('option', value === o.id && 'option-selected')}>{o.label}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>}
    </fieldset>
  );
}

function Setup() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const refresh = useRefreshCredits();
  const [params] = useSearchParams();
  const q = useQuery({ queryKey: keys.interviewSetup, queryFn: () => api.get<InterviewSetup>('/interview/setup'), refetchOnMount: 'always' });
  const [role, setRole] = useState('');
  const [other, setOther] = useState(false);
  const [otherText, setOtherText] = useState('');
  const [rounds, setRounds] = useState<RoundType[]>(['aptitude']);
  const [otherCategory, setOtherCategory] = useState<'technical' | 'non_technical' | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>('intermediate');
  const [level, setLevel] = useState<Level | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mic, setMic] = useState(false);

  useEffect(() => {
    if (!q.data) return;
    setLevel((l) => l ?? q.data.candidateLevel);
    setRole((r) => r || params.get('role') || q.data.defaultRole || '');
    const fromUrl = params.get('role');
    if (fromUrl && !q.data.roles.some((x) => x.toLowerCase() === fromUrl.toLowerCase())) { setOther(true); setOtherText(fromUrl); setRole(fromUrl); }
  }, [q.data, params]);

  // A role typed by the user: ask the server what kind of role it is before the rounds are fixed.
  const classify = useMutation({
    mutationFn: () => api.post<{ valid: boolean; normalizedRole: string | null; category: 'technical' | 'non_technical' | null; message: string | null }>('/career/validate-role', { role: otherText.trim() }),
    onSuccess: (d) => {
      if (!d.valid || !d.normalizedRole) return setErrors((x) => ({ ...x, role: d.message ?? t.roleEmpty }));
      setOtherCategory(d.category ?? 'technical'); setRole(d.normalizedRole); setMic(true);
    },
    onError: (e) => setErrors((x) => ({ ...x, role: errorText(e) })),
  });

  const create = useMutation({
    mutationFn: () => api.post<{ sessionId: string }>('/interview/sessions', { role, rounds: ROUND_ORDER.filter((r) => eff.includes(r)), difficulty, level }),
    onSuccess: (d) => { refresh(); qc.invalidateQueries({ queryKey: keys.dashboard }); nav(`/interview/live/${d.sessionId}`); },
    onError: (e) => {
      refresh(); qc.invalidateQueries({ queryKey: keys.interviewSetup });
      // A role the server does not accept comes back as a field error. Show it next to the input.
      if (e instanceof ApiError && e.fields.role) setErrors((x) => ({ ...x, role: e.fields.role! }));
      else toast.error(errorText(e));
    },
  });

  // Technical (IT) roles can take 3 rounds. Any other role has one role interview.
  const category: 'technical' | 'non_technical' = other ? otherCategory ?? 'technical' : q.data?.roleCategories[role] ?? 'technical';
  const single = category === 'non_technical';
  const eff: RoundType[] = single ? ['technical'] : rounds;
  const cost = useMemo(() => (q.data ? eff.reduce((n, r) => n + q.data.costs[r], 0) : 0), [q.data, eff.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const minutes = useMemo(() => (q.data ? eff.reduce<[number, number]>((a, r) => [a[0] + q.data.estimatedMinutes[r][0], a[1] + q.data.estimatedMinutes[r][1]], [0, 0]) : [0, 0]), [q.data, eff.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;

  if (create.isPending) return <Working title={t.starting} note={t.startingNote} steps={t.startingSteps} secondsEach={7} />;

  if (d.activeSession) {
    const a = d.activeSession;
    return (
      <section className="card card-framed p-6">
        <h2>{t.resumeTitle}</h2><p className="mt-1 text-sm">{t.resumeBody(a.role)}</p>
        <div className="my-4 flex flex-wrap items-center gap-2"><span className="eyebrow">{t.resumeRounds}</span>{a.rounds.map((r) => <Badge key={r.type} tone={r.status === 'completed' ? 'success' : r.status === 'in_progress' ? 'primary' : 'neutral'}>{t.rounds[r.type]}</Badge>)}</div>
        <Button icon={<Play className="h-4 w-4" />} onClick={() => nav(`/interview/live/${a.id}`)}>{t.resumeCta}</Button>
        <p className="mt-3 text-xs text-muted">{t.resumeNote}</p>
      </section>
    );
  }
  if (!d.resume) return <EmptyState title={t.noResumeTitle} message={t.noResumeBody} action={<Link to="/resume" className={buttonClass()}>{t.noResumeCta}</Link>} />;
  if (!d.resume.hasContent) return <EmptyState title={t.emptyResumeTitle} message={t.emptyResumeBody} action={<Link to={`/resume/${d.resume.id}`} className={buttonClass()}>{t.emptyResumeCta}</Link>} />;

  const enough = d.creditsLeft >= cost;
  const dayBlocked = enough ? false : d.dailyLeft < cost && d.creditsBalance >= cost;
  const allSelected = ROUND_ORDER.every((r) => rounds.includes(r));
  const toggle = (r: RoundType) => { setErrors((e) => ({ ...e, rounds: '' })); setRounds((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r])); };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!role.trim()) e.role = t.roleEmpty;
    if (!single && !rounds.length) e.rounds = t.roundsError;
    setErrors(e);
    return !Object.keys(e).length;
  };
  const begin = () => { if (!validate() || !enough) return; if (other && otherCategory === null) classify.mutate(); else setMic(true); };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="card space-y-7 p-5 sm:p-6" data-tour="interview-setup">
        <fieldset>
          <legend className="eyebrow mb-2.5">{t.roleTitle}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.roleTitle}>
            {d.roles.map((r) => <button key={r} type="button" role="radio" aria-checked={!other && role === r} onClick={() => { setOther(false); setRole(r); setErrors((e) => ({ ...e, role: '' })); }} className={cx('option', !other && role === r && 'option-selected')}>{r}</button>)}
            <button type="button" role="radio" aria-checked={other} onClick={() => { setOther(true); setRole(otherText.trim()); }} className={cx('option', other && 'option-selected')}>{t.roleOther}</button>
          </div>
          {other && <div className="mt-3"><Input label={t.roleOtherLabel} placeholder={t.roleOtherPlaceholder} value={otherText} maxLength={60} error={errors.role} onChange={(e) => { setOtherText(e.target.value); setOtherCategory(null); setRole(e.target.value.replace(/\s+/g, ' ').trim()); setErrors((x) => ({ ...x, role: '' })); }} /></div>}
          {!other && errors.role && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.role}</p>}
        </fieldset>

        {single ? (
          <fieldset>
            <legend className="eyebrow mb-2.5">{t.roundsTitle}</legend>
            <div className="option option-selected p-3"><div className="flex items-center justify-between text-sm font-semibold">{t.roleRound}<CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /></div><p className="mt-0.5 text-xs font-normal text-muted">{t.roleRoundDesc}</p></div>
          </fieldset>
        ) : (
        <fieldset>
          <legend className="eyebrow mb-2.5">{t.roundsTitle}</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="group">
            {ROUND_ORDER.map((r) => (
              <button key={r} type="button" role="checkbox" aria-checked={rounds.includes(r)} onClick={() => toggle(r)} className={cx('option p-3 text-left', rounds.includes(r) && 'option-selected')}>
                <div className="flex items-center justify-between text-sm font-semibold">{t.rounds[r]}{rounds.includes(r) && <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />}</div>
                <p className="mt-0.5 text-xs font-normal text-muted">{t.roundDesc[r]}</p>
              </button>
            ))}
            <button type="button" role="checkbox" aria-checked={allSelected} onClick={() => { setErrors((e) => ({ ...e, rounds: '' })); setRounds(allSelected ? [] : [...ROUND_ORDER]); }} className={cx('option p-3 text-left font-semibold', allSelected && 'option-selected')}>{t.rounds.all}</button>
          </div>
          {errors.rounds && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.rounds}</p>}
        </fieldset>
        )}

        <Radio legend={t.difficultyTitle} value={difficulty} onChange={setDifficulty} options={(['beginner', 'intermediate', 'advanced'] as const).map((id) => ({ id, label: t.difficulty[id] }))} />
        <Radio legend={t.levelTitle} value={level} onChange={setLevel} options={(['fresher', 'experienced'] as const).map((id) => ({ id, label: t.level[id] }))} />
      </div>

      <aside className="card card-framed h-fit space-y-4 p-5 lg:sticky lg:top-24" aria-label={t.summaryTitle}>
        <h2 className="ledger-rule">{t.summaryTitle}</h2>
        <dl className="space-y-2.5 text-sm">
          {([[t.sumResume, d.resume.label], [t.sumRole, role || '—'], [t.sumRounds, single ? t.roleRound : ROUND_ORDER.filter((r) => rounds.includes(r)).map((r) => t.rounds[r]).join(', ') || '—'], [t.sumTime, eff.length ? t.minutes(minutes[0], minutes[1]) : '—'], [t.sumCost, String(cost)], [t.sumLeft, String(d.creditsLeft)]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words text-right font-medium tabular-nums">{v}</dd></div>))}
        </dl>
        {!enough && <InlineNotice tone="danger">{dayBlocked ? S.credits.gateDaily(cost, d.dailyLeft) : t.notEnough(cost, d.creditsLeft)}</InlineNotice>}
        <Button className="w-full" size="lg" disabled={!enough} loading={classify.isPending} onClick={begin}>{t.start}</Button>
      </aside>

      <MicCheck open={mic} onClose={() => setMic(false)} onBegin={() => { setMic(false); create.mutate(); }} />
    </div>
  );
}

function MicCheck({ open, onClose, onBegin }: { open: boolean; onClose: () => void; onBegin: () => void }) {
  const [state, setState] = useState<'idle' | 'ok' | 'denied' | 'unsupported'>('idle');
  const [level, setLevel] = useState(0);
  useEffect(() => { if (!open) { setState('idle'); setLevel(0); stopSpeaking(); } }, [open]);
  useEffect(() => () => stopSpeaking(), []);
  const [stop, setStop] = useState<null | (() => void)>(null);
  useEffect(() => () => { stop?.(); }, [stop]);

  const test = async () => {
    stop?.();
    if (!speechSupported()) return setState('unsupported');
    try { const s = await watchMicLevel(setLevel); setStop(() => s); setState('ok'); } catch { setState('denied'); }
  };
  const finish = () => { stop?.(); setStop(null); onBegin(); };

  return (
    <Modal open={open} onClose={() => { stop?.(); setStop(null); onClose(); }} title={t.micTitle}
      footer={<><Button variant="secondary" onClick={finish}>{t.micSkip}</Button><Button onClick={finish}>{t.micBegin}</Button></>}>
      <p className="mb-4 text-sm text-muted">{t.micBody}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={<Mic className="h-4 w-4" />} onClick={test}>{t.micTest}</Button>
        <Button variant="secondary" icon={<Volume2 className="h-4 w-4" />} onClick={() => speak(t.micSpeakerText, () => undefined)}>{t.micSpeaker}</Button>
      </div>
      {state === 'ok' && (<div className="mt-4" role="status"><div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="h-full rounded-full bg-success transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} /></div><p className="mt-2 text-sm text-success">{t.micOk}</p></div>)}
      {state === 'denied' && <InlineNotice tone="warning" className="mt-4">{t.micDenied}</InlineNotice>}
      {state === 'unsupported' && <InlineNotice tone="warning" className="mt-4">{t.micUnsupported}</InlineNotice>}
    </Modal>
  );
}
