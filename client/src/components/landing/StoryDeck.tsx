import { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { S } from '@/content/strings';
import { Photo, useRotation, type PhotoName } from '@/components/media/Photo';
import { cx } from '@/utils/format';

const MS = 5600;
type Scene = (typeof S.landing.deck)[number];
const PHOTOS: Record<Scene['key'], PhotoName> = { resume: 'resume', match: 'review', practise: 'interview', offer: 'offer' };

/** The small product card that floats over each photo: an excerpt of the real screen for that step. */
function SceneChip({ scene }: { scene: Scene }) {
  const base = 'w-[15.5rem] rounded-2xl border border-border bg-surface/95 p-4 text-fg shadow-pop backdrop-blur-sm';
  switch (scene.key) {
    case 'resume':
      return (
        <div className={base}>
          <p className="eyebrow">{scene.chipLabel}</p>
          <p className="mt-1 font-display text-xl">{scene.chipValue}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{['React', 'SQL', 'Python', 'Git'].map((s) => <span key={s} className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">{s}</span>)}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">+9</span></div>
        </div>
      );
    case 'match':
      return (
        <div className={base}>
          <div className="flex items-baseline justify-between"><p className="eyebrow">{scene.chipLabel}</p><span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">Strong</span></div>
          <p className="mt-1 stat-num text-4xl">82<span className="text-lg text-muted">%</span></p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><m.div className="h-full rounded-full bg-success" initial={{ scaleX: 0 }} animate={{ scaleX: 0.82 }} transition={{ duration: 1.1, delay: 0.3 }} style={{ originX: 0 }} /></div>
          <p className="mt-2 text-xs text-muted">{scene.chipValue}</p>
        </div>
      );
    case 'practise':
      return (
        <div className={base}>
          <p className="eyebrow">{scene.chipLabel}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {[['Aptitude', 78], ['Technical', 71], ['HR', 84]].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-surface-2 px-1 py-2"><div className="stat-num text-xl">{v}</div><div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">{k}</div></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{scene.chipValue}</p>
        </div>
      );
    case 'offer':
      return (
        <div className={cx(base, 'flex items-center gap-4')}>
          <svg viewBox="0 0 44 44" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden>
            <circle cx="22" cy="22" r="18" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="5" />
            <m.circle cx="22" cy="22" r="18" fill="none" stroke="rgb(var(--gilt))" strokeWidth="5" strokeLinecap="round" strokeDasharray="113.1"
              initial={{ strokeDashoffset: 113.1 }} animate={{ strokeDashoffset: 113.1 * 0.14 }} transition={{ duration: 1.2, delay: 0.3 }} />
          </svg>
          <div><p className="eyebrow">{scene.chipLabel}</p><p className="stat-num mt-1 text-3xl">86<span className="text-base text-muted"> / 100</span></p><p className="text-xs text-muted">{scene.chipValue}</p></div>
        </div>
      );
  }
}

/**
 * Hero visual: a deck of photo cards. The top card holds a slowly zooming photo; every few seconds it is
 * flicked aside like a flashcard and the next card rises from the deck. Hover or focus pauses it.
 */
export function StoryDeck({ className }: { className?: string }) {
  const scenes = S.landing.deck;
  const [paused, setPaused] = useState(false);
  const [i, setI, animated] = useRotation(scenes.length, MS, paused);
  const scene = scenes[i]!;
  const next = scenes[(i + 1) % scenes.length]!;
  const after = scenes[(i + 2) % scenes.length]!;

  return (
    <div className={cx('relative', className)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative mx-auto aspect-[4/4.4] w-full max-w-[30rem]">
        {/* the deck: the next two photos peek out behind, fanned */}
        {[after, next].map((s, k) => (
          <m.div key={`${s.key}-${k}`} aria-hidden className="absolute inset-0 overflow-hidden rounded-[1.75rem] border border-border bg-surface-2 shadow-lift"
            initial={false} animate={{ rotate: k === 0 ? 7 : 3.5, x: k === 0 ? 30 : 15, y: k === 0 ? 6 : 3, scale: k === 0 ? 0.9 : 0.95 }} transition={{ duration: 0.8, ease: [0.22, 0.8, 0.24, 1] }}>
            <Photo name={PHOTOS[s.key]} alt="" sizes="30rem" className="opacity-80 saturate-[0.85]" />
          </m.div>
        ))}

        {/* the top card */}
        <AnimatePresence initial={false} mode="popLayout">
          <m.figure key={scene.key} className="absolute inset-0 overflow-hidden rounded-[1.75rem] border border-border bg-surface-2 shadow-pop"
            initial={{ rotate: 3.5, x: 15, y: 3, scale: 0.95, opacity: 0.6 }}
            animate={{ rotate: 0, x: 0, y: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -14, x: '-70%', y: 30, opacity: 0, transition: { duration: 0.65, ease: [0.55, 0, 0.75, 0.2] } }}
            transition={{ duration: 0.8, ease: [0.22, 0.8, 0.24, 1] }}>
            <m.div className="h-full w-full" initial={{ scale: 1.16 }} animate={{ scale: animated ? 1.02 : 1.06 }} transition={{ duration: MS / 1000 + 1, ease: 'linear' }}>
              <Photo name={PHOTOS[scene.key]} alt={scene.alt} sizes="(min-width: 1024px) 30rem, 90vw" eager={i === 0} />
            </m.div>
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[rgb(8_16_14/0.82)] via-[rgb(8_16_14/0.15)] to-transparent" />
            <figcaption className="absolute inset-x-0 bottom-0 p-6 text-[rgb(247_247_244)]">
              <p className="text-2xs font-semibold uppercase tracking-[0.18em] text-[rgb(226_196_126)]">{String(i + 1).padStart(2, '0')} · {scene.label}</p>
              <p className="mt-1.5 max-w-xs font-display text-[1.6rem] leading-tight">{scene.title}</p>
            </figcaption>
          </m.figure>
        </AnimatePresence>

        {/* the floating product card for this step */}
        <div className="pointer-events-none absolute -left-4 top-8 z-10 hidden sm:block lg:-left-14">
          <AnimatePresence mode="wait">
            <m.div key={scene.key} initial={{ opacity: 0, y: 14, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: -2 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, delay: 0.25 }}>
              <SceneChip scene={scene} />
            </m.div>
          </AnimatePresence>
        </div>
      </div>

      {/* step tabs with a filling progress rule */}
      <div className="mx-auto mt-8 grid max-w-[30rem] grid-cols-4 gap-2" role="tablist" aria-label={S.landing.deckLabel}>
        {scenes.map((s, k) => (
          <button key={s.key} type="button" role="tab" aria-selected={k === i} onClick={() => setI(k)}
            className={cx('group text-left text-xs font-semibold transition-colors', k === i ? 'text-fg' : 'text-muted hover:text-fg')}>
            <span className="relative block h-[3px] overflow-hidden rounded-full bg-border">
              {k === i && <span key={`${i}-${paused}`} className={cx('absolute inset-y-0 left-0 rounded-full bg-gilt', animated && !paused ? 'animate-[deck-fill_linear_forwards]' : 'w-full')} style={animated && !paused ? { animationDuration: `${MS}ms` } : undefined} />}
              {k < i && <span className="absolute inset-0 rounded-full bg-gilt/50" />}
            </span>
            <span className="mt-2 block">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
