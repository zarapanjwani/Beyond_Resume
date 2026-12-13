import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { S } from '@/content/strings';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button, Input, InlineNotice, PasswordInput } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { errorText } from '@/hooks/useApiError';

export default function Login() {
  useDocumentTitle(S.auth.loginButton);
  const { login } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const state = loc.state as { from?: string; reset?: boolean; expired?: boolean } | null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const f: Record<string, string> = {};
    if (!email.trim()) f.email = 'Enter your email address.';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = 'This email looks wrong. Check for a missing @ or dot.';
    if (!password) f.password = 'Enter your password.';
    setFields(f);
    setError('');
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await login(email.trim(), password);
      // Only same-site paths: "//host", "/\host" and control characters could turn into an open redirect.
      const from = state?.from;
      const safe = typeof from === 'string' && /^\/(?![/\\])/.test(from) && !/[\\\u0000-\u001f]/.test(from) && from !== '/login';
      navigate(safe ? from : '/dashboard', { replace: true });
    } catch (err) {
      // Field-level problems (wrong email, wrong password) show under that field; anything else shows on top.
      const hasFields = err instanceof ApiError && Object.keys(err.fields).length > 0;
      setError(hasFields ? '' : errorText(err));
      if (err instanceof ApiError) setFields(err.fields);
      if (hasFields && (err as ApiError).fields.password) setPassword('');
    } finally { setBusy(false); }
  }

  return (
    <AuthLayout title={S.auth.loginTitle} subtitle={S.auth.loginSub} footer={<>{S.auth.noAccount} <Link to="/register" className="link">{S.auth.createOne}</Link></>}>
      {state?.reset && <InlineNotice tone="success" className="mb-5">{S.auth.resetSuccess}</InlineNotice>}
      {state?.expired && <InlineNotice tone="warning" className="mb-5">{S.auth.sessionExpiredNote}</InlineNotice>}
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <InlineNotice tone="danger">{error}</InlineNotice>}
        <Input label={S.auth.email} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} autoFocus />
        <PasswordInput label={S.auth.password} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} />
        <div className="text-right text-sm"><Link to="/forgot-password" className="link text-sm">{S.auth.forgot}</Link></div>
        <Button type="submit" size="lg" block loading={busy}>{busy ? S.auth.loggingIn : S.auth.loginButton}</Button>
      </form>
    </AuthLayout>
  );
}
