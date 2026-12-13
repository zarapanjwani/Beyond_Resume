import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

type FieldProps = { label?: string; error?: string; hint?: string; children: (p: { id: string; describedBy?: string; invalid: boolean }) => ReactNode; className?: string; optional?: boolean };

/** Label + control + inline error (PRD 3: errors under the field). */
export function Field({ label, error, hint, children, className, optional }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 flex items-center justify-between text-[0.8125rem] font-semibold text-fg">
          <span>{label}</span>
          {optional && <span className="text-xs font-normal text-muted">{S.common.optional}</span>}
        </label>
      )}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & { label?: string; error?: string; hint?: string; optionalLabel?: boolean };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, optionalLabel, className, ...rest }, ref) {
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optionalLabel}>
      {({ id, describedBy, invalid }) => <input ref={ref} id={id} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cx('input-base', invalid && 'border-danger focus:border-danger focus:ring-danger/30')} {...rest} />}
    </Field>
  );
});

export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(function PasswordInput({ label, error, hint, className, ...rest }, ref) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input ref={ref} id={id} type={show ? 'text' : 'password'} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cx('input-base pr-11', invalid && 'border-danger')} {...rest} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? S.common.hidePassword : S.common.showPassword} aria-pressed={show} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      )}
    </Field>
  );
});

type TAProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'children'> & { label?: string; error?: string; hint?: string; counter?: number; optionalLabel?: boolean };
export const Textarea = forwardRef<HTMLTextAreaElement, TAProps>(function Textarea({ label, error, hint, counter, optionalLabel, className, value, ...rest }, ref) {
  const len = typeof value === 'string' ? value.length : 0;
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optionalLabel}>
      {({ id, describedBy, invalid }) => (
        <div>
          <textarea ref={ref} id={id} value={value} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cx('input-base min-h-[96px] resize-y', invalid && 'border-danger')} {...rest} />
          {counter ? <p className={cx('mt-1 text-right text-xs', len > counter ? 'text-danger' : 'text-muted')} aria-live="off">{len}/{counter}</p> : null}
        </div>
      )}
    </Field>
  );
});

type SelProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & { label?: string; error?: string; hint?: string; options: Array<{ value: string; label: string }>; placeholder?: string };
export const Select = forwardRef<HTMLSelectElement, SelProps>(function Select({ label, error, hint, options, placeholder, className, ...rest }, ref) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select ref={ref} id={id} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cx('input-base appearance-none pr-9', invalid && 'border-danger')} {...rest}>
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        </div>
      )}
    </Field>
  );
});

export function Checkbox({ label, error, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; error?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input id={id} type="checkbox" aria-invalid={Boolean(error) || undefined} className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-[rgb(var(--primary))]" {...rest} />
        <span>{label}</span>
      </label>
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
