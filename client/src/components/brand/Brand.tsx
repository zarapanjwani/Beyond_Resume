import { Link } from 'react-router-dom';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';

/**
 * The Beyond Resume logo mark (a document with a rising stair arrow), cut from the owner's logo file.
 * The mark is navy and green, so on dark surfaces it sits on a small white tile to stay readable.
 */
export function Monogram({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', onDark ? 'bg-white p-1 shadow-sm' : 'dark:bg-white dark:p-1', className)} aria-hidden>
      <img src="/brand/logo-mark.png" alt="" width={36} height={36} className="h-full w-full object-contain" decoding="async" draggable={false} />
    </span>
  );
}

/** Logo mark plus the wordmark, optionally with the tagline underneath (as in the logo file). */
export function Brand({ to = '/', className, tone = 'default', tagline = false }: { to?: string; className?: string; tone?: 'default' | 'light'; tagline?: boolean }) {
  const light = tone === 'light';
  const name = cx('font-sans text-[1.1rem] font-bold leading-none tracking-[-0.02em] min-[400px]:text-[1.25rem]', light ? 'text-sidebar-fg' : 'text-brand-navy dark:text-fg');
  return (
    <Link to={to} className={cx('group inline-flex items-center gap-2.5 rounded-lg', className)} aria-label={tagline ? `${S.common.appName}: ${S.common.tagline}` : S.common.appName}>
      <Monogram onDark={light} className="transition-transform duration-300 group-hover:-translate-y-0.5" />
      {tagline ? (
        <span className="flex flex-col gap-1 whitespace-nowrap">
          <span className={name}>{S.common.appName}</span>
          <span className={cx('hidden text-[0.72rem] font-medium leading-none tracking-[0.02em] min-[400px]:block', light ? 'text-sidebar-fg/75' : 'text-brand-navy/80 dark:text-muted')}>{S.common.tagline}</span>
        </span>
      ) : (
        <span className={name}>{S.common.appName}</span>
      )}
    </Link>
  );
}
