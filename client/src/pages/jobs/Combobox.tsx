import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from '@/utils/format';

export type ComboOption = { key: string; label: string; sub?: string; group?: string };

/**
 * Text field with a suggestion list (WAI-ARIA combobox pattern). Typing is always allowed;
 * picking an option calls onPick. Arrow keys move, Enter picks, Escape closes.
 */
export function Combobox({ label, value, onText, onPick, options, placeholder, hint, error, empty, loading, icon, onEnter, footer, autoFocus }: {
  label: string; value: string; onText: (v: string) => void; onPick: (o: ComboOption) => void; options: ComboOption[];
  placeholder?: string; hint?: ReactNode; error?: string; empty?: string; loading?: boolean; icon?: ReactNode;
  /** Enter with no highlighted option (e.g. use the typed text). */
  onEnter?: () => void; footer?: ReactNode; autoFocus?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => { setActive(-1); }, [options.length, value]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const pick = (o: ComboOption) => { onPick(o); setOpen(false); };
  const show = open && (options.length > 0 || Boolean(empty && value.trim().length >= 2) || Boolean(footer));
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;

  let lastGroup: string | undefined;
  return (
    <div ref={wrap} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-semibold text-fg">{label}</label>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden>{icon}</span>}
        <input
          id={id} role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off" autoFocus={autoFocus}
          aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined} aria-invalid={Boolean(error) || undefined} aria-describedby={describedBy}
          value={value} placeholder={placeholder} maxLength={80}
          onChange={(e) => { onText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(options.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
            else if (e.key === 'Enter') {
              if (open && active >= 0 && options[active]) { e.preventDefault(); pick(options[active]!); }
              else if (onEnter) { e.preventDefault(); onEnter(); setOpen(false); }
            } else if (e.key === 'Escape') setOpen(false);
          }}
          className={cx('input-base', Boolean(icon) && 'pl-9', loading && 'pr-9', error && 'border-danger focus:border-danger focus:ring-danger/30')}
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />}
      </div>
      {show && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label}
          className="absolute inset-x-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-pop">
          {options.map((o, i) => {
            const head = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            return (
              <li key={o.key} role="presentation">
                {head && <div className="px-3.5 pb-1 pt-2.5 text-2xs font-semibold uppercase tracking-[0.12em] text-muted" aria-hidden>{head}</div>}
                <div id={`${id}-o${i}`} data-i={i} role="option" aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setActive(i)}
                  className={cx('flex cursor-pointer items-baseline justify-between gap-3 px-3.5 py-2 text-sm', i === active ? 'bg-primary-soft text-primary' : 'text-fg')}>
                  <span className="min-w-0 truncate">{o.label}</span>
                  {o.sub && <span className="shrink-0 text-xs text-muted">{o.sub}</span>}
                </div>
              </li>
            );
          })}
          {options.length === 0 && empty && <li role="presentation" className="px-3.5 py-2.5 text-sm text-muted">{empty}</li>}
          {footer && <li role="presentation" className="border-t border-border">{footer}</li>}
        </ul>
      )}
      {error ? <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p>
        : hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
