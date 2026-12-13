import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { m, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Mic, Route, RotateCw, SearchX } from 'lucide-react';
import { S } from '@/content/strings';
import { Seal } from '@/components/ui';
import { cx } from '@/utils/format';

/**
 * The three "questions nobody answers" as heavy, gilt-edged flashcards.
 * Each card is a real button: click, Enter or Space flips it, the face you cannot see is
 * hidden from screen readers, and the tilt follows a mouse only (never touch or reduced motion).
 */

const ICONS = [SearchX, Route, Mic];
const SPRING = { stiffness: 160, damping: 18, mass: 0.6 };

function QuestionCard({ q, a, i }: { q: string; a: string; i: number }) {
  const t = S.landing;
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const tiltX = useSpring(useTransform(py, [0, 1], [9, -9]), SPRING);
  const tiltY = useSpring(useTransform(px, [0, 1], [-11, 11]), SPRING);
  const shadowX = useTransform(tiltY, [-11, 11], [18, -18]);
  // faces cannot keep real depth (it would break the flip), so inner layers drift with the tilt instead
  const nearX = useTransform(tiltY, [-11, 11], [-7, 7]);
  const nearY = useTransform(tiltX, [-9, 9], [6, -6]);
  const farX = useTransform(tiltY, [-11, 11], [-3, 3]);
  const farY = useTransform(tiltX, [-9, 9], [2.5, -2.5]);
  const sx = useTransform(px, (v) => v * 100);
  const sy = useTransform(py, (v) => v * 100);
  const sheen = useMotionTemplate`radial-gradient(420px circle at ${sx}% ${sy}%, rgb(255 255 255 / 0.16), transparent 55%)`;
  const Icon = ICONS[i % ICONS.length];
  const axisX = i === 1;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const onLeave = () => { px.set(0.5); py.set(0.5); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFlipped((f) => !f); } };

  const face = 'absolute inset-0 rounded-[1.1rem] [backface-visibility:hidden] [-webkit-backface-visibility:hidden]';
  const flipTo = axisX ? { rotateX: flipped ? -180 : 0 } : { rotateY: flipped ? 180 : 0 };
  const backTurn = axisX ? 'rotateX(180deg)' : 'rotateY(180deg)';

  return (
    <div className="relative h-[17rem] [perspective:1200px]" onPointerMove={onMove} onPointerLeave={onLeave}>
      {/* the card's shadow on the table moves against the tilt */}
      <m.div aria-hidden className="absolute inset-x-6 -bottom-3 h-10 rounded-[50%] bg-scrim/30 blur-xl" style={{ x: shadowX }} />
      <m.div className="relative h-full" style={{ rotateX: tiltX, rotateY: tiltY, transformStyle: 'preserve-3d' }}>
        {/* sheets underneath: the stack gives the card its depth */}
        <div aria-hidden className="absolute inset-0 rounded-[1.1rem] border border-gilt/40 bg-surface-2" style={{ transform: 'translate3d(8px, 8px, -26px)' }} />
        <div aria-hidden className="absolute inset-0 rounded-[1.1rem] border border-gilt/50 bg-surface" style={{ transform: 'translate3d(4px, 4px, -13px)' }} />

        <div role="button" tabIndex={0} aria-pressed={flipped} onClick={() => setFlipped((f) => !f)} onKeyDown={onKey}
          className="group absolute inset-0 cursor-pointer rounded-[1.1rem] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
          style={{ transformStyle: 'preserve-3d' }}>
          <m.div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }} initial={false} animate={flipTo} transition={{ type: 'spring', stiffness: 70, damping: 13 }}>
            {/* front: gilt edge around paper */}
            <div className={cx(face, 'bg-[linear-gradient(140deg,rgb(var(--gilt)),rgb(var(--gilt)/0.25)_40%,rgb(var(--gilt)/0.15)_60%,rgb(var(--gilt)))] p-px shadow-[0_1px_2px_rgb(var(--shadow)/0.12),0_12px_24px_-8px_rgb(var(--shadow)/0.25),0_30px_60px_-20px_rgb(var(--shadow)/0.35)]')} aria-hidden={flipped}>
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[1.05rem] bg-surface p-6">
                <div aria-hidden className="pointer-events-none absolute inset-0 paper-lines opacity-40" />
                <m.div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: sheen }} />
                <m.div className="relative flex items-start justify-between" style={{ x: farX, y: farY }}>
                  <span className="font-display text-6xl leading-[0.7] text-gilt" aria-hidden>“</span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gilt/50 bg-gilt-soft text-gilt-ink"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
                </m.div>
                <m.p className="relative font-display text-[1.65rem] leading-snug" style={{ x: nearX, y: nearY }}>{q}</m.p>
                <m.span className="relative flex items-center gap-1.5 text-xs font-semibold text-gilt-ink" style={{ x: farX, y: farY }}>
                  <RotateCw className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-180" aria-hidden />{t.questionFront}
                </m.span>
              </div>
            </div>
            {/* back: the answer, in ink and gold */}
            <div className={cx(face, 'bg-[linear-gradient(140deg,rgb(var(--gilt)),rgb(var(--gilt)/0.3)_45%,rgb(var(--gilt)))] p-px shadow-[0_12px_24px_-8px_rgb(var(--shadow)/0.3),0_30px_60px_-20px_rgb(var(--shadow)/0.45)]')} style={{ transform: backTurn }} aria-hidden={!flipped}>
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[1.05rem] bg-sidebar p-6 text-sidebar-fg">
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-gilt/25" />
                <div className="flex items-center justify-between">
                  <Seal className="h-8 w-8" />
                  <span className="text-xs font-semibold text-gilt">{t.questionBack}</span>
                </div>
                <p className="relative font-serif text-lg leading-relaxed">{a}</p>
                <span className="flex items-center gap-1.5 text-xs text-sidebar-muted"><RotateCw className="h-3.5 w-3.5" aria-hidden />{q}</span>
              </div>
            </div>
          </m.div>
        </div>
      </m.div>
    </div>
  );
}

export function QuestionCards() {
  const t = S.landing;
  return (
    <ul className="mt-12 grid gap-10 md:grid-cols-3 md:gap-7">
      {t.problems.map((p, i) => (
        <m.li key={p.q} initial={{ opacity: 0, y: 30, rotateX: -18 }} whileInView={{ opacity: 1, y: 0, rotateX: 0 }} viewport={{ once: true, amount: 0.3 }}
          transition={{ type: 'spring', stiffness: 90, damping: 16, delay: i * 0.12 }} style={{ transformPerspective: 1000 }}>
          <QuestionCard q={p.q} a={p.a} i={i} />
        </m.li>
      ))}
    </ul>
  );
}
