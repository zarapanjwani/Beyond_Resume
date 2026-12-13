import { Link } from 'react-router-dom';
import { m, useScroll, useSpring } from 'motion/react';
import { ArrowRight, Briefcase, Compass, FileText, Hammer, MessageSquare, Mic, RotateCw, ScanSearch, Upload } from 'lucide-react';
import { S } from '@/content/strings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/context/AuthContext';
import { Brand } from '@/components/brand/Brand';
import { CountUp, Reveal, Stagger, StaggerItem, TypeOnScroll, buttonClass } from '@/components/ui';
import { Hero3D } from '@/components/landing/Hero3D';
import { IntroReel } from '@/components/landing/IntroReel';
import { QuestionCards } from '@/components/landing/QuestionCards';
import { GamePath } from '@/components/landing/GamePath';
import { DeveloperNote } from '@/components/landing/DeveloperNote';
import { FinalCta } from '@/components/landing/FinalCta';
import { cx } from '@/utils/format';

const ICONS = { resume: FileText, jd: ScanSearch, career: Compass, jobs: Briefcase, interview: Mic, chat: MessageSquare };

/** Thin gilt reading-progress line under the header. */
function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.3 });
  return <m.div aria-hidden className="absolute inset-x-0 bottom-[-1px] h-[2px] origin-left bg-gilt" style={{ scaleX }} />;
}

/** The readiness dial, drawn the same way as on the dashboard, animating to its score. */
function ReadinessDial({ score }: { score: number }) {
  const r = 70, c = Math.PI * r;
  return (
    <svg viewBox="0 0 180 112" className="w-56 shrink-0" role="img" aria-label={S.landing.dialAlt}>
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="12" strokeLinecap="round" />
      <m.path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgb(var(--gilt))" strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
        initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - score / 100) }} viewport={{ once: true }} transition={{ duration: 1.4, ease: [0.22, 0.8, 0.24, 1] }} />
      {Array.from({ length: 11 }).map((_, i) => {
        const a = Math.PI - (i / 10) * Math.PI;
        return <line key={i} x1={90 + Math.cos(a) * 52} y1={90 - Math.sin(a) * 52} x2={90 + Math.cos(a) * 57} y2={90 - Math.sin(a) * 57} stroke="rgb(var(--muted))" strokeOpacity=".5" strokeWidth="1" />;
      })}
    </svg>
  );
}

export default function Landing() {
  const t = S.landing;
  useDocumentTitle(t.metaTitle, true);
  const { user } = useAuth();
  const primaryTo = user ? '/dashboard' : '/register';

  return (
    <div className="min-h-screen bg-bg text-fg">
      <a href="#start" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">{S.common.skipToContent}</a>

      <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/85 backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5" aria-label={t.nav}>
          <Brand tagline />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <a href="#journey" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:text-fg md:block">{t.ctaSecondary}</a>
            <Link to="/faq" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:text-fg sm:block">{S.nav.faq}</Link>
            {user ? (
              <Link to="/dashboard" className={buttonClass('primary', 'md')}>{t.toDashboard}</Link>
            ) : (
              <>
                <Link to="/login" className="whitespace-nowrap rounded-lg px-2 py-2 text-sm sm:px-3 font-semibold transition hover:bg-surface-2">{t.login}</Link>
                <Link to="/register" className={cx(buttonClass('primary', 'md'), 'whitespace-nowrap')}>{t.start}</Link>
              </>
            )}
          </div>
        </nav>
        <ScrollProgress />
      </header>

      <main id="start">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 paper-lines opacity-50 [mask-image:linear-gradient(180deg,black,transparent_85%)]" />
          <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-gilt/25" />
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-[26rem] w-[26rem] rounded-full border border-gilt/15" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.08fr_1fr] lg:pb-24 lg:pt-20">
            <div>
              <m.p className="eyebrow inline-flex items-center gap-2" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                <span className="h-px w-8 bg-gilt" aria-hidden />{t.badge}
              </m.p>
              <m.h1 className="mt-5 max-w-xl text-[2.6rem] leading-[1.04] tracking-[-0.02em] sm:text-[3.4rem] lg:text-[4.1rem]"
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.7 }}>
                {t.h1a}{t.h1b}
              </m.h1>
              <m.p className="mt-6 max-w-lg text-base leading-relaxed text-muted sm:text-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25, duration: 0.7 }}>{t.sub}</m.p>
              <m.div className="mt-8 flex flex-wrap items-center gap-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
                <Link to={primaryTo} className={buttonClass('primary', 'lg', 'group')}>
                  {user ? t.toDashboard : <><Upload className="h-4 w-4" aria-hidden />{t.ctaPrimary}</>}
                </Link>
                {!user && <Link to="/register" className={buttonClass('secondary', 'lg')}><Hammer className="h-4 w-4" aria-hidden />{t.ctaBuild}</Link>}
              </m.div>
              <m.ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
                {t.proof.map((p) => <li key={p} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rotate-45 bg-gilt" aria-hidden />{p}</li>)}
              </m.ul>
            </div>
            <Hero3D alt={t.sceneAlt} className="mx-auto aspect-[1.05] w-full max-w-[560px]" />
          </div>
        </section>

        {/* Intro film: five flashcards on a 3D stage */}
        <section id="intro" className="scroll-mt-16" aria-labelledby="intro-h">
          <div className="mx-auto max-w-6xl px-5 pb-20">
            <Reveal className="max-w-2xl">
              <h2 id="intro-h" className="text-[2rem] leading-tight sm:text-[2.6rem]">{t.reel.title}</h2>
              <p className="mt-3 text-muted">{t.reel.sub}</p>
            </Reveal>
            <IntroReel />
          </div>
        </section>

        {/* Typed statement + question flashcards */}
        <section className="border-y border-border bg-surface" aria-labelledby="prob">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 id="prob" className="max-w-3xl text-[1.9rem] leading-tight sm:text-[2.6rem]">
              <TypeOnScroll text={t.typed} />
            </h2>
            <p className="mt-3 flex items-center gap-2 text-sm text-muted"><RotateCw className="h-4 w-4" aria-hidden />{t.flipHint}</p>
            <QuestionCards />
          </div>
        </section>

        {/* The journey: five chapters, each with a real screen excerpt that grows into view */}
        <section id="journey" className="scroll-mt-16" aria-labelledby="journey-h">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <Reveal className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">{t.howTitle}</p>
              <h2 id="journey-h" className="mt-2 text-[2rem] leading-tight sm:text-[2.6rem]">{t.journeyTitle}</h2>
              <p className="mt-3 text-muted">{t.journeySub}</p>
            </Reveal>
            <GamePath />
          </div>
        </section>

        {/* Readiness showcase */}
        <section className="border-y border-border bg-surface" aria-labelledby="ready-h">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-2">
            <Reveal>
              <h2 id="ready-h" className="text-[2rem] leading-tight sm:text-[2.4rem]">{t.readinessTitle}</h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted">{t.readinessBody}</p>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="card card-framed flex flex-col items-center gap-6 p-8 sm:flex-row">
                <div className="relative">
                  <ReadinessDial score={72} />
                  <div className="absolute inset-x-0 top-[44%] text-center"><span className="stat-num text-5xl"><CountUp value={72} /></span><p className="mt-1 text-xs text-muted">{t.dialCaption}</p></div>
                </div>
                <ul className="w-full space-y-3 text-sm">
                  {t.dialFactors.map((f) => (
                    <li key={f.label}>
                      <div className="mb-1 flex justify-between gap-3 text-xs"><span className="font-semibold">{f.label}</span><span className="tabular-nums text-muted">{f.value}%</span></div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                        <m.div className={cx('h-full rounded-full', f.value >= 70 ? 'bg-success' : f.value >= 35 ? 'bg-warning' : 'bg-danger')}
                          initial={{ scaleX: 0 }} whileInView={{ scaleX: f.value / 100 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: [0.22, 0.8, 0.24, 1] }} style={{ originX: 0 }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Features: the whole kit, hover reveals the detail */}
        <section aria-labelledby="feat">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <Reveal><h2 id="feat" className="max-w-2xl text-[2rem] leading-tight sm:text-[2.4rem]">{t.featuresTitle}</h2></Reveal>
            <Stagger inView as="ul" className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
              {t.features.map((f) => {
                const Icon = ICONS[f.icon as keyof typeof ICONS];
                return (
                  <StaggerItem as="li" key={f.title} className="group relative bg-surface p-6 transition-colors duration-300 hover:bg-surface-2/60">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-primary transition duration-300 group-hover:border-gilt group-hover:bg-gilt-soft group-hover:text-gilt-ink"><Icon className="h-5 w-5" aria-hidden /></span>
                    <h3 className="mt-5 font-serif text-lg font-normal">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted transition-opacity duration-300 lg:opacity-70 lg:group-hover:opacity-100">{f.body}</p>
                  </StaggerItem>
                );
              })}
              <StaggerItem as="li" className="flex flex-col justify-between bg-sidebar p-6 text-sidebar-fg">
                <p className="font-display text-xl leading-snug">{t.finalBody}</p>
                <Link to={primaryTo} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-gilt transition hover:gap-3">{user ? t.toDashboard : t.start}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </StaggerItem>
            </Stagger>
          </div>
        </section>

        {/* Credits */}
        <section className="px-5 pb-20" aria-labelledby="price">
          <Reveal className="mx-auto max-w-6xl">
            <div className="relative overflow-hidden rounded-3xl bg-sidebar p-8 text-sidebar-fg sm:p-12">
              <div aria-hidden className="pointer-events-none absolute inset-3 rounded-[1.25rem] border border-gilt/35" />
              <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(180deg,transparent_0_31px,rgb(247_247_244)_31px_32px)]" />
              <div className="relative flex flex-col gap-8 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <h2 id="price" className="text-[1.9rem] text-sidebar-fg">{t.creditsTitle}</h2>
                  <p className="mt-3 max-w-lg text-sidebar-muted">{t.creditsBody}</p>
                </div>
                <div className="flex gap-10">
                  <div><div className="stat-num text-5xl text-gilt"><CountUp value={50} /></div><div className="mt-2 text-xs uppercase tracking-[0.14em] text-sidebar-muted">{t.perDay}</div></div>
                  <div><div className="stat-num text-5xl text-gilt"><CountUp value={200} /></div><div className="mt-2 text-xs uppercase tracking-[0.14em] text-sidebar-muted">{t.perMonth}</div></div>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        <DeveloperNote signedIn={Boolean(user)} />

        {/* Final CTA */}
        <FinalCta signedIn={Boolean(user)} />
      </main>

      <footer className="border-t border-border bg-bg">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:flex-row">
          <Brand tagline />
          <nav className="flex gap-6" aria-label={t.footerNav}>
            <Link to="/faq" className="transition hover:text-fg">{S.nav.faq}</Link>
            <Link to="/terms" className="transition hover:text-fg">{S.auth.terms}</Link>
            <Link to="/privacy" className="transition hover:text-fg">{S.auth.privacy}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
