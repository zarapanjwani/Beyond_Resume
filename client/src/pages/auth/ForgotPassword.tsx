import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { S } from '@/content/strings';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button, Input, InlineNotice, PasswordInput } from '@/components/ui';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { api, ApiError } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { checkPassword } from '@/utils/password';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { errorText } from '@/hooks/useApiError';
import type { User } from '@/services/types';

const CODE_LEN = 20;
const clean = (c: string) => c.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const formatCode = (c: string) => (clean(c).match(/.{1,5}/g) ?? []).join('-');
/** Accept the new 20-character codes and the older 12-character ones. */
const codeShapeOk = (c: string) => [CODE_LEN, 12].includes(clean(c).length);

/** Two steps: prove it is you with email + recovery code, then set a new password and go straight in. */
export default function ForgotPassword() {
  useDocumentTitle(S.auth.forgotTitle);
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [v, setV] = useState({ email: '', code: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const code = clean(v.code).length === 12 ? (clean(v.code).match(/.{1,4}/g) ?? []).join('-') : formatCode(v.code);

  const fail = (err: unknown) => {
    setError(err instanceof ApiError && Object.keys(err.fields).length ? '' : errorText(err));
    if (err instanceof ApiError) {
      setFields(err.fields);
      if (step === 2 && (err.fields.code || err.fields.email)) { setStep(1); setError(err.fields.code ?? err.fields.email ?? ''); }
    }
  };

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const f: Record<string, string> = {};
    if (!v.email.trim()) f.email = 'Enter the email you signed up with.';
    else if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) f.email = 'This email looks wrong. Check for a missing @ or dot.';
    if (!v.code.trim()) f.code = 'Enter one of your recovery codes.';
    else if (!codeShapeOk(v.code)) f.code = S.auth.codeShapeError;
    setFields(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await api.post('/auth/forgot-verify', { email: v.email.trim(), code });
      setFields({});
      setStep(2);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const f: Record<string, string> = {};
    if (!v.newPassword) f.newPassword = 'Enter a new password.';
    else if (checkPassword(v.newPassword, '', v.email).some((r) => !r.ok)) f.newPassword = 'Your new password does not meet all the rules below yet.';
    if (!v.confirmPassword) f.confirmPassword = 'Type the new password again to confirm it.';
    else if (v.newPassword !== v.confirmPassword) f.confirmPassword = S.auth.matchError;
    setFields(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      const d = await api.post<{ user: User }>('/auth/forgot-reset', { email: v.email.trim(), code, newPassword: v.newPassword, confirmPassword: v.confirmPassword });
      setUser(d.user);
      navigate('/dashboard', { replace: true });
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  return (
    <AuthLayout title={S.auth.forgotTitle} subtitle={step === 1 ? S.auth.forgotSub : S.auth.forgotSub2} wide footer={<Link to="/login" className="link">{S.auth.backToLogin}</Link>}>
      {step === 1 ? (
        <form onSubmit={verify} noValidate className="space-y-4">
          {error && <InlineNotice tone="danger">{error}</InlineNotice>}
          <Input label={S.auth.email} type="email" autoComplete="email" inputMode="email" value={v.email} onChange={set('email')} error={fields.email} autoFocus />
          <Input label={S.auth.recoveryCode} hint={S.auth.recoveryCodeHint} autoComplete="off" spellCheck={false} className="font-mono tracking-wider" maxLength={40} value={v.code} onChange={set('code')} error={fields.code} />
          <Button type="submit" size="lg" block loading={busy}>{busy ? S.auth.verifying : S.auth.verifyButton}</Button>
          <p className="text-center text-xs text-muted">{S.auth.noCodesHelp}</p>
        </form>
      ) : (
        <form onSubmit={reset} noValidate className="space-y-4">
          {error && <InlineNotice tone="danger">{error}</InlineNotice>}
          <InlineNotice tone="success" className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden /><span>{v.email.trim()} · <span className="font-mono">{code.slice(0, 5)}-•••••</span></span></InlineNotice>
          <PasswordInput label={S.auth.newPassword} autoComplete="new-password" value={v.newPassword} onChange={set('newPassword')} error={fields.newPassword} autoFocus />
          <PasswordChecklist password={v.newPassword} name="" email={v.email} />
          <PasswordInput label={S.auth.confirmPassword} autoComplete="new-password" value={v.confirmPassword} onChange={set('confirmPassword')} error={fields.confirmPassword} />
          <Button type="submit" size="lg" block loading={busy}>{busy ? S.auth.resetting : S.auth.resetButton}</Button>
          <button type="button" className="link mx-auto block text-sm" onClick={() => { setStep(1); setError(''); setFields({}); }}>{S.auth.changeEmail}</button>
        </form>
      )}
    </AuthLayout>
  );
}
