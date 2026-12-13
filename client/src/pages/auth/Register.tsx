import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { S } from '@/content/strings';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button, Checkbox, Input, InlineNotice, PasswordInput } from '@/components/ui';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { checkPassword } from '@/utils/password';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { errorText } from '@/hooks/useApiError';
import { useContact } from '@/components/layout/Contact';

const NAME_RE = /^\p{L}[\p{L} .'-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Register() {
  useDocumentTitle(S.auth.registerButton);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [v, setV] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const config = useContact();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  function validate() {
    const f: Record<string, string> = {};
    const name = v.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 60) f.name = 'Name must be 2 to 60 characters.';
    else if (!NAME_RE.test(name)) f.name = 'Name can only contain letters, spaces, dots, hyphens and apostrophes.';
    if (!EMAIL_RE.test(v.email.trim())) f.email = 'Enter a valid email address.';
    if (checkPassword(v.password, name, v.email).some((r) => !r.ok)) f.password = 'Your password does not meet all the rules below.';
    if (v.password !== v.confirmPassword) f.confirmPassword = S.auth.matchError;
    if (!terms) f.acceptTerms = S.auth.termsRequired;
    return f;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const f = validate();
    setFields(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await register({ name: v.name.trim(), email: v.email.trim(), password: v.password, confirmPassword: v.confirmPassword, acceptTerms: true });
      navigate('/recovery-codes', { replace: true });
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiError) setFields(err.fields);
    } finally { setBusy(false); }
  }

  if (config.data && config.data.registrationOpen === false) return (
    <AuthLayout title={S.auth.registerTitle} footer={<>{S.auth.haveAccount} <Link to="/login" className="link">{S.auth.logInLink}</Link></>}>
      <InlineNotice tone="warning">{S.auth.signupsClosed}</InlineNotice>
    </AuthLayout>
  );

  return (
    <AuthLayout title={S.auth.registerTitle} subtitle={S.auth.registerSub} wide footer={<>{S.auth.haveAccount} <Link to="/login" className="link">{S.auth.logInLink}</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <InlineNotice tone="danger">{error}</InlineNotice>}
        <Input label={S.auth.fullName} autoComplete="name" value={v.name} onChange={set('name')} error={fields.name} autoFocus />
        <Input label={S.auth.email} type="email" autoComplete="email" inputMode="email" value={v.email} onChange={set('email')} error={fields.email} />
        <PasswordInput label={S.auth.password} autoComplete="new-password" value={v.password} onChange={set('password')} error={fields.password} />
        <PasswordChecklist password={v.password} name={v.name} email={v.email} />
        <PasswordInput label={S.auth.confirmPassword} autoComplete="new-password" value={v.confirmPassword} onChange={set('confirmPassword')} error={fields.confirmPassword} />
        <Checkbox checked={terms} onChange={(e) => setTerms(e.target.checked)} error={fields.acceptTerms}
          label={<>{S.auth.termsPrefix} <Link to="/terms" target="_blank" className="link">{S.auth.terms}</Link> {S.auth.and} <Link to="/privacy" target="_blank" className="link">{S.auth.privacy}</Link></>} />
        <Button type="submit" size="lg" block loading={busy}>{busy ? S.auth.registering : S.auth.registerButton}</Button>
      </form>
    </AuthLayout>
  );
}
