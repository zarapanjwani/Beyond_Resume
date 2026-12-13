import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

type Tone = 'success' | 'error' | 'info';
type ToastItem = { id: number; tone: Tone; message: string };
type Ctx = { toast: (message: string, tone?: Tone) => void; success: (m: string) => void; error: (m: string) => void; info: (m: string) => void };
const ToastContext = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((message: string, tone: Tone = 'info') => {
    const id = ++idRef.current;
    setItems((l) => [...l.slice(-3), { id, tone, message }]);
    setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 5000);
  }, [dismiss]);
  const value = useMemo<Ctx>(() => ({ toast, success: (m) => toast(m, 'success'), error: (m) => toast(m, 'error'), info: (m) => toast(m, 'info') }), [toast]);
  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const I = Icon[t.tone];
            return (
              <m.div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                className={cx('pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-l-[3px] bg-surface px-4 py-3 text-sm text-fg shadow-pop',
                  t.tone === 'success' && 'border-border border-l-success', t.tone === 'error' && 'border-border border-l-danger', t.tone === 'info' && 'border-border border-l-gilt')}>
                <I className={cx('mt-0.5 h-4 w-4 shrink-0', t.tone === 'success' && 'text-success', t.tone === 'error' && 'text-danger', t.tone === 'info' && 'text-gilt-ink')} aria-hidden />
                <p className="flex-1">{t.message}</p>
                <button onClick={() => dismiss(t.id)} aria-label={S.common.close} className="text-muted transition hover:text-fg"><X className="h-4 w-4" aria-hidden /></button>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = (): Ctx => {
  const c = useContext(ToastContext);
  if (!c) throw new Error('useToast must be used inside ToastProvider');
  return c;
};
