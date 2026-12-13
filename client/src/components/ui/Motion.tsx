import { Children, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { animate, m, useInView, useReducedMotion, useScroll, useTransform, type Variants } from 'motion/react';
import { cx } from '@/utils/format';

/**
 * The app's motion vocabulary. Every piece animates transform and opacity only,
 * runs once, and settles instantly when the user prefers reduced motion
 * (MotionConfig reducedMotion="user" in main.tsx plus the checks below).
 */

const EASE = [0.22, 0.8, 0.24, 1] as const;

/** Fade and rise into view, once. */
export function Reveal({ children, className, delay = 0, y = 14, as = 'div' }: { children: ReactNode; className?: string; delay?: number; y?: number; as?: 'div' | 'section' | 'li' }) {
  const Tag = m[as];
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.55, delay, ease: EASE }}>
      {children}
    </Tag>
  );
}

const staggerParent: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.04 } } };
const staggerChild: Variants = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } };

/** Children rise in one after another (30-50ms apart). Use for grids and lists. */
export function Stagger({ children, className, as = 'div', inView = false }: { children: ReactNode; className?: string; as?: 'div' | 'ul' | 'ol' | 'section'; inView?: boolean }) {
  const Tag = m[as];
  const trigger = inView ? { whileInView: 'show', viewport: { once: true, amount: 0.15 } } : { animate: 'show' };
  return <Tag className={className} variants={staggerParent} initial="hidden" {...trigger}>{children}</Tag>;
}
export function StaggerItem({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'li' }) {
  const Tag = m[as];
  return <Tag className={className} variants={staggerChild}>{children}</Tag>;
}

/** Counts from 0 to the value when it scrolls into view. Numbers stay tabular so nothing jumps. */
export function CountUp({ value, duration = 1.1, suffix = '' }: { value: number; duration?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (!seen) return undefined;
    if (reduce) { setShown(value); return undefined; }
    const ctl = animate(0, value, { duration, ease: EASE, onUpdate: (v) => setShown(Math.round(v)) });
    return () => ctl.stop();
  }, [seen, value, duration, reduce]);
  return <span ref={ref} className="tabular-nums">{shown}{suffix}<span className="sr-only">{value}{suffix}</span></span>;
}

/**
 * Types its text out once the line scrolls into view. The full text is always in the DOM
 * for screen readers and search; only the visual reveal is animated.
 */
export function TypeOnScroll({ text, className, speed = 34, caret = true }: { text: string; className?: string; speed?: number; caret?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (!seen) return undefined;
    if (reduce) { setN(text.length); return undefined; }
    let i = 0;
    const id = setInterval(() => { i += 1; setN(i); if (i >= text.length) clearInterval(id); }, speed);
    return () => clearInterval(id);
  }, [seen, text, speed, reduce]);
  const done = n >= text.length;
  return (
    <span ref={ref} className={cx('relative inline', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.slice(0, n)}
        <span className="invisible">{text.slice(n)}</span>
        {caret && !done && <span className="ml-0.5 inline-block h-[0.9em] w-[2px] translate-y-[0.1em] animate-caret bg-gilt align-baseline" />}
      </span>
    </span>
  );
}

/** Scales an element up (or down) as it travels through the viewport: image expansion and reduction on scroll. */
export function ZoomOnScroll({ children, className, from = 0.9, to = 1, fadeFrom = 0.4 }: { children: ReactNode; className?: string; from?: number; to?: number; fadeFrom?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], [from, to]);
  const opacity = useTransform(scrollYProgress, [0, 1], [fadeFrom, 1]);
  return <m.div ref={ref} className={className} style={reduce ? undefined : { scale, opacity }}>{children}</m.div>;
}

/** Gentle vertical drift tied to scroll, for decorative layers only. */
export function Parallax({ children, className, offset = 40 }: { children: ReactNode; className?: string; offset?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  return <m.div ref={ref} className={className} style={reduce ? undefined : { y }}>{children}</m.div>;
}

/**
 * A rotating flashcard. Flips on click, Enter or Space, and on hover where a pointer
 * can hover ("hover" mode). Both faces stay in the DOM; the hidden one is aria-hidden.
 */
export function FlipCard({ front, back, className, axis = 'y', mode = 'click', label, height }: {
  front: ReactNode; back: ReactNode; className?: string; axis?: 'x' | 'y'; mode?: 'click' | 'hover'; label: string; height?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const toggle = () => setFlipped((f) => !f);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
  const hover = mode === 'hover' ? { onMouseEnter: () => setFlipped(true), onMouseLeave: () => setFlipped(false) } : {};
  return (
    <div className={cx('flip group', axis === 'x' && 'flip-x', className)} data-flipped={flipped} style={height ? ({ height } as CSSProperties) : undefined} {...hover}>
      <div role="button" tabIndex={0} aria-pressed={flipped} aria-label={label} onClick={toggle} onKeyDown={onKey} className="flip-inner rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="flip-face" aria-hidden={flipped}>{front}</div>
        <div className="flip-face flip-back" aria-hidden={!flipped}>{back}</div>
      </div>
    </div>
  );
}

/** A deck of flashcards: one visible at a time, stacked cards behind, next/previous to rotate through. */
export function CardDeck({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  const cards = Children.toArray(children);
  const [i, setI] = useState(0);
  const go = (d: 1 | -1) => setI((x) => (x + d + cards.length) % cards.length);
  return (
    <div className={cx('relative', className)} role="group" aria-roledescription="carousel" aria-label={label}>
      <div className="relative">
        {cards.map((c, k) => {
          const pos = (k - i + cards.length) % cards.length;
          const visible = pos < 3;
          return (
            <m.div key={k} className={cx('absolute inset-0', pos === 0 ? 'relative' : 'pointer-events-none')} aria-hidden={pos !== 0}
              initial={false} animate={{ opacity: visible ? 1 - pos * 0.28 : 0, y: pos * 12, scale: 1 - pos * 0.04, rotate: pos === 0 ? 0 : pos % 2 ? 1.6 : -1.4, zIndex: cards.length - pos }}
              transition={{ duration: 0.5, ease: EASE }}>
              {c}
            </m.div>
          );
        })}
      </div>
      <div className="relative z-10 mt-8 flex items-center justify-center gap-3">
        <button type="button" onClick={() => go(-1)} className="h-9 w-9 rounded-full border border-border bg-surface text-muted transition hover:border-primary/50 hover:text-fg" aria-label="Previous card">‹</button>
        <span className="text-xs tabular-nums text-muted" aria-live="polite">{i + 1} / {cards.length}</span>
        <button type="button" onClick={() => go(1)} className="h-9 w-9 rounded-full border border-border bg-surface text-muted transition hover:border-primary/50 hover:text-fg" aria-label="Next card">›</button>
      </div>
    </div>
  );
}

/** Tilts toward the pointer a little. Pointer devices only; still on touch and reduced motion. */
export function Tilt({ children, className, max = 5 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [t, setT] = useState({ x: 0, y: 0 });
  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== 'mouse' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setT({ x: ((e.clientY - r.top) / r.height - 0.5) * -max, y: ((e.clientX - r.left) / r.width - 0.5) * max });
  };
  return (
    <m.div ref={ref} className={className} onPointerMove={onMove} onPointerLeave={() => setT({ x: 0, y: 0 })}
      animate={{ rotateX: t.x, rotateY: t.y }} transition={{ type: 'spring', stiffness: 200, damping: 20 }} style={{ transformPerspective: 900 }}>
      {children}
    </m.div>
  );
}
