import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { S } from '@/content/strings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Brand } from '@/components/brand/Brand';

function Legal({ title, sections }: { title: string; sections: ReadonlyArray<{ h: string; p: readonly string[] }> }) {
  useDocumentTitle(title);
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5"><Brand /></div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/login'))} className="group mb-8 inline-flex items-center gap-2 text-sm font-medium text-muted transition hover:text-fg"><ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />{S.legal.back}</button>
        <h1 className="ledger-rule text-[2.4rem]">{title}</h1>
        {/* Numbered clauses with a table of contents, set like a printed document */}
        <nav aria-label={title} className="mt-8 rounded-xl border border-border bg-surface p-5">
          <ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => <li key={s.h}><a href={`#s${i + 1}`} className="text-muted transition hover:text-fg"><span className="mr-2 tabular-nums text-gilt-ink">{i + 1}.</span>{s.h}</a></li>)}
          </ol>
        </nav>
        <div className="mt-10 space-y-10">
          {sections.map((s, i) => (
            <section key={s.h} id={`s${i + 1}`} className="scroll-mt-6">
              <h2 className="flex items-baseline gap-3"><span className="font-display text-base text-gilt-ink tabular-nums">{i + 1}.</span>{s.h}</h2>
              {s.p.map((t) => <p key={t} className="mt-3 max-w-[68ch] leading-relaxed text-muted">{t}</p>)}
            </section>
          ))}
        </div>
        <p className="mt-14 border-t border-border pt-6 text-sm text-muted"><Link to="/terms" className="link">{S.auth.terms}</Link><span className="mx-3" aria-hidden>·</span><Link to="/privacy" className="link">{S.auth.privacy}</Link></p>
      </main>
    </div>
  );
}
export const Terms = () => <Legal title={S.legal.termsTitle} sections={S.legal.termsSections} />;
export const Privacy = () => <Legal title={S.legal.privacyTitle} sections={S.legal.privacySections} />;
