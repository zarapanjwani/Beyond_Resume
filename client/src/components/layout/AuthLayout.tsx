import type { ReactNode } from 'react';
import { m } from 'motion/react';
import { Brand } from '@/components/brand/Brand';
import { AuthShowcase } from '@/components/layout/AuthShowcase';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

/** Login, register and recovery. Left (most of the screen): an animated preview of the app with live-typed code; right: the form. */
export function AuthLayout({ title, subtitle, children, footer, wide }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.35fr_1fr] xl:grid-cols-[1.6fr_1fr]">
      <aside className="relative hidden lg:block" aria-label="Beyond Resume preview">
        <div className="sticky top-0 h-screen"><AuthShowcase /></div>
      </aside>
      <main id="main" className="relative flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="absolute right-4 top-4 sm:right-6 sm:top-6"><ThemeToggle /></div>
        <div className={wide ? 'relative w-full max-w-lg' : 'relative w-full max-w-md'}>
          <Brand className="mb-10 lg:hidden" tagline />
          <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="text-[2.2rem] leading-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-[0.95rem] text-muted">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-7 border-t border-border pt-6 text-center text-sm text-muted">{footer}</div>}
          </m.div>
        </div>
      </main>
    </div>
  );
}
