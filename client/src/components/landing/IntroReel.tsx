import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, m, useInView, useMotionValue, useReducedMotion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { S } from '@/content/strings';
import { InterviewVignette, JobsVignette, ResumeVignette, RoadmapVignette, ScoreVignette } from './Vignettes';

/**
 * The intro "film": five flashcards on a 3D stage that play through what the app does.
 * Built from transforms only (no video file), pauses off screen, in a hidden tab and on demand,
 * and becomes a plain row of still cards for people who prefer reduced motion.
 */

const SCENE_MS = 4200;
const EASE = [0.22, 0.8, 0.24, 1] as const;
const CARDS = { resume: ResumeVignette, score: ScoreVignette, roadmap: RoadmapVignette, interview: InterviewVignette, jobs: JobsVignette } as const;

/** Where a card sits on the stage, by its distance from the card in front. */
function place(d: number) {
  const a = Math.abs(d);
  if (a === 0) return { x: '0%', z: 0, rotateY: 0, scale: 1, opacity: 1 };
  if (a === 1) return { x: `${d * 58}%`, z: -220, rotateY: -d * 38, scale: 0.86, opacity: 0.55 };
  return { x: `${d * 92}%`, z: -420, rotateY: -d * 52, scale: 0.74, opacity: 0 };
}

/** A card with real thickness: two gilt-edged sheets behind it show when the card turns. */
function DepthCard({ k, active, playing }: { k: keyof typeof CARDS; active: boolean; playing: boolean }) {
  const V = CARDS[k];
  return (
    <div className="relative w-[16.5rem] sm:w-[19rem]" style={{ transformStyle: 'preserve-3d' }}>
      <div aria-hidden className="absolute inset-0 rounded-2xl border border-gilt/50 bg-surface-2" style={{ transform: 'translateZ(-10px)' }} />
      <div aria-hidden className="absolute inset-0 rounded-2xl border border-gilt/30 bg-surface-2/70" style={{ transform: 'translateZ(-20px)' }} />
      <div className="relative overflow-hidden rounded-2xl ring-1 ring-gilt/40">
        <V />
        {/* light sheen that crosses the card as it arrives */}
        {active && playing && (
          <m.span key={k} aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[rgb(var(--gilt)/0.28)] to-transparent"
            initial={{ x: '0%' }} animate={{ x: '420%' }} transition={{ duration: 1.3, delay: 0.35, ease: 'easeInOut' }} />
        )}
      </div>
    </div>
  );
}

export function IntroReel() {
  const t = S.landing.reel;
  const n = t.scenes.length;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.35 });
  const [idx, setIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const progress = useMotionValue(0);
  const playing = !userPaused && inView && !tabHidden && !reduce;

  useEffect(() => {
    const on = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  // Fill the current segment; when it is full, move to the next card. Pausing keeps the fill where it is.
  useEffect(() => {
    if (!playing) return undefined;
    const left = 1 - progress.get();
    const ctl = animate(progress, 1, { duration: (left * SCENE_MS) / 1000, ease: 'linear', onComplete: () => { progress.set(0); setIdx((i) => (i + 1) % n); } });
    return () => ctl.stop();
  }, [playing, idx, n, progress]);

  const go = (i: number) => { progress.set(0); setIdx(i); };
  const scene = t.scenes[idx];

  if (reduce) {
    return (
      <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label={t.label}>
        {t.scenes.map((s, i) => {
          const V = CARDS[s.key];
          return (
            <li key={s.key}>
              <p className="font-display text-lg text-gilt-ink">{i + 1}. {s.title}</p>
              <p className="mb-3 mt-1 text-sm text-muted">{s.body}</p>
              <V />
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div ref={ref} className="relative mt-10 overflow-hidden rounded-3xl bg-sidebar text-sidebar-fg shadow-pop" role="group" aria-roledescription="carousel" aria-label={t.label}>
      <div aria-hidden className="pointer-events-none absolute inset-3 rounded-[1.25rem] border border-gilt/35" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_70%_45%,rgb(var(--gilt)/0.22),transparent_70%)]" />
      <div className="relative grid items-center gap-2 p-6 sm:p-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-6">
        {/* caption: what this card shows */}
        <div className="order-2 lg:order-1">
          <div className="min-h-[9.5rem] sm:min-h-[8.5rem]" aria-live={playing ? 'off' : 'polite'}>
            <AnimatePresence mode="wait" initial={false}>
              <m.div key={scene.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }}>
                <p className="font-display text-5xl leading-none text-gilt" aria-hidden>{idx + 1}<span className="text-2xl text-sidebar-muted">/{n}</span></p>
                <h3 className="mt-3 font-display text-[1.7rem] font-normal leading-tight text-sidebar-fg">{scene.title}</h3>
                <p className="mt-2 max-w-sm text-sidebar-muted">{scene.body}</p>
              </m.div>
            </AnimatePresence>
          </div>
          {/* controls: play or pause, and one segment per card */}
          <div className="mt-6 flex items-center gap-4">
            <button type="button" onClick={() => setUserPaused((p) => !p)} aria-label={userPaused ? t.play : t.pause}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gilt/60 text-gilt transition hover:bg-gilt hover:text-[rgb(20_24_20)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gilt focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar">
              {userPaused ? <Play className="h-4 w-4 translate-x-px" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
            </button>
            <div className="flex flex-1 gap-1.5">
              {t.scenes.map((s, k) => (
                <button key={s.key} type="button" onClick={() => go(k)} aria-label={t.goTo(k + 1, s.title)} aria-current={k === idx ? 'step' : undefined}
                  className="group flex h-11 flex-1 items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gilt">
                  <span className="relative block h-1 w-full overflow-hidden rounded-full bg-sidebar-fg/20 transition group-hover:bg-sidebar-fg/35">
                    <m.span className="absolute inset-0 origin-left rounded-full bg-gilt" style={{ scaleX: k === idx ? progress : k < idx ? 1 : 0 }} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* the stage */}
        <div className="relative order-1 h-[22rem] sm:h-[25rem] lg:order-2" style={{ perspective: 1300 }} aria-hidden>
          <m.div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}
            animate={playing ? { rotateX: [7, 3, 7], rotateY: [-5, 5, -5] } : { rotateX: 5, rotateY: 0 }}
            transition={playing ? { duration: 14, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.8 }}>
            {t.scenes.map((s, k) => {
              let d = k - idx;
              if (d > n / 2) d -= n;
              if (d < -n / 2) d += n;
              const p = place(d);
              return (
                <div key={s.key} className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ transformStyle: 'preserve-3d' }}>
                  <m.div style={{ transformStyle: 'preserve-3d', zIndex: 10 - Math.abs(d) }} initial={false}
                    animate={{ x: p.x, z: p.z, rotateY: p.rotateY, scale: p.scale, opacity: p.opacity }}
                    transition={{ type: 'spring', stiffness: 90, damping: 18, mass: 0.9 }}>
                    <DepthCard k={s.key} active={d === 0} playing={playing} />
                  </m.div>
                </div>
              );
            })}
          </m.div>
          {/* floor shadow */}
          <div className="pointer-events-none absolute inset-x-[22%] bottom-1 h-8 rounded-[50%] bg-[rgb(0_0_0/0.45)] blur-xl" />
        </div>
      </div>
    </div>
  );
}
