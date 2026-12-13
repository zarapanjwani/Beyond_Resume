import { useState, type KeyboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { S } from '@/content/strings';
import { Field } from '@/components/ui';
import { cx } from '@/utils/format';

/** Editable chips. Enter, comma or the plus button adds. Duplicates (case-insensitive) are ignored. */
export function ChipInput({ label, value, onChange, placeholder, hint, max = 100, itemMax = 60, error, addLabel }: { label?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; hint?: string; max?: number; itemMax?: number; error?: string; addLabel?: string }) {
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(',').map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (parts.length === 0) return;
    const next = [...value];
    for (const p of parts) if (p.length <= itemMax && next.length < max && !next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); }
    else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  };
  return (
    <Field label={label} error={error} hint={hint}>
      {({ id, describedBy, invalid }) => (
        <div className={cx('flex flex-wrap items-center gap-2 rounded-xl border bg-surface p-2 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30', invalid ? 'border-danger' : 'border-border')}>
          {value.map((v) => (
            <span key={v} className="chip max-w-full border-primary/15 bg-primary-soft py-1 pl-3 pr-1.5 text-primary">
              <span className="min-w-0 break-words">{v}</span>
              <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`${S.common.remove} ${v}`} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition hover:bg-primary/15"><X className="h-3 w-3" aria-hidden /></button>
            </span>
          ))}
          <input id={id} aria-describedby={describedBy} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={() => add(text)} placeholder={value.length ? '' : placeholder} maxLength={itemMax + 5}
            className="min-w-[8rem] flex-1 bg-transparent px-1.5 py-1 text-sm text-fg outline-none placeholder:text-muted/70" />
          <button type="button" onClick={() => add(text)} disabled={!text.trim()} aria-label={addLabel ?? S.common.add} className="flex h-7 w-7 items-center justify-center rounded-lg text-primary transition hover:bg-primary-soft disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden /></button>
        </div>
      )}
    </Field>
  );
}
