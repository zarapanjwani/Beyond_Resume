import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from '@/utils/format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gilt';
type Size = 'sm' | 'md' | 'lg';
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode; /** why the button is disabled, shown as a tooltip and read by screen readers */ disabledReason?: string; block?: boolean };

/** Shared look so links styled as buttons match real buttons. */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string | false) => cx(
  'group/btn relative inline-flex shrink-0 select-none items-center justify-center rounded-xl font-semibold tracking-[0.005em] transition duration-200 ease-ledger active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
  variants[variant], sizes[size], extra,
);

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-primary-fg shadow-[0_1px_0_rgb(255_255_255/0.08)_inset,0_1px_2px_rgb(var(--shadow)/0.2)] hover:shadow-lift hover:brightness-[1.12] disabled:hover:shadow-none disabled:hover:brightness-100',
  secondary: 'border border-border bg-surface text-fg shadow-card hover:border-primary/40 hover:bg-surface-2',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-danger text-danger-fg hover:brightness-110',
  gilt: 'bg-gilt text-[rgb(20_24_20)] shadow-[0_1px_0_rgb(255_255_255/0.25)_inset] hover:brightness-105 hover:shadow-lift',
};
const sizes: Record<Size, string> = { sm: 'h-8 gap-1.5 px-3 text-xs', md: 'h-10 gap-2 px-4 text-sm', lg: 'h-12 gap-2 px-6 text-[0.95rem]' };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, disabled, disabledReason, block, className, children, type = 'button', ...rest }, ref,
) {
  const off = disabled || loading;
  return (
    <button
      ref={ref}
      type={type}
      disabled={off}
      aria-busy={loading || undefined}
      title={disabled && disabledReason ? disabledReason : rest.title}
      className={buttonClass(variant, size, cx(block && 'w-full', className))}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});
