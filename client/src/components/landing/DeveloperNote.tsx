import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { S } from '@/content/strings';
import { Tilt, buttonClass } from '@/components/ui';
import { ContactLinks } from '@/components/layout/Contact';

/** A short first-person note from the person who built the app, written like a signed letter. */
export function DeveloperNote({ signedIn }: { signedIn: boolean }) {
  const d = S.developer;
  const t = S.landing;
  const initials = d.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'CP';

  return (
    <section className="border-t border-border" aria-labelledby="dev-h">
      <div className="mx-auto max-w-5xl px-5 py-20">
        <m.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.6, ease: [0.22, 0.8, 0.24, 1] }}
          className="grid items-center gap-10 md:grid-cols-[auto_1fr] md:gap-14">
          {/* monogram medallion */}
          <Tilt className="mx-auto" max={8}>
            <div className="relative h-40 w-40 sm:h-48 sm:w-48" aria-hidden>
              <span className="absolute inset-0 translate-y-2 rounded-full bg-gilt-ink/40 blur-md" />
              <span className="absolute inset-0 rounded-full bg-[conic-gradient(from_210deg,rgb(var(--gilt)),rgb(var(--gilt)/0.35),rgb(var(--gilt)),rgb(var(--gilt)/0.35),rgb(var(--gilt)))] p-[3px]">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-sidebar">
                  <span className="absolute inset-3 rounded-full border border-dashed border-gilt/40" />
                  <span className="font-display text-5xl text-gilt sm:text-6xl">{initials}</span>
                </span>
              </span>
            </div>
          </Tilt>

          <div>
            <p className="eyebrow">{t.devTitleId}</p>
            <h2 id="dev-h" className="mt-2 text-[1.9rem] leading-tight sm:text-[2.4rem]">{d.title}</h2>
            <p className="mt-5 max-w-2xl font-serif text-[1.05rem] leading-[1.8] text-fg/90">{d.intro}</p>
            <div className="mt-6 max-w-2xl rounded-2xl border border-gilt/40 bg-surface-2/60 p-5" aria-labelledby="dev-contact-h">
              <p id="dev-contact-h" className="eyebrow">{d.contactLabel}</p>
              <p className="mt-2 text-sm leading-relaxed text-fg/85">{d.invite}</p>
              <ContactLinks className="mt-4 max-w-sm" />
            </div>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="font-display text-2xl">{d.name}</p>
                <p className="mt-0.5 text-sm text-muted">{d.role}</p>
              </div>
              {signedIn ? (
                <button type="button" onClick={() => window.dispatchEvent(new Event('cp:contact'))} className={buttonClass('secondary', 'md')}>
                  <MessageCircle className="h-4 w-4" aria-hidden />{d.cta}
                </button>
              ) : (
                <Link to="/register" className={buttonClass('secondary', 'md', 'group')}>
                  {t.devCtaGuest}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              )}
            </div>
            <div className="mt-7 border-t border-border pt-5">
              <p className="text-xs font-semibold text-muted">{t.devStackLabel}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {d.stack.map((s) => <li key={s} className="chip">{s}</li>)}
              </ul>
            </div>
          </div>
        </m.div>
      </div>
    </section>
  );
}
