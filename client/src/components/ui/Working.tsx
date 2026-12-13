import { useEffect, useState } from 'react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

/**
 * The waiting screen for a long job.
 *
 * The steps are the real stages the server runs, in order, but the server
 * sends one response at the end, so we cannot know which stage it is on. The
 * current stage is therefore an estimate from the elapsed time: nothing is
 * ticked off as finished and no percentage is claimed.
 */
export function Working({ title, note, steps, secondsEach = 6 }: { title: string; note?: string; steps: readonly string[]; secondsEach?: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const at = Math.min(Math.floor(elapsed / secondsEach), steps.length - 1);

  return (
    <div className="card card-framed mx-auto max-w-lg animate-fade-in px-6 py-10 text-center" role="status" aria-live="polite">
      {/* Three pages being written, drawn line by line */}
      <svg viewBox="0 0 120 72" className="mx-auto h-16 w-28" aria-hidden>
        <rect x="18" y="10" width="44" height="56" rx="3" fill="rgb(var(--surface-2))" stroke="rgb(var(--border))" transform="rotate(-6 40 38)" />
        <rect x="58" y="10" width="44" height="56" rx="3" fill="rgb(var(--surface-2))" stroke="rgb(var(--border))" transform="rotate(6 80 38)" />
        <rect x="38" y="6" width="44" height="60" rx="3" fill="rgb(var(--surface))" stroke="rgb(var(--gilt))" />
        {[16, 24, 32, 40, 48].map((y, i) => (
          <rect key={y} x="45" y={y} height="2.4" rx="1.2" width={i === 0 ? 20 : 30 - (i % 2) * 8} fill={i === 0 ? 'rgb(var(--primary))' : 'rgb(var(--muted))'} opacity={i === 0 ? 0.9 : 0.35}>
            <animate attributeName="width" values={`0;${i === 0 ? 20 : 30 - (i % 2) * 8};${i === 0 ? 20 : 30 - (i % 2) * 8}`} dur="2.4s" begin={`${i * 0.25}s`} repeatCount="indefinite" />
          </rect>
        ))}
      </svg>
      <h2 className="mt-5">{title}</h2>
      {note && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{note}</p>}

      <ol className="mx-auto mt-7 max-w-sm space-y-3 text-left">
        {steps.map((s, i) => (
          <li key={s} className={cx('flex items-center gap-3 text-sm transition-opacity duration-500', i === at ? 'opacity-100' : i < at ? 'opacity-50' : 'opacity-30')}>
            <span className={cx('relative flex h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]', i <= at ? 'bg-gilt' : 'bg-border')}>
              {i === at && <span className="absolute inset-0 animate-ping rounded-[2px] bg-gilt opacity-60" aria-hidden />}
            </span>
            <span className={i === at ? 'font-semibold' : ''}>{s}</span>
          </li>
        ))}
      </ol>

      <div className="mx-auto mt-7 h-[3px] w-40 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className="h-full w-1/3 animate-[shimmer_1.4s_linear_infinite] rounded-full bg-gilt" />
      </div>
      <p className="mt-3 text-xs tabular-nums text-muted">{S.common.workingElapsed(elapsed)}</p>
    </div>
  );
}
