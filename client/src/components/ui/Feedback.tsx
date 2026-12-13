import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Inbox, Loader2 } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';
import { Button } from './Button';
import { CountUp } from './Motion';

export const Skeleton = ({ className }: { className?: string }) => <div className={cx('skeleton', className)} aria-hidden />;
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cx('h-5 w-5 animate-spin text-primary', className)} aria-label={S.common.loading} />;

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'gilt' | 'oxblood';
const tones: Record<Tone, string> = {
  neutral: 'border-border bg-surface-2 text-muted', primary: 'border-primary/15 bg-primary-soft text-primary', success: 'border-success/20 bg-success-soft text-success',
  warning: 'border-warning/20 bg-warning-soft text-warning', danger: 'border-danger/20 bg-danger-soft text-danger', gilt: 'border-gilt/40 bg-gilt-soft text-gilt-ink', oxblood: 'border-oxblood/20 bg-oxblood-soft text-oxblood',
};
export const Badge = ({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>
);

/** Square icon holder. One component instead of the many hand-sized copies. */
export function IconTile({ children, size = 'md', tone = 'primary', className }: { children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; tone?: 'primary' | 'solid' | 'gilt' | 'danger' | 'warning' | 'success' | 'neutral'; className?: string }) {
  const s = { sm: 'h-8 w-8 rounded-lg', md: 'h-10 w-10 rounded-xl', lg: 'h-12 w-12 rounded-2xl', xl: 'h-14 w-14 rounded-2xl' }[size];
  const t = {
    primary: 'bg-primary-soft text-primary', solid: 'bg-primary text-primary-fg', gilt: 'bg-gilt-soft text-gilt-ink ring-1 ring-inset ring-gilt/40',
    danger: 'bg-danger-soft text-danger', warning: 'bg-warning-soft text-warning', success: 'bg-success-soft text-success', neutral: 'bg-surface-2 text-muted',
  }[tone];
  return <span className={cx('flex shrink-0 items-center justify-center', s, t, className)} aria-hidden>{children}</span>;
}

/** Small gilt seal: a completed or verified mark. */
export const Seal = ({ className, label }: { className?: string; label?: string }) => (
  <svg viewBox="0 0 24 24" className={cx('h-5 w-5', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <path d="M12 1.8l2.1 1.6 2.6-.2.9 2.5 2.3 1.2-.5 2.6 1.3 2.3-1.8 1.9.1 2.6-2.5.8-1.3 2.3-2.6-.6L12 22.2l-1.6-1.4-2.6.6-1.3-2.3-2.5-.8.1-2.6-1.8-1.9 1.3-2.3-.5-2.6L5.4 5.7l.9-2.5 2.6.2z" fill="rgb(var(--gilt))" />
    <circle cx="12" cy="12" r="6.6" fill="none" stroke="rgb(var(--primary-fg))" strokeOpacity=".55" strokeWidth=".8" />
    <path d="M8.9 12.2l2.1 2.1 4.1-4.4" fill="none" stroke="rgb(20 24 20)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function EmptyState({ title = S.common.emptyTitle, message, action, icon }: { title?: string; message?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="relative mb-5">
        <span className="absolute -inset-2 rounded-3xl border border-dashed border-rule" aria-hidden />
        <IconTile size="xl" tone="gilt">{icon ?? <Inbox className="h-6 w-6" aria-hidden />}</IconTile>
      </div>
      <h3 className="font-serif text-lg font-normal">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-muted">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = S.common.errorTitle, message, onRetry, className }: { title?: string; message?: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <IconTile size="xl" tone="danger" className="mb-4"><AlertTriangle className="h-6 w-6" aria-hidden /></IconTile>
      <h3 className="font-serif text-lg font-normal">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-muted">{message ?? S.common.somethingWrong}</p>
      {onRetry && <Button variant="secondary" className="mt-5" onClick={onRetry}>{S.common.retry}</Button>}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label, tone = 'primary', className }: { value: number; max?: number; label?: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'gilt'; className?: string }) {
  const pct = Math.max(0, Math.min(100, max === 0 ? 0 : (value / max) * 100));
  const color = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', gilt: 'bg-gilt' }[tone];
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx('h-full rounded-full transition-[width] duration-700 ease-ledger', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Tone for a 0-100 score, shared by every score display. */
export const scoreToneOf = (n: number) => (n >= 70 ? 'success' : n >= 40 ? 'warning' : 'danger') as 'success' | 'warning' | 'danger';

export const InlineNotice = ({ tone = 'warning', children, className }: { tone?: 'warning' | 'danger' | 'success' | 'primary'; children: ReactNode; className?: string }) => (
  <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('rounded-xl border-l-[3px] px-4 py-3 text-sm', { warning: 'border-warning bg-warning-soft text-warning', danger: 'border-danger bg-danger-soft text-danger', success: 'border-success bg-success-soft text-success', primary: 'border-primary bg-primary-soft text-primary' }[tone], className)}>{children}</div>
);

export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="group mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted transition hover:text-fg">
    <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />{children}
  </Link>
);

export const PageHeader = ({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) => (
  <div className="ledger-rule mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0 animate-fade-in">
      {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
      <h1>{title}</h1>
      {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-muted">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

/** Section heading inside a page: serif title, optional muted sub-line and right-side slot. */
export const SectionTitle = ({ id, title, sub, right, className }: { id?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string }) => (
  <div className={cx('mb-4 flex items-end justify-between gap-3', className)}>
    <div className="min-w-0"><h2 id={id}>{title}</h2>{sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}</div>
    {right}
  </div>
);

/** Stat tile: label, value, optional sub-line and icon. Becomes a link when `to` is given. */
export function Stat({ label, value, sub, icon, to, className }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; to?: string; className?: string }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2"><span className="text-xs font-medium text-muted">{label}</span>{icon && <IconTile size="sm">{icon}</IconTile>}</div>
      <div className="mt-3 min-w-0"><div className="stat-num truncate text-[1.75rem] text-fg">{typeof value === 'number' ? <CountUp value={value} /> : value}</div>{sub && <div className="mt-1 truncate text-xs text-muted">{sub}</div>}</div>
    </>
  );
  const cls = cx('card group flex flex-col p-4', to && 'card-interactive', className);
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** The big framed score used by the JD result and interview report. */
export function ScoreTile({ label, score, badge, note, className }: { label: string; score: number; badge?: ReactNode; note?: ReactNode; className?: string }) {
  const tone = scoreToneOf(score);
  return (
    <div className={cx('card card-framed flex flex-col items-center justify-center p-7 text-center', className)}>
      <div className="eyebrow">{label}</div>
      <div className={cx('stat-num my-3 text-6xl', { success: 'text-success', warning: 'text-warning', danger: 'text-danger' }[tone])}><CountUp value={score} /></div>
      {badge}
      {note && <div className="mt-2 text-xs text-muted">{note}</div>}
    </div>
  );
}
