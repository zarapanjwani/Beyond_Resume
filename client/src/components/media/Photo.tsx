import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { cx } from '@/utils/format';

/**
 * Self-hosted photography (public/images, Unsplash licence). Every photo ships in two widths so phones
 * download the small one. Served from our own origin, so the strict img-src 'self' policy still holds.
 */
export type PhotoName =
  | 'students' | 'resume' | 'interview' | 'study' | 'offer' | 'graduation' | 'campus' | 'campus-hall' | 'library'
  | 'coding' | 'notes' | 'review' | 'planning' | 'team' | 'planner' | 'mentor' | 'focus' | 'interviewer-female';

export const photoSrc = (name: PhotoName, w: 800 | 1600 = 1600) => `/images/${name}-${w}.webp`;

type PhotoProps = {
  name: PhotoName; alt: string; className?: string; style?: CSSProperties;
  /** Hint for the browser: how wide the image is drawn. */
  sizes?: string; eager?: boolean;
};

export function Photo({ name, alt, className, style, sizes = '(min-width: 1024px) 50vw, 100vw', eager }: PhotoProps) {
  return (
    <img
      src={photoSrc(name, 800)}
      srcSet={`${photoSrc(name, 800)} 800w, ${photoSrc(name, 1600)} 1600w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      className={cx('h-full w-full select-none object-cover', className)}
      style={style}
    />
  );
}

/** Index that advances on a timer, pauses while `paused`, and never moves when motion is reduced. */
export function useRotation(count: number, ms: number, paused = false) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce || paused || count < 2) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % count), ms);
    return () => window.clearTimeout(id);
  }, [i, count, ms, paused, reduce]);
  return [i, setI, !reduce] as const;
}

/**
 * Cross-fading slideshow with a slow zoom on every photo (the "Ken Burns" move): each image eases from
 * slightly enlarged back to rest while it is on screen, then dissolves into the next.
 */
export function KenBurns({ slides, ms = 6000, className, sizes, children }: {
  slides: ReadonlyArray<{ name: PhotoName; alt: string }>; ms?: number; className?: string; sizes?: string;
  children?: (index: number) => ReactNode;
}) {
  const [i] = useRotation(slides.length, ms);
  const s = slides[i]!;
  return (
    <div className={cx('relative overflow-hidden', className)}>
      <AnimatePresence initial={false}>
        <m.div key={s.name} className="absolute inset-0"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2, ease: 'easeInOut' }}>
          <m.div className="h-full w-full" initial={{ scale: 1.14, x: i % 2 ? '2%' : '-2%' }} animate={{ scale: 1, x: '0%' }} transition={{ duration: ms / 1000 + 1.4, ease: 'linear' }}>
            <Photo name={s.name} alt={s.alt} sizes={sizes} eager={i === 0} />
          </m.div>
        </m.div>
      </AnimatePresence>
      {children?.(i)}
    </div>
  );
}
