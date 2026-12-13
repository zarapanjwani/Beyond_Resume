import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Maximize, Mic, RotateCcw, Square, WifiOff } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, ConfirmDialog, ErrorState, IconTile, InlineNotice, Modal, ProgressBar, Skeleton, useToast } from '@/components/ui';
import { ApiError, api } from '@/services/api';
import { keys, useMutation, useQuery, useQueryClient, useRefreshCredits } from '@/services/queries';
import type { InterviewState, IQuestion } from '@/services/types';
import { cx } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Interviewer, TimerRing, type AriaState } from './LiveParts';
import { getRecognition, speak, speechSupported, stopSpeaking, watchMicLevel, type SpeechRecognitionLike } from './micCheck';
import { letter, roundName } from './util';
import { enterFullscreen, fullscreenSupported, leaveFullscreen, useFullscreen } from './fullscreen';

const t = S.interview.live;
const MAX_CHARS = 2000;
const PRIVACY_KEY = 'voicePrivacySeen';
type TimerInfo = { qid: string; deadlineMs: number; durationSec: number };
type Pending = { qid: string; body: { text?: string; selectedIndex?: number | null; inputMode?: 'text' | 'voice' } };

const flag = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* ignore */ } };

export default function Live() {
  useDocumentTitle(S.interview.title);
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const refreshCredits = useRefreshCredits();
  const offset = useRef(0); // server time minus local time
  const q = useQuery({
    queryKey: keys.interviewState(id),
    queryFn: async () => { const s = await api.get<InterviewState>(`/interview/sessions/${id}/state`); offset.current = new Date(s.serverTime).getTime() - Date.now(); return s; },
    staleTime: Infinity, refetchOnWindowFocus: true, retry: 1,
  });
  const setState = useCallback((s: InterviewState) => { offset.current = new Date(s.serverTime).getTime() - Date.now(); qc.setQueryData(keys.interviewState(id), s); }, [qc, id]);
  const refetch = useCallback(() => qc.invalidateQueries({ queryKey: keys.interviewState(id) }), [qc, id]);

  const [endOpen, setEndOpen] = useState(false);
  const [fsAsk, setFsAsk] = useState<string | null>(null); // round id waiting for the full screen consent
  const end = useMutation({
    mutationFn: () => api.post<InterviewState>(`/interview/sessions/${id}/end`),
    onSuccess: (s) => { setState(s); refreshCredits(); qc.invalidateQueries({ queryKey: ['interview'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); nav(`/interview/report/${id}`, { replace: true }); },
    onError: (e) => { toast.error(errorText(e)); refetch(); },
  });
  const endRound = useMutation({
    mutationFn: (roundId: string) => api.post<InterviewState>(`/interview/rounds/${roundId}/end`),
    onSuccess: (st) => { setState(st); setEndOpen(false); refreshCredits(); qc.invalidateQueries({ queryKey: ['interview'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); },
    onError: (e) => { toast.error(errorText(e)); setEndOpen(false); refetch(); },
  });
  const startRound = useMutation({
    mutationFn: (roundId: string) => api.post<InterviewState>(`/interview/sessions/${id}/rounds/${roundId}/start`),
    onSuccess: setState, onError: (e) => toast.error(errorText(e)),
  });

  const s = q.data;
  useEffect(() => { if (s && s.session.status !== 'in_progress' && s.session.status !== 'initializing') { qc.invalidateQueries({ queryKey: ['interview'] }); qc.invalidateQueries({ queryKey: keys.dashboard }); nav(`/interview/report/${id}`, { replace: true }); } }, [s, nav, id, qc]);

  const running = Boolean(s?.currentRound);
  useEffect(() => { if (s && !running) void leaveFullscreen(); }, [s, running]);
  useEffect(() => () => { void leaveFullscreen(); }, []);
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  if (q.isLoading) return <div className="mx-auto max-w-5xl p-6"><p className="sr-only" role="status">{t.loading}</p><Skeleton className="h-96" /></div>;
  if (q.isError || !s) return <div className="mx-auto max-w-xl p-6"><ErrorState title={t.loadFailed} message={q.error instanceof Error ? q.error.message : undefined} onRetry={() => q.refetch()} /><div className="mt-4 text-center"><Link to="/interview" className="link text-sm">{S.interview.report.back}</Link></div></div>;
  if (s.session.status !== 'in_progress') return <div className="mx-auto max-w-xl p-10 text-center" role="status">{t.allDone}</div>;

  const round = s.currentRound;
  const bar = (
    <BottomBar s={s} onEnd={() => setEndOpen(true)} />
  );
  const laterRounds = round ? s.rounds.some((r) => r.id !== round.id && r.status === 'not_started') : false;
  const endDialog = round && laterRounds ? (
    <Modal open={endOpen} onClose={() => setEndOpen(false)} title={t.endTitle} size="sm"
      footer={<Button variant="secondary" onClick={() => setEndOpen(false)}>{t.keepGoing}</Button>}>
      <p className="mb-3 text-sm text-muted">{t.endChoose}</p>
      <div className="space-y-2">
        <button type="button" disabled={endRound.isPending || end.isPending} onClick={() => endRound.mutate(round.id)} className="option w-full p-3 text-left disabled:opacity-60">
          <div className="text-sm font-semibold">{t.endRoundOnly(roundName(round.type, s.session.roleCategory))}</div><p className="mt-0.5 text-xs font-normal text-muted">{t.endRoundHint}</p>
        </button>
        <button type="button" disabled={endRound.isPending || end.isPending} onClick={() => end.mutate()} className="w-full rounded-xl border border-danger/40 bg-surface p-3 text-left transition hover:bg-danger-soft disabled:opacity-60">
          <div className="text-sm font-semibold text-danger">{t.endAll}</div><p className="mt-0.5 text-xs text-muted">{t.endAllHint}</p>
        </button>
      </div>
    </Modal>
  ) : (
    <ConfirmDialog open={endOpen} title={t.endTitle} message={t.endBody} confirmLabel={t.endYes} danger loading={end.isPending || endRound.isPending} onConfirm={() => end.mutate()} onClose={() => setEndOpen(false)} />
  );
  // Starting a round: ask first, then go full screen from the same click.
  const begin = (roundId: string) => { if (fullscreenSupported()) setFsAsk(roundId); else startRound.mutate(roundId); };
  const fsDialog = (
    <ConfirmDialog open={fsAsk !== null} title={t.fsTitle} message={t.fsBody} confirmLabel={t.fsContinue} onClose={() => setFsAsk(null)}
      onConfirm={() => { const id = fsAsk; setFsAsk(null); if (!id) return; void enterFullscreen(); startRound.mutate(id); }} />
  );

  if (!round) {
    const last = [...s.rounds].reverse().find((r) => r.status !== 'not_started');
    const next = s.rounds.find((r) => r.id === s.nextRoundId);
    return (
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center p-6">
        <section className="card card-framed p-6 text-center sm:p-8">
          {last && <><h1 className="text-xl">{t.roundDone(roundName(last.type, s.session.roleCategory))}</h1>
            <div className="my-3 flex justify-center gap-2"><Badge tone={last.status === 'completed' ? 'success' : 'warning'}>{S.interview.report.status[last.status as 'completed']}</Badge>{last.score !== null && <Badge tone="gilt" className="tabular-nums">{Math.round(last.score)}%</Badge>}</div>
            {last.failureMessage && <InlineNotice tone="warning" className="mb-3 text-left">{last.failureMessage || t.roundFailed}</InlineNotice>}
            <p className="text-sm text-muted">{t.roundDoneBody}</p></>}
          {next && <div className="mt-5">{last ? <h2 className="mb-1">{roundName(next.type, s.session.roleCategory)}</h2> : <h1 className="mb-1 text-xl">{roundName(next.type, s.session.roleCategory)}</h1>}<p className="mb-4 text-sm text-muted">{next.type === 'aptitude' ? t.aptitudeIntro : t.openIntro}</p>
            <Button size="lg" loading={startRound.isPending} onClick={() => begin(next.id)}>{last ? t.nextRound(roundName(next.type, s.session.roleCategory)) : t.begin}</Button></div>}
          {!next && <Button className="mt-5" onClick={() => end.mutate()} loading={end.isPending}>{t.viewReport}</Button>}
          {next && <button type="button" onClick={() => setEndOpen(true)} className="mt-5 block w-full text-sm text-muted underline decoration-gilt/60 underline-offset-4 transition hover:text-fg">{t.endInterview}</button>}
        </section>
        {endDialog}{fsDialog}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <RoundScreen key={round.id} s={s} setState={setState} refetch={refetch} onEnd={() => setEndOpen(true)} />
      {bar}{endDialog}
    </div>
  );
}

function BottomBar({ s, onEnd }: { s: InterviewState; onEnd: () => void }) {
  const r = s.currentRound;
  const done = r?.answered ?? 0;
  const total = r?.total ?? r?.maxQuestions ?? 0;
  return (
    <footer className="sticky bottom-0 z-20 border-t border-border bg-surface/95 px-4 py-3 shadow-lift backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-4">
        <div className="min-w-0 flex-1">{r ? <><ProgressBar value={done} max={Math.max(1, total)} label={t.progress(done, total)} /><div className="mt-1 flex justify-between gap-2 text-xs tabular-nums text-muted"><span>{t.completed(done)}</span><span>{r.total ? t.remaining(Math.max(0, r.total - done)) : S.interview.live.range(r.minQuestions, r.maxQuestions)}</span></div></> : <span className="text-xs text-muted">{s.session.role}</span>}</div>
        <Button variant="secondary" size="sm" onClick={onEnd}>{t.endInterview}</Button>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------------- one round */

function RoundScreen({ s, setState, refetch, onEnd }: { s: InterviewState; setState: (s: InterviewState) => void; refetch: () => void; onEnd: () => void }) {
  const toast = useToast();
  const fs = useFullscreen();
  const gated = fs.supported && !fs.active;
  // Warn when the user comes back after leaving the window.
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') toast.error(t.tabLeft); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [toast]);
  const round = s.currentRound!;
  const aptitude = round.type === 'aptitude';
  const qs = s.questions ?? [];
  const current: IQuestion | null = aptitude ? qs.find((x) => x.status === 'pending' || x.status === 'active') ?? null : s.currentQuestion;
  const offsetRef = useRef(new Date(s.serverTime).getTime() - Date.now());
  useEffect(() => { offsetRef.current = new Date(s.serverTime).getTime() - Date.now(); }, [s.serverTime]);

  const [rawTimer, setTimer] = useState<TimerInfo | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [text, setText] = useState('');
  const [index, setIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [speaking, setSpeaking] = useState(false);
  const [emptyConfirm, setEmptyConfirm] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [evaluating, setEvaluating] = useState(false);
  const [note, setNote] = useState('');
  const submitted = useRef<string | null>(null);
  const pending = useRef<Pending | null>(null);
  const draftSent = useRef('');
  const stopTts = useRef<() => void>(() => undefined);

  const qid = current?.id ?? null;
  // A timer only counts for the question it was started for (state resets one render later).
  const timer = rawTimer && rawTimer.qid === qid ? rawTimer : null;

  /* Reset per question and restore the saved draft (refresh / reopen). */
  useEffect(() => {
    submitted.current = null; setNote(''); setEvaluating(false); setEmptyConfirm(false);
    setText(current?.draft.text ?? ''); setIndex(current?.selectedIndex ?? current?.draft.index ?? null);
    draftSent.current = JSON.stringify({ t: current?.draft.text ?? '', i: current?.selectedIndex ?? current?.draft.index ?? null });
    setTimer(current?.deadlineAt ? { qid: current.id, deadlineMs: new Date(current.deadlineAt).getTime(), durationSec: current.durationSec } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  const startTimer = useCallback(async (questionId: string) => {
    try {
      const r = await api.post<{ deadlineAt: string; serverTime: string; durationSec: number }>(`/interview/questions/${questionId}/start-timer`);
      offsetRef.current = new Date(r.serverTime).getTime() - Date.now();
      setTimer((cur) => (cur && cur.qid === questionId ? cur : { qid: questionId, deadlineMs: new Date(r.deadlineAt).getTime(), durationSec: r.durationSec }));
    } catch (e) { if (!(e instanceof ApiError && e.status === 409)) toast.error(errorText(e)); refetch(); }
  }, [refetch, toast]);

  /* Aptitude: timer starts when the question appears. Open rounds: after the question is spoken, or on first input. */
  useEffect(() => {
    if (!current || timer) return;
    if (aptitude) { void startTimer(current.id); return; }
    if (current.timerStarted) return;
    setSpeaking(true);
    const stop = speak(current.text, () => { setSpeaking(false); void startTimer(current.id); });
    stopTts.current = stop;
    return () => { stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);
  useEffect(() => () => stopSpeaking(), []);

  /** The user started answering (typing, clicking into the box, or the mic): Aria stops talking at once,
   *  every time, including after a replay. The timer starts here if the question had not finished yet. */
  const firstInput = useCallback(() => {
    if (!current) return;
    stopTts.current(); stopSpeaking(); setSpeaking(false);
    if (!timer) void startTimer(current.id);
  }, [current, timer, startTimer]);

  /* Countdown */
  useEffect(() => { if (!timer) return; const h = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(h); }, [timer]);
  const remaining = timer ? (timer.deadlineMs - (now + offsetRef.current)) / 1000 : current?.durationSec ?? 0;
  const total = timer?.durationSec ?? current?.durationSec ?? 0;
  const announce = timer && remaining <= 10 && remaining > 0 ? t.tenSeconds : '';

  /* Submission */
  const doSubmit = useCallback(async (body: Pending['body'], auto = false) => {
    if (!current || submitted.current === current.id) return;
    submitted.current = current.id; stopSpeaking(); setSpeaking(false);
    setEvaluating(true);
    const p: Pending = { qid: current.id, body };
    try {
      const r = await api.post<{ state: InterviewState; late: boolean }>(`/interview/questions/${p.qid}/answer`, body);
      pending.current = null; setOffline(false);
      if (auto || r.late) setNote(t.timedOutNote);
      setState(r.state);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NETWORK') { pending.current = p; setOffline(true); return; } // retried when back online
      submitted.current = null; setEvaluating(false);
      if (!(e instanceof ApiError && e.status === 409)) toast.error(errorText(e)); else refetch();
    }
  }, [current, refetch, setState, toast]);

  useEffect(() => {
    const on = () => { setOffline(false); const p = pending.current; if (p && current?.id === p.qid) { submitted.current = null; void doSubmit(p.body); } };
    const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [current, doSubmit]);

  /* Timeout: submit what is on screen. A blank multiple-choice is finalised by the server on the next state read. */
  const timedOut = Boolean(timer) && remaining <= 0;
  useEffect(() => {
    if (!timedOut || !current || submitted.current === current.id) return;
    if (aptitude) {
      if (index !== null) void doSubmit({ selectedIndex: index }, true);
      else { submitted.current = current.id; setEvaluating(true); const h = window.setTimeout(() => { setNote(t.timedOutNote); refetch(); }, 5600); return () => window.clearTimeout(h); }
    } else void doSubmit({ text: text.trim(), inputMode: mode }, true);
  }, [timedOut]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Draft autosave every 3 seconds when something changed */
  useEffect(() => {
    if (!current || submitted.current === current.id) return;
    const h = window.setInterval(() => {
      if (!navigator.onLine || submitted.current === current.id) return;
      const sig = JSON.stringify({ t: text, i: index });
      if (sig === draftSent.current) return;
      draftSent.current = sig;
      api.put(`/interview/questions/${current.id}/draft`, aptitude ? { index } : { text }).catch(() => { draftSent.current = ''; });
    }, 3000);
    return () => window.clearInterval(h);
  }, [current, text, index, aptitude]);

  const submit = () => {
    if (!current || evaluating) return;
    if (aptitude) { if (index !== null) void doSubmit({ selectedIndex: index }); return; }
    if (!text.trim()) return setEmptyConfirm(true);
    void doSubmit({ text: text.trim(), inputMode: mode });
  };

  const ariaState: AriaState = evaluating ? 'thinking' : speaking ? 'speaking' : mode === 'voice' && timer ? 'listening' : 'waiting'; // only 'speaking' moves the video
  const qNumber = aptitude ? (current?.orderNo ?? round.answered + 1) : round.asked;

  if (!current) return <div className="mx-auto flex flex-1 items-center justify-center p-10"><div role="status" className="text-center"><div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-gilt-soft border-t-gilt" /><p className="text-sm text-muted">{t.evaluating}</p><Button variant="secondary" size="sm" className="mt-4" onClick={refetch}>{S.common.retry}</Button></div></div>;

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 p-4 pb-6 lg:grid-cols-[260px_1fr] lg:p-6">
      {gated && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-bg p-6" role="alertdialog" aria-modal="true" aria-label={t.fsGateTitle}>
          <div className="card card-framed max-w-sm p-7 text-center">
            <IconTile size="lg" tone="gilt" className="mx-auto mb-4"><Maximize className="h-6 w-6" aria-hidden /></IconTile>
            <h2>{t.fsGateTitle}</h2><p className="mt-1 text-sm text-muted">{t.fsGateBody}</p>
            <div className="mt-5 flex flex-col gap-2"><Button size="lg" onClick={() => void fs.enter()}>{t.fsReturn}</Button><Button variant="ghost" onClick={onEnd}>{t.endInterview}</Button></div>
          </div>
        </div>
      )}
      {offline && <div role="alert" className="col-span-full flex items-center gap-2 rounded-xl border-l-[3px] border-warning bg-warning-soft p-3 text-sm text-warning"><WifiOff className="h-4 w-4 shrink-0" aria-hidden />{t.offline}</div>}
      <aside className="lg:sticky lg:top-6 lg:h-fit">
        {!aptitude && (
          <div className="card p-4 lg:p-5">
            <div className="lg:hidden"><Interviewer state={ariaState} compact /></div>
            <div className="hidden lg:block"><Interviewer state={ariaState} /></div>
            <Button variant="secondary" size="sm" className="mt-4 w-full" icon={<RotateCcw className="h-4 w-4" />} disabled={evaluating} onClick={() => { stopTts.current(); setSpeaking(true); stopTts.current = speak(current.text, () => setSpeaking(false)); }}>{t.replay}</Button>
          </div>
        )}
        {aptitude && <Palette qs={qs} currentId={current.id} />}
      </aside>

      <section className="card flex flex-col gap-5 p-5 sm:p-6" aria-labelledby="q-title">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">{t.question(qNumber, round.total)}</Badge><Badge>{roundName(round.type, s.session.roleCategory)}</Badge><Badge>{S.interview.difficulty[s.session.difficulty as 'beginner']}</Badge>
          {!aptitude && <span className="text-xs text-muted">{t.range(round.minQuestions, round.maxQuestions)}</span>}
          {current.category && <span className="eyebrow">· {current.category}</span>}
          <div className="ml-auto"><TimerRing remaining={timer ? remaining : total} total={total} /></div>
        </div>
        <p className="sr-only" role="status" aria-live="assertive">{announce}</p>

        <h1 id="q-title" className="break-words font-serif text-lg leading-relaxed tracking-normal sm:text-xl">{current.text}</h1>
        {current.isFallback && <p className="text-xs text-muted">{t.fallbackNote}</p>}
        {note && <InlineNotice tone="warning">{note}</InlineNotice>}

        {evaluating ? (
          <div className="py-8 text-center" role="status"><div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-gilt-soft border-t-gilt" /><p className="text-sm text-muted">{t.evaluating}</p></div>
        ) : aptitude ? (
          <fieldset disabled={timedOut}>
            <legend className="eyebrow mb-2.5">{t.chooseOption}</legend>
            <div className="space-y-2" role="radiogroup">
              {current.options?.map((o, i) => (
                <button key={i} type="button" role="radio" aria-checked={index === i} aria-label={`${t.optionLabel(letter(i))}: ${o}`} onClick={() => setIndex(i)}
                  className={cx('option flex w-full items-start gap-3 p-3 text-left', index === i && 'option-selected')}>
                  <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', index === i ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>{letter(i)}</span><span className="min-w-0 break-words pt-0.5">{o}</span>
                </button>))}
            </div>
          </fieldset>
        ) : (
          <AnswerArea text={text} setText={setText} mode={mode} setMode={setMode} disabled={timedOut} onFirstInput={firstInput} />
        )}

        {!evaluating && <div className="sticky bottom-16 -mx-1 flex items-center justify-end gap-2 bg-surface/90 py-1 backdrop-blur sm:static sm:bg-transparent">
          {!aptitude && <Button variant="ghost" onClick={() => { setText(''); }} disabled={!text || timedOut}>{t.clear}</Button>}
          <Button size="lg" onClick={submit} disabled={timedOut || (aptitude && index === null)}>{t.submit}</Button>
        </div>}
      </section>

      <ConfirmDialog open={emptyConfirm} title={t.submitEmptyTitle} message={t.submitEmptyBody} confirmLabel={t.submitEmptyYes} onClose={() => setEmptyConfirm(false)} onConfirm={() => { setEmptyConfirm(false); void doSubmit({ text: '', inputMode: mode }); }} />
    </div>
  );
}

function Palette({ qs, currentId }: { qs: IQuestion[]; currentId: string }) {
  return (
    <div className="card mt-4 p-4">
      <h2 className="eyebrow mb-2 font-sans">{t.palette}</h2>
      <ol className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">{qs.map((x) => {
        const done = x.status === 'answered' || x.status === 'timed_out' || x.status === 'skipped';
        const cur = x.id === currentId;
        return <li key={x.id}><span aria-current={cur ? 'step' : undefined} aria-label={`${x.orderNo}: ${cur ? t.current : done ? t.answered : t.unanswered}`}
          className={cx('flex h-8 items-center justify-center rounded-lg text-xs font-semibold', cur ? 'bg-primary text-primary-fg ring-1 ring-gilt ring-offset-1 ring-offset-surface' : done ? 'bg-success-soft text-success' : 'bg-surface-2 text-muted')}>{x.orderNo}</span></li>;
      })}</ol>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary ring-1 ring-gilt" />{t.current}</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-success" />{t.answered}</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-surface-2" />{t.unanswered}</span></div>
    </div>
  );
}

/* ------------------------------------------------------------------------- text and voice answers */

function AnswerArea({ text, setText, mode, setMode, disabled, onFirstInput }: { text: string; setText: (s: string) => void; mode: 'text' | 'voice'; setMode: (m: 'text' | 'voice') => void; disabled: boolean; onFirstInput: () => void }) {
  const [recording, setRecording] = useState(false);
  const [interim, setInterim] = useState('');
  const [msg, setMsg] = useState('');
  const [level, setLevel] = useState(0);
  const [privacy, setPrivacy] = useState(false);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const stopLevel = useRef<null | (() => void)>(null);
  const wanted = useRef(false);
  const heard = useRef(false);
  const textRef = useRef(text); textRef.current = text;
  const supported = useMemo(() => speechSupported(), []);

  const halt = useCallback(() => { wanted.current = false; rec.current?.abort(); rec.current = null; stopLevel.current?.(); stopLevel.current = null; setRecording(false); setInterim(''); }, []);
  useEffect(() => halt, [halt]);
  useEffect(() => { if (disabled) halt(); }, [disabled, halt]);

  const toText = (m: string) => { halt(); setMode('text'); setMsg(m); };
  const start = async () => {
    const Ctor = getRecognition();
    if (!Ctor || !supported) return toText(S.interview.micUnsupported);
    onFirstInput(); setMsg(''); heard.current = false;
    try { stopLevel.current = await watchMicLevel(setLevel); } catch { return toText(S.interview.micDenied); }
    const r = new Ctor(); r.lang = 'en-IN'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
      let fin = ''; let inter = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!; const alt = res[0]!;
        if (res.isFinal) { if (alt.confidence !== undefined && alt.confidence > 0 && alt.confidence < 0.25) continue; fin += alt.transcript; } else inter += alt.transcript;
      }
      if (fin.trim()) { heard.current = true; setText(`${textRef.current}${textRef.current && !/\s$/.test(textRef.current) ? ' ' : ''}${fin.trim()}`.slice(0, MAX_CHARS)); }
      setInterim(inter);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toText(S.interview.micDenied);
      else if (e.error === 'no-speech') setMsg(t.notClear);
    };
    r.onend = () => { stopLevel.current?.(); stopLevel.current = null; setRecording(false); setInterim(''); if (wanted.current) { wanted.current = false; setMsg(heard.current ? t.recordingStopped : t.notClear); } };
    rec.current = r; wanted.current = true; setRecording(true);
    try { r.start(); } catch { toText(S.interview.micUnsupported); }
  };
  const stop = () => { const had = heard.current; wanted.current = false; rec.current?.stop(); setRecording(false); stopLevel.current?.(); stopLevel.current = null; setInterim(''); if (!had && !textRef.current.trim()) setMsg(t.notClear); };

  const chooseMode = (m: 'text' | 'voice') => {
    if (m === mode) return;
    if (m === 'voice') { if (!supported) return toText(S.interview.micUnsupported); if (!flag(PRIVACY_KEY)) { setPrivacy(true); return; } }
    halt(); setMsg(''); setMode(m);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="answer" className="eyebrow">{t.answerLabel}</label>
        <div role="radiogroup" aria-label={t.modeLabel} className="inline-flex gap-1.5">
          {(['text', 'voice'] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => chooseMode(m)} className={cx('option rounded-lg px-3 py-1.5 text-xs', mode === m ? 'option-selected' : 'text-muted')}>{m === 'text' ? t.text : t.voice}</button>)}
        </div>
      </div>
      <textarea id="answer" value={text} rows={7} maxLength={MAX_CHARS} disabled={disabled} placeholder={t.answerPlaceholder}
        onChange={(e) => { setText(e.target.value); onFirstInput(); }} onFocus={onFirstInput}
        className="input-base block resize-y leading-relaxed" />
      <div className="flex items-center justify-between gap-2 text-xs text-muted"><span>{mode === 'voice' ? t.transcriptNote : ''}</span><span className="shrink-0 tabular-nums">{text.length}/{MAX_CHARS}</span></div>
      {mode === 'voice' && (
        <div className="flex flex-wrap items-center gap-3">
          {recording ? <Button variant="danger" icon={<Square className="h-4 w-4" />} onClick={stop}>{t.stopRecord}</Button> : <Button variant="secondary" icon={<Mic className="h-4 w-4" />} disabled={disabled} onClick={start}>{t.record}</Button>}
          {recording && <div className="flex items-center gap-2 text-sm" role="status"><span className="h-2 w-24 overflow-hidden rounded-full bg-surface-2" aria-hidden><span className="block h-full rounded-full bg-gilt transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} /></span>{t.recording}</div>}
          {interim && <span className="text-sm italic text-muted">{interim}</span>}
        </div>
      )}
      {msg && <InlineNotice tone="warning">{msg}</InlineNotice>}
      <Modal open={privacy} onClose={() => setPrivacy(false)} title={S.interview.voicePrivacyTitle}>
        <p className="text-sm">{S.interview.voicePrivacy}</p>
        <div className="mt-4 text-right"><Button onClick={() => { setFlag(PRIVACY_KEY); setPrivacy(false); halt(); setMsg(''); setMode('voice'); }}>{S.interview.voicePrivacyOk}</Button></div>
      </Modal>
    </div>
  );
}
