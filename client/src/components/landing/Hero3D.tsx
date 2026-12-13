import { lazy, Suspense, useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { PaperStack } from '@/components/brand/PaperStack';
import { cx } from '@/utils/format';

const HeroScene = lazy(() => import('./HeroScene'));

/** WebGL is worth loading only on a capable, roomy screen for someone who has not asked for less motion. */
function canUse3D(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return false;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch { return false; }
}

/**
 * Shows the SVG poster at once (fast first paint, and the final view for phones and
 * reduced motion), then fades the 3D scene in on top when it is ready.
 */
export function Hero3D({ alt, className }: { alt: string; className?: string }) {
  const reduce = useReducedMotion();
  const [use3D, setUse3D] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (reduce) return undefined;
    // Wait for the page to be idle so the 3D chunk never competes with the first paint.
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    const start = () => setUse3D(canUse3D());
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(start); return () => w.cancelIdleCallback?.(id); }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, [reduce]);

  return (
    <div className={cx('relative', className)} role="img" aria-label={alt}>
      <div className={cx('absolute inset-0 flex items-center justify-center transition-opacity duration-700', ready ? 'opacity-0' : 'opacity-100')} aria-hidden>
        <PaperStack className="max-h-full w-[88%]" />
      </div>
      {use3D && (
        <Suspense fallback={null}>
          <div className={cx('absolute inset-0 transition-opacity duration-1000', ready ? 'opacity-100' : 'opacity-0')}>
            <HeroScene onReady={() => setTimeout(() => setReady(true), 120)} />
          </div>
        </Suspense>
      )}
      {/* soft desk shadow under the stack */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[18%] bottom-[4%] h-10 rounded-[50%] bg-scrim/25 blur-2xl" />
    </div>
  );
}
