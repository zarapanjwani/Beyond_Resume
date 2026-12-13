import { AnimatePresence, m } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { S } from '@/content/strings';
import { api } from '@/services/api';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

/**
 * One tap between light and dark. It writes the same preference the Settings
 * page does, locally first so there is no flash, then to the account.
 */
export function ThemeToggle() {
  const { resolved, setTheme } = useTheme();
  const { user } = useAuth();
  const next = resolved === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={() => { setTheme(next); if (user) api.patch('/me', { theme: next }).catch(() => undefined); }}
      aria-label={S.nav.themeTo(S.common.theme[next])}
      title={S.nav.themeTo(S.common.theme[next])}
      className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border bg-surface text-muted shadow-card transition hover:border-gilt/60 hover:text-fg"
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.span key={resolved} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0, transition: { duration: 0.15 } }} className="flex">
          {resolved === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
        </m.span>
      </AnimatePresence>
    </button>
  );
}
