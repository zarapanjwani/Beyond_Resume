import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, m, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { Briefcase, Check, Compass, FileText, Mic, ScanSearch, Sparkles, Star, Trophy } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

/**
 * "How it works" as a winding level path. Each step is a raised coin that pops in when it
 * scrolls into view; the gold trail fills as you scroll and lights the coins it reaches.
 * The progress shown is your reading progress through the path, nothing more.
 */

const ICONS = { resume: FileText, match: ScanSearch, roadmap: Compass, interview: Mic, offer: Briefcase } as const;
/** Horizontal position of each coin, as a share of the width. Narrow screens keep coins left, cards right. */
const X_NARROW = [0.17, 0.27, 0.15, 0.27, 0.18];
const X_WIDE = [0.3, 0.66, 0.36, 0.7, 0.48];

function trail(xs: number[], w: number, row: number) {
  const pts = xs.map((x, i) => [x * w, (i + 0.5) * row] as const);
  return pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = pts[i - 1];
    return `${d} C ${px} ${py + row * 0.55}, ${x} ${y - row * 0.55}, ${x} ${y}`;
  }, '');
}

export function GamePath() {
  const t = S.landing;
  const steps = t.journey;
  const n = steps.length;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const wide = w >= 640;
  const row = wide ? 180 : 184;
  const xs = (wide ? X_WIDE : X_NARROW).slice(0, n);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 70%', 'end 70%'] });
  const fill = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.4 });
  const [reached, setReached] = useState(reduce ? n : 0);
  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    if (reduce) return;
    const r = steps.filter((_, i) => v >= (i + 0.35) / n).length;
    setReached((old) => Math.max(old, r));
  });
  const shown = reduce ? n : reached;

  return (
    <div>
      {/* the score bar of the path */}
      <div className="sticky top-[4.5rem] z-10 mx-auto mt-10 flex max-w-md items-center gap-3 rounded-full border border-border bg-surface/90 px-4 py-2 shadow-card backdrop-blur-md">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gilt text-[rgb(20_24_20)]"><Star className="h-3.5 w-3.5 fill-current" aria-hidden /></span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={t.pathXp} aria-valuemin={0} aria-valuemax={n} aria-valuenow={shown}>
          <m.div className="h-full origin-left rounded-full bg-[linear-gradient(90deg,rgb(var(--gilt)),rgb(var(--gilt-ink)))]" initial={false} animate={{ scaleX: shown / n }} transition={{ type: 'spring', stiffness: 120, damping: 16 }} />
        </div>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">{t.pathOf(shown, n)}</span>
      </div>

      <div ref={ref} className="relative mx-auto mt-8 max-w-4xl" style={{ height: n * row }}>
        {w > 0 && (
          <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={w} height={n * row} viewBox={`0 0 ${w} ${n * row}`}>
            <path d={trail(xs, w, row)} fill="none" stroke="rgb(var(--surface-2))" strokeWidth={wide ? 22 : 18} strokeLinecap="round" />
            <path d={trail(xs, w, row)} fill="none" stroke="rgb(var(--border))" strokeWidth="2" strokeDasharray="2 12" strokeLinecap="round" />
            <m.path d={trail(xs, w, row)} fill="none" stroke="rgb(var(--gilt))" strokeWidth={wide ? 10 : 8} strokeLinecap="round" style={reduce ? undefined : { pathLength: fill }} />
          </svg>
        )}

        <ol className="relative h-full">
          {steps.map((s, i) => {
            const Icon = i === n - 1 ? Trophy : ICONS[s.key as keyof typeof ICONS] ?? Star;
            const on = i < shown;
            const current = i === shown - 1;
            const x = xs[i] * 100;
            const right = !wide || x < 50;
            const big = i === n - 1;
            return (
              <li key={s.key} className="absolute inset-x-0" style={{ top: i * row, height: row }}>
                {/* the coin */}
                <m.div className="absolute top-1/2" style={{ left: `${x}%`, originX: 0, originY: 0 }}
                  initial={reduce ? false : { scale: 0.2, opacity: 0, y: 30 }} whileInView={{ scale: 1, opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.6 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 14, mass: 0.8 }}>
                  <div className={cx('relative -translate-x-1/2 -translate-y-1/2', big ? 'h-[5.25rem] w-[5.25rem] sm:h-24 sm:w-24' : 'h-16 w-16 sm:h-[4.75rem] sm:w-[4.75rem]')} aria-hidden>
                    {current && !reduce && <span className="absolute -inset-2 animate-pulse-ring rounded-full border-2 border-gilt" />}
                    <span className={cx('absolute inset-0 translate-y-[6px] rounded-full transition-colors duration-500', on ? 'bg-gilt-ink' : 'bg-border')} />
                    <m.span className={cx('absolute inset-0 flex items-center justify-center rounded-full border-2 transition-colors duration-500',
                      on ? 'border-gilt bg-gilt text-[rgb(20_24_20)]' : 'border-border bg-surface text-muted')}
                      animate={on && !reduce ? { y: [0, -7, 0] } : { y: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
                      <span className="absolute inset-[5px] rounded-full bg-[radial-gradient(circle_at_35%_25%,rgb(255_255_255/0.55),transparent_55%)]" />
                      <Icon className={cx('relative', big ? 'h-8 w-8' : 'h-6 w-6')} />
                      {on && !big && <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg bg-success text-success-fg"><Check className="h-3 w-3" strokeWidth={3} /></span>}
                    </m.span>
                    {/* little sparks when a step is reached */}
                    <AnimatePresence>
                      {on && !reduce && [0, 1, 2].map((k) => (
                        <m.span key={k} className="absolute left-1/2 top-1/2 text-gilt" initial={{ opacity: 0, scale: 0.3, x: '-50%', y: '-50%' }}
                          animate={{ opacity: [0, 1, 0], scale: [0.3, 1, 0.6], x: ['-50%', `${-50 + (k - 1) * 120}%`], y: ['-50%', `${-170 - (k % 2) * 40}%`] }}
                          transition={{ duration: 0.9, delay: k * 0.06, ease: 'easeOut' }}>
                          <Sparkles className="h-4 w-4" />
                        </m.span>
                      ))}
                    </AnimatePresence>
                  </div>
                </m.div>

                {/* the card beside the coin */}
                <div className={cx('absolute top-1/2 -translate-y-1/2', right ? 'text-left' : 'text-right')}
                  style={right ? { left: `calc(${x}% + ${wide ? 4.25 : 3}rem)`, right: 0, maxWidth: wide ? '22rem' : undefined } : { right: `calc(${100 - x}% + 4.25rem)`, width: '22rem', maxWidth: '45%' }}>
                <m.div initial={reduce ? false : { opacity: 0, x: right ? 24 : -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.6 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 20, delay: 0.12 }}>
                  <div className={cx('flex flex-wrap items-center gap-2', !right && 'justify-end')}>
                    <span className="text-xs font-semibold text-gilt-ink">{t.pathStep(i + 1)}</span>
                    <span className={cx('chip transition-colors duration-500', on ? 'border-gilt/60 bg-gilt-soft text-gilt-ink' : 'text-muted')}>
                      <Star className={cx('h-3 w-3', on && 'fill-current')} aria-hidden />{t.pathBadges[i]}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-[1.45rem] font-normal leading-tight sm:text-[1.7rem]">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted sm:text-[0.95rem]">{s.body}</p>
                </m.div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="mt-6 text-center text-sm text-muted" aria-live="polite">{shown === n ? t.pathDone : ''}</p>
    </div>
  );
}
