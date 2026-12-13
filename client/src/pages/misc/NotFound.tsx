import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { S } from '@/content/strings';
import { useAuth } from '@/context/AuthContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Brand } from '@/components/brand/Brand';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  useDocumentTitle(S.notFound.title);
  const { user } = useAuth();
  return (
    <main id="main" className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div className="pointer-events-none absolute inset-0 paper-lines opacity-40" aria-hidden />
      <Brand className="relative mb-12" />
      {/* A torn-out page: the number set large in Caslon, a stray route line wandering off it */}
      <m.div className="relative" initial={{ opacity: 0, y: 12, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.7 }}>
        <span className="stat-num block text-[7rem] text-primary sm:text-[9rem]">404</span>
        <svg viewBox="0 0 240 40" className="mx-auto -mt-2 w-56" aria-hidden>
          <m.path d="M6 30 C 50 4, 80 36, 120 18 S 190 6, 232 24" fill="none" stroke="rgb(var(--gilt))" strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.3 }} />
          <circle cx="232" cy="24" r="4" fill="rgb(var(--oxblood))" />
        </svg>
      </m.div>
      <h1 className="relative mt-6">{S.notFound.title}</h1>
      <p className="relative mt-2 max-w-md text-sm text-muted">{S.notFound.body}</p>
      <Link to={user ? '/dashboard' : '/'} className={buttonClass('primary', 'lg', 'relative mt-8')}>{user ? S.notFound.home : S.notFound.toHome}</Link>
    </main>
  );
}
