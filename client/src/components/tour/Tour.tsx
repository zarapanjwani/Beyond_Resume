import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, buttonClass } from '@/components/ui';

// Whether the tour has run is stored on the account (see /onboarding), so it
// follows the user to any device. AppLayout decides when to show it.

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;
const CARD = { w: 380, h: 210 };

/** Where the card goes so it never covers the thing it is pointing at. */
function place(box: Box | null): { style: React.CSSProperties; arrow: 'up' | 'down' | null } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD.w, vw - 24);
  if (!box || vw < 700) return { style: { left: Math.max(12, (vw - w) / 2), bottom: 16, width: w }, arrow: null };
  const below = vh - (box.top + box.height);
  const left = Math.min(Math.max(12, box.left + box.width / 2 - w / 2), vw - w - 12);
  return below > CARD.h + 24
    ? { style: { left, top: box.top + box.height + 14, width: w }, arrow: 'up' }
    : { style: { left, top: Math.max(12, box.top - CARD.h - 14), width: w }, arrow: 'down' };
}

/**
 * A guided walk through the real app: every stop navigates to the page it is
 * about and highlights the control there, so the user sees the actual screen
 * instead of a slideshow about it.
 */
export function Tour({ onClose }: { onClose: () => void }) {
  const steps = S.tour.steps;
  const nav = useNavigate();
  const loc = useLocation();
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [ready, setReady] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[i]!;
  const last = i === steps.length - 1;

  const finish = useCallback(() => { onClose(); }, [onClose]);
  const go = useCallback((n: number) => { setReady(false); setBox(null); setI(n); }, []);

  // Each step owns a route. Navigating first lets the page mount before we look for the anchor.
  useEffect(() => {
    if (step.route && loc.pathname !== step.route) nav(step.route);
  }, [step.route, loc.pathname, nav]);

  // The page is lazy-loaded and may still be fetching, so the anchor is polled
  // for a short while. If it never appears the card simply shows centred.
  useEffect(() => {
    let raf = 0;
    let tries = 0;
    const measure = () => {
      const el = step.target ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`) : null;
      // getClientRects is empty only for elements that are not rendered; unlike offsetParent it also accepts position: fixed (the chat button).
      if (!el || el.getClientRects().length === 0) {
        if (step.target && tries++ < 120) { raf = requestAnimationFrame(measure); return; }
        setBox(null); setReady(true); return;
      }
      const b = el.getBoundingClientRect();
      if (b.top < 80 || b.bottom > window.innerHeight - 40) {
        el.scrollIntoView({ block: 'center', behavior: 'auto' });
        if (tries++ < 4) { raf = requestAnimationFrame(measure); return; }
      }
      const r = el.getBoundingClientRect();
      setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
      setReady(true);
    };
    raf = requestAnimationFrame(measure);
    const onMove = () => { const el = step.target ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`) : null; if (!el) return; const r = el.getBoundingClientRect(); setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 }); };
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onMove); window.removeEventListener('scroll', onMove, true); };
  }, [step.target, loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight' && i < steps.length - 1) go(i + 1);
      if (e.key === 'ArrowLeft' && i > 0) go(i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, go, i, steps.length]);
  useEffect(() => { if (ready) nextRef.current?.focus(); }, [ready, i]);

  const { style, arrow } = place(box);

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={S.tour.title}>
      {/* The spotlight is a ring plus a huge shadow, so the page stays visible inside it and clickable nowhere else. */}
      {box ? (
        <div className="pointer-events-none fixed rounded-xl ring-2 ring-gilt transition-all duration-300 ease-ledger" style={{ ...box, boxShadow: '0 0 0 9999px rgb(var(--scrim) / .62)' }} aria-hidden />
      ) : <div className="absolute inset-0 bg-scrim/60 transition-opacity" aria-hidden />}

      <div key={i} className="fixed animate-fade-in rounded-2xl border border-border bg-surface p-5 shadow-pop" style={style}>
        {arrow && <span aria-hidden className={`absolute left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-border bg-surface ${arrow === 'up' ? '-top-1.5 border-l border-t' : '-bottom-1.5 border-b border-r'}`} />}
        <div className="mb-3 flex items-center gap-1" aria-hidden>
          <Compass className="mr-1 h-4 w-4 shrink-0 text-gilt-ink" />
          {steps.map((_, n) => (
            <span key={n} className="flex min-w-0 flex-1 items-center">
              <button type="button" tabIndex={-1} onClick={() => go(n)} className={`h-2 w-2 shrink-0 rotate-45 rounded-[1px] border transition ${n < i ? 'border-primary bg-primary' : n === i ? 'scale-150 border-gilt bg-gilt' : 'border-border bg-surface'}`} />
              {n < steps.length - 1 && <span className={`h-px w-full ${n < i ? 'bg-primary' : 'bg-border'}`} />}
            </span>
          ))}
          <button onClick={finish} aria-label={S.tour.skip} className="-mr-2 ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2"><X className="h-4 w-4" /></button>
        </div>
        <p className="eyebrow">{S.tour.stop(i + 1, steps.length)} · {step.where}</p>
        <h2 className="mt-1.5">{step.title}</h2>
        <p className="mt-1.5 text-sm text-muted">{step.body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={finish}>{S.tour.skip}</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="secondary" size="sm" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => go(i - 1)}>{S.tour.back}</Button>}
            <button ref={nextRef} onClick={() => (last ? finish() : go(i + 1))} className={buttonClass('primary', 'sm', 'h-9 px-4')}>
              {last ? S.tour.done : S.tour.next}{!last && <ArrowRight className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
