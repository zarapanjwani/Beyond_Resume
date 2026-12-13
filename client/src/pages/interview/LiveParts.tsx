import { useEffect, useRef, useState } from 'react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

const t = S.interview.live;

export function TimerRing({ remaining, total, size = 96 }: { remaining: number; total: number; size?: number }) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const warn = remaining <= 10;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={t.seconds(Math.max(0, Math.ceil(remaining)))}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="6" className="stroke-gilt-soft" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          className={cx('transition-[stroke-dashoffset] duration-300 ease-linear', warn ? 'stroke-danger' : 'stroke-gilt')} />
      </svg>
      <div className={cx('absolute inset-0 flex flex-col items-center justify-center', warn && remaining > 0 && 'motion-safe:animate-pulse')}>
        <span className={cx('stat-num text-[1.75rem]', warn ? 'text-danger' : 'text-fg')}>{Math.max(0, Math.ceil(remaining))}</span>
        <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">sec</span>
      </div>
    </div>
  );
}

export type AriaState = 'speaking' | 'listening' | 'thinking' | 'waiting';

/** Interviewer panel: Aria, the one (female) interviewer, from /interviewer/interviewer.mp4. The SVG avatar is only a fallback if the video cannot load. */
export function Interviewer({ state, compact }: { state: AriaState; compact?: boolean }) {
  const [videoOk, setVideoOk] = useState(true);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current; if (!v) return;
    // Lips move only while Aria is actually speaking. When the user answers (mic or typing), the video stops
    // on its first, closed-mouth frame. Speed matches her voice (see SPEECH_RATE in micCheck.ts).
    if (state === 'speaking') { v.playbackRate = 1.25; void v.play().catch(() => undefined); }
    else { v.pause(); v.currentTime = 0; }
  }, [state, videoOk]);
  const label = { speaking: t.speaking, listening: t.listening, thinking: t.thinking, waiting: t.waiting }[state];
  return (
    <div className={cx('flex items-center gap-4', compact ? 'flex-row' : 'flex-col')}>
      <div className={cx('relative overflow-hidden rounded-3xl bg-primary-soft ring-1 ring-inset ring-gilt/30', compact ? 'h-16 w-16' : 'aspect-square w-full max-w-[16rem]')}>
        {videoOk ? (
          <video ref={ref} src="/interviewer/interviewer.mp4" muted loop playsInline preload="auto" onError={() => setVideoOk(false)} className="h-full w-full object-cover" aria-hidden />
        ) : (
          <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden>
            <circle cx="60" cy="46" r="22" className="fill-primary" opacity="0.9" />
            <path d="M20 112c3-26 20-38 40-38s37 12 40 38z" className="fill-primary" opacity="0.9" />
            <circle cx="52" cy="44" r="2.6" className="fill-primary-fg" /><circle cx="68" cy="44" r="2.6" className="fill-primary-fg" />
            <ellipse cx="60" cy="55" rx={state === 'speaking' ? 6 : 5} ry={state === 'speaking' ? 3.5 : 1.4} className={cx('fill-primary-fg', state === 'speaking' && 'motion-safe:animate-pulse')} />
          </svg>
        )}
        {state === 'speaking' && <span className="absolute inset-0 rounded-3xl ring-4 ring-inset ring-gilt/50 motion-safe:animate-pulse" aria-hidden />}
      </div>
      <div className={compact ? '' : 'text-center'}>
        <div className="font-serif text-lg leading-tight">{S.interview.interviewer}</div>
        <div className="flex items-center gap-1.5 text-xs text-muted" role="status"><span className={cx('h-2 w-2 rounded-full', state === 'speaking' ? 'bg-gilt' : state === 'listening' ? 'bg-success' : 'bg-muted')} aria-hidden />{label}</div>
        {!compact && state === 'speaking' && <div className="mt-2 flex h-4 items-end justify-center gap-1" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <span key={i} className="w-1 rounded-full bg-gilt motion-safe:animate-pulse" style={{ height: `${40 + ((i * 37) % 60)}%`, animationDelay: `${i * 120}ms` }} />)}</div>}
      </div>
    </div>
  );
}
