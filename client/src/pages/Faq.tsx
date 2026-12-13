import { ChevronDown } from 'lucide-react';
import { S } from '@/content/strings';
import { PageHeader, Stagger, StaggerItem } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { ContactLinks } from '@/components/layout/Contact';

export default function Faq() {
  useDocumentTitle(S.faq.title);
  return (
    <>
      <PageHeader title={S.faq.title} subtitle={S.faq.subtitle} />
      <div className="max-w-2xl">
        <Stagger className="space-y-2.5">
          {S.faq.items.map((x) => (
            <StaggerItem key={x.q}>
              <details className="card group px-4 py-3.5 transition-colors duration-300 open:border-gilt/50 sm:px-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md font-serif text-[1.05rem] leading-snug [&::-webkit-details-marker]:hidden">{x.q}<ChevronDown className="h-4 w-4 shrink-0 text-gilt-ink transition-transform duration-300 ease-ledger group-open:rotate-180" aria-hidden /></summary>
                <p className="mt-2.5 animate-fade-in text-sm leading-relaxed text-muted">{x.a}</p>
              </details>
            </StaggerItem>
          ))}
        </Stagger>
        <section className="card card-framed mt-6 grid gap-5 p-5 sm:grid-cols-[1fr_16rem] sm:items-center sm:p-6" aria-labelledby="contact">
          <div><h2 id="contact" className="text-lg">{S.faq.contact}</h2><p className="mt-1 text-sm text-muted">{S.contact.body}</p></div>
          <ContactLinks />
        </section>
      </div>
    </>
  );
}
