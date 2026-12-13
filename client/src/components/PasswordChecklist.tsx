import { Check, Circle } from 'lucide-react';
import { S } from '@/content/strings';
import { checkPassword, strength } from '@/utils/password';
import { cx } from '@/utils/format';

/** Live rules checklist plus strength meter (PRD 7.1). */
export function PasswordChecklist({ password, name, email }: { password: string; name: string; email: string }) {
  const rules = checkPassword(password, name, email);
  const level = strength(password, rules);
  const labels = ['', S.auth.strength.weak, S.auth.strength.good, S.auth.strength.strong];
  const colors = ['bg-surface-2', 'bg-danger', 'bg-warning', 'bg-success'];
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-2/50 p-3.5" aria-live="polite">
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs"><span className="text-muted">{S.auth.strength.label}</span><span className="font-semibold">{labels[level]}</span></div>
        <div className="flex gap-1" aria-hidden>{[1, 2, 3].map((i) => <div key={i} className={cx('h-1.5 flex-1 rounded-full transition-colors', level >= i ? colors[level] : 'bg-border')} />)}</div>
      </div>
      <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
        {rules.map((r) => (
          <li key={r.key} className={cx('flex items-center gap-2', r.ok ? 'text-success' : 'text-muted')}>
            {r.ok ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            <span>{S.auth.passwordRules[r.key]}<span className="sr-only">{r.ok ? ' (done)' : ' (not done)'}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
