import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';
import { Button } from './Button';

type ModalProps = { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg'; dismissible?: boolean };

/** Accessible dialog: focus trap, Escape to close, restores focus, locks body scroll. Enters and leaves with motion. */
export function Modal(props: ModalProps) {
  return <AnimatePresence>{props.open && <ModalBody key="modal" {...props} />}</AnimatePresence>;
}

function ModalBody({ onClose, title, children, footer, size = 'md', dismissible = true }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Latest handlers in refs, so a parent re-render does not re-run the effect and steal focus back to the first field.
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const dismissRef = useRef(dismissible); dismissRef.current = dismissible;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const root = ref.current;
    const focusables = () => root?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? [];
    (focusables()[0] ?? root)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissRef.current) { e.stopPropagation(); closeRef.current(); }
      if (e.key === 'Tab') {
        const f = Array.from(focusables()).filter((x) => !x.hasAttribute('disabled'));
        if (f.length === 0) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <m.div className="absolute inset-0 bg-scrim/55 backdrop-blur-[2px]" onClick={dismissible ? onClose : undefined} aria-hidden
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.18 } }} />
      <m.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        initial={{ opacity: 0, y: 24, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, transition: { duration: 0.18 } }}
        className={cx('card relative flex max-h-[92vh] w-full flex-col rounded-b-none shadow-pop sm:rounded-b-2xl', { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }[size])}>
        <div className="h-1 w-full rounded-t-2xl bg-gradient-to-r from-gilt/80 via-gilt/30 to-transparent" aria-hidden />
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <h2 className="min-w-0 truncate">{title}</h2>
          {dismissible && <button onClick={onClose} aria-label={S.common.close} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" aria-hidden /></button>}
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-2/40 px-5 py-3">{footer}</div>}
      </m.div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = S.common.cancel, danger, loading, onConfirm, onClose, children, confirmDisabled }: { open: boolean; title: string; message?: ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode; confirmDisabled?: boolean }) {
  return (
    <Modal open={open} onClose={loading ? () => undefined : onClose} title={title} size="sm"
      footer={<><Button variant="secondary" onClick={onClose} disabled={loading}>{cancelLabel}</Button><Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>{confirmLabel}</Button></>}>
      {message && <p className="text-sm text-muted">{message}</p>}
      {children}
    </Modal>
  );
}
