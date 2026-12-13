import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, m, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { ArrowRight, CalendarClock, Check, LogIn } from 'lucide-react';
import { S } from '@/content/strings';
import { Seal, buttonClass } from '@/components/ui';
import { cx } from '@/utils/format';

/**
 * The closing hook: placement season keeps moving. A desk calendar tears through the months
 * in 3D while a shortlist letter and an interview card float at different depths and follow
 * the pointer. Calm and static for reduced motion; the copy carries the message either way.
 */

function Calendar({ run }: { run: boolean }) {
  const months = S.landing.urgencyMonths;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!run) return undefined;
    const id = setInterval(() => setI((x) => (x + 1) % months.length), 1700);
    return () => clearInterval(id);
  }, [run, months.length]);
  return (
    <div className="relative h-44 w-40 sm:h-52 sm:w-48" style={{ perspective: 700 }}>
      {/* rings */}
      <div className="absolute -top-2 left-0 right-0 z-20 flex justify-center gap-10">
        {[0, 1].map((k) => <span key={k} className="h-5 w-2.5 rounded-full border-2 border-gilt bg-sidebar" />)}
      </div>
      <div className="absolute inset-0 rounded-2xl bg-[rgb(247_247_244)] shadow-[0_2px_0_rgb(var(--gilt)/0.8),0_24px_50px_-14px_rgb(0_0_0/0.6)]" />
      <div className="absolute inset-x-0 top-0 h-12 rounded-t-2xl bg-oxblood" />
      <AnimatePresence initial={false}>
        <m.div key={months[i]} className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-[rgb(247_247_244)] [backface-visibility:hidden]"
          style={{ transformOrigin: '50% 0%' }}
          initial={{ rotateX: 0, opacity: 1 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: -105, opacity: 0, zIndex: 5, transition: { duration: 0.7, ease: [0.5, 0, 0.75, 0] } }}>
          <div className="flex h-12 items-center justify-center bg-oxblood text-xs font-semibold tracking-[0.08em] text-[rgb(247_247_244)]">{S.landing.urgencyProps.calendar}</div>
          <div className="flex flex-1 items-center justify-center font-display text-[3.4rem] leading-none text-[rgb(20_33_30)] sm:text-[4rem]">{months[i]}</div>
          <div className="mx-5 mb-4 grid grid-cols-7 gap-1" aria-hidden>
            {Array.from({ length: 14 }).map((_, k) => <span key={k} className={cx('h-1.5 rounded-full', k === 9 ? 'bg-oxblood' : 'bg-[rgb(20_33_30/0.15)]')} />)}
          </div>
        </m.div>
      </AnimatePresence>
    </div>
  );
}

export function FinalCta({ signedIn }: { signedIn: boolean }) {
  const t = S.landing;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.3 });
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 70, damping: 18 });
  const sy = useSpring(py, { stiffness: 70, damping: 18 });
  const rotY = useTransform(sx, [-1, 1], [-14, 14]);
  const rotX = useTransform(sy, [-1, 1], [10, -10]);
  const nearX = useTransform(sx, [-1, 1], [-26, 26]);
  const nearY = useTransform(sy, [-1, 1], [-18, 18]);
  const farX = useTransform(sx, [-1, 1], [12, -12]);
  const farY = useTransform(sy, [-1, 1], [8, -8]);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set(((e.clientX - r.left) / r.width) * 2 - 1);
    py.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const float = (d: number) => (reduce ? {} : { animate: { y: [0, -10, 0] }, transition: { duration: 5 + d, repeat: Infinity, ease: 'easeInOut' as const, delay: d } });

  return (
    <section className="relative overflow-hidden bg-sidebar text-sidebar-fg" aria-labelledby="final-h" onPointerMove={onMove} onPointerLeave={() => { px.set(0); py.set(0); }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(180deg,transparent_0_31px,rgb(247_247_244)_31px_32px)]" />
      <div aria-hidden className="pointer-events-none absolute -left-40 top-1/2 h-[40rem] w-[40rem] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(var(--gilt)/0.16),transparent_65%)]" />
      <div ref={ref} className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
        <m.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.7, ease: [0.22, 0.8, 0.24, 1] }}>
          <p className="inline-flex items-center gap-2.5 rounded-full border border-gilt/40 bg-[rgb(var(--gilt)/0.1)] px-3.5 py-1.5 text-sm font-semibold text-gilt">
            <span className="relative flex h-2 w-2" aria-hidden>
              {!reduce && <span className="absolute inset-0 animate-ping rounded-full bg-gilt opacity-70" />}
              <span className="relative h-2 w-2 rounded-full bg-gilt" />
            </span>
            {t.urgencyKicker}
          </p>
          <h2 id="final-h" className="mt-6 max-w-xl text-[2.1rem] leading-[1.08] tracking-[-0.015em] text-sidebar-fg sm:text-[3rem]">{t.urgencyTitle}</h2>
          <p className="mt-5 max-w-lg leading-relaxed text-sidebar-muted sm:text-lg">{t.urgencyBody}</p>
          <ul className="mt-7 space-y-2.5">
            {t.urgencyPoints.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sidebar-fg"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gilt/20 text-gilt"><Check className="h-3.5 w-3.5" aria-hidden /></span>{p}</li>
            ))}
          </ul>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to={signedIn ? '/dashboard' : '/register'} className={buttonClass('gilt', 'lg', 'group shadow-[0_0_0_6px_rgb(var(--gilt)/0.15)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gilt focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar')}>
              {signedIn ? t.toDashboard : t.urgencyPrimary}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
            {!signedIn && (
              <Link to="/login" className="inline-flex h-12 items-center gap-2 rounded-xl border border-sidebar-fg/25 px-6 text-[0.95rem] font-semibold text-sidebar-fg transition hover:border-gilt hover:text-gilt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gilt focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar">
                <LogIn className="h-4 w-4" aria-hidden />{t.urgencySecondary}
              </Link>
            )}
          </div>
        </m.div>

        {/* the 3D desk */}
        <div className="relative mx-auto h-[22rem] w-full max-w-[26rem] sm:h-[25rem]" style={{ perspective: 1100 }} role="img" aria-label={t.urgencyMonthsLabel}>
          <m.div className="absolute inset-0" style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }} aria-hidden>
            {/* far: shortlist letter */}
            <m.div className="absolute right-0 top-2 w-52 sm:w-60" style={{ x: farX, y: farY, z: -80, rotate: 7 }}>
              <m.div className="rounded-xl bg-[rgb(247_247_244)] p-5 text-[rgb(20_33_30)] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]" {...float(0.6)}>
                <div className="flex items-center justify-between"><span className="font-display text-lg">{t.urgencyProps.letter}</span><Seal className="h-7 w-7" /></div>
                <div className="mt-3 space-y-1.5">{['88%', '70%', '78%', '52%'].map((w) => <span key={w} className="block h-1.5 rounded-full bg-[rgb(20_33_30/0.14)]" style={{ width: w }} />)}</div>
                <div className="mt-4 h-px bg-gradient-to-r from-[rgb(176_138_50)] to-transparent" />
                <p className="mt-2 text-2xs font-semibold text-[rgb(112_82_18)]">{t.urgencyProps.letterLine}</p>
              </m.div>
            </m.div>
            {/* middle: the calendar */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ transformStyle: 'preserve-3d' }}>
              <m.div style={{ z: 30 }}><Calendar run={seen && !reduce} /></m.div>
            </div>
            {/* near: interview invite */}
            <m.div className="absolute bottom-4 left-0 w-56 sm:w-64" style={{ x: nearX, y: nearY, z: 90, rotate: -5 }}>
              <m.div className="flex items-center gap-3 rounded-xl border border-gilt/50 bg-sidebar/95 p-4 shadow-[0_30px_60px_-16px_rgb(0_0_0/0.7)] backdrop-blur" {...float(1.4)}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gilt text-[rgb(20_24_20)]"><CalendarClock className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-sidebar-fg">{t.urgencyProps.invite}</p>
                  <p className="text-xs text-sidebar-muted">{t.urgencyProps.inviteSub}</p>
                </div>
              </m.div>
            </m.div>
          </m.div>
          <div aria-hidden className="pointer-events-none absolute inset-x-[15%] -bottom-2 h-10 rounded-[50%] bg-[rgb(0_0_0/0.5)] blur-2xl" />
        </div>
      </div>
    </section>
  );
}
