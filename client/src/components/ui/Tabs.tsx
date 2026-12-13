import type { ReactNode } from 'react';
import { cx } from '@/utils/format';

export type TabItem<T extends string> = { id: T; label: string; badge?: ReactNode };

/** Ledger tabs: labels on a hairline, the active one underlined in gilt. Arrow keys move between tabs. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: Array<TabItem<T>>; value: T; onChange: (v: T) => void; label: string }) {
  const move = (dir: 1 | -1, i: number) => onChange(tabs[(i + dir + tabs.length) % tabs.length]!.id);
  return (
    <div role="tablist" aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((t, i) => {
        const on = value === t.id;
        return (
          <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={on} aria-controls={`panel-${t.id}`} tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); move(1, i); } if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1, i); } }}
            className={cx('relative -mb-px flex items-center justify-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors',
              on ? 'text-fg' : 'text-muted hover:text-fg')}>
            {t.label}{t.badge}
            <span aria-hidden className={cx('absolute inset-x-2 bottom-0 h-[2px] origin-center rounded-full bg-gilt transition-transform duration-300 ease-ledger', on ? 'scale-x-100' : 'scale-x-0')} />
          </button>
        );
      })}
    </div>
  );
}
export const TabPanel = ({ id, value, children }: { id: string; value: string; children: ReactNode }) =>
  value === id ? <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className="animate-fade-in">{children}</div> : null;
