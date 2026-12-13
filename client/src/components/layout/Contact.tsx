import { useEffect, useState } from 'react';
import { Copy, Linkedin, Mail, MessageSquare } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { S } from '@/content/strings';
import { InlineNotice, Modal, Skeleton, buttonClass, useToast } from '@/components/ui';
import { api } from '@/services/api';
import { cx } from '@/utils/format';

const t = S.contact;
type Config = { contactLinkedinUrl: string | null; contactEmail: string | null; registrationOpen?: boolean };

/** LinkedIn and email come from the server settings (CONTACT_LINKEDIN_URL, CONTACT_EMAIL). */
export const useContact = () => useQuery({ queryKey: ['config'], queryFn: () => api.get<Config>('/config'), staleTime: 30 * 60_000 });

/** The contact links themselves: message or connect on LinkedIn, or send an email. */
export function ContactLinks({ className }: { className?: string }) {
  const q = useContact();
  const toast = useToast();
  const li = q.data?.contactLinkedinUrl;
  const mail = q.data?.contactEmail;
  if (q.isLoading) return <Skeleton className="h-20" />;
  if (!li && !mail) return <InlineNotice tone="warning">{t.notSet}</InlineNotice>;
  const copy = async () => {
    try { await navigator.clipboard.writeText(mail!); toast.success(t.copied); } catch { /* clipboard blocked: the address is on screen anyway */ }
  };
  return (
    <div className={cx('space-y-2.5', className)}>
      {li && (
        <a href={li} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', 'md', 'w-full justify-start')}>
          <Linkedin className="h-4 w-4" aria-hidden />{t.linkedin}<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      {mail && (
        <div className="flex gap-2">
          <a href={`mailto:${mail}`} className={buttonClass('secondary', 'md', 'min-w-0 flex-1 justify-start')}>
            <Mail className="h-4 w-4 shrink-0 text-gilt-ink" aria-hidden /><span className="truncate">{t.email}</span>
          </a>
          <button type="button" onClick={copy} aria-label={t.copy} title={t.copy} className={buttonClass('secondary', 'md', 'w-10 px-0')}><Copy className="h-4 w-4" aria-hidden /></button>
        </div>
      )}
      {mail && <p className="select-all break-all text-center text-xs text-muted">{mail}</p>}
    </div>
  );
}

const dev = S.developer;
const initials = dev.name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

/** Who built the app: a short first-person note above the contact links. */
function DeveloperCard() {
  return (
    <div className="mb-5 rounded-xl border border-border bg-surface-2/60 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-gilt/60 bg-primary font-display text-sm text-primary-fg" aria-hidden>{initials}</span>
        <div className="min-w-0">
          <p className="font-semibold leading-tight">{dev.name}</p>
          <p className="text-xs text-muted">{dev.role}</p>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">{dev.intro}</p>
    </div>
  );
}

export function ContactDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={t.title} size="sm">
      <DeveloperCard />
      <p className="mb-5 text-sm leading-relaxed text-muted">{t.body}</p>
      <ContactLinks />
    </Modal>
  );
}

const EVENT = 'cp:contact';
/** Opens the contact dialog from anywhere (sidebar, profile menu, FAQ). */
export const openContact = () => window.dispatchEvent(new Event(EVENT));

/** Rendered once by the app layout, outside the sidebar, so the mobile drawer closing does not close the dialog. */
export function ContactHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return <ContactDialog open={open} onClose={() => setOpen(false)} />;
}

/** Small sidebar entry. */
export const ContactButton = ({ onClick }: { onClick?: () => void }) => (
  <button type="button" onClick={() => { onClick?.(); openContact(); }}
    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition hover:bg-[rgb(255_255_255/0.05)] hover:text-sidebar-fg">
    <MessageSquare className="h-[18px] w-[18px]" aria-hidden />{S.nav.contact}
  </button>
);
