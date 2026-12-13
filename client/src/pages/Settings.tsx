import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Download, KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, ConfirmDialog, ErrorState, IconTile, Input, InlineNotice, Modal, PageHeader, PasswordInput, Skeleton, useToast } from '@/components/ui';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type ThemePref } from '@/context/ThemeContext';
import { api, ApiError } from '@/services/api';
import { keys } from '@/services/queries';
import { checkPassword } from '@/utils/password';
import { downloadTextFile } from '@/utils/files';
import { cx } from '@/utils/format';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

type CodeStatus = { remaining: number; total: number; warnLow: boolean };
const Section = ({ title, children, tone }: { title: string; children: React.ReactNode; tone?: 'danger' }) => (
  <section className={cx('card p-5 sm:p-7', tone === 'danger' && 'border-danger/40')}><h2 className={cx('ledger-rule mb-4', tone === 'danger' && 'text-danger')}>{title}</h2>{children}</section>
);

export default function Settings() {
  useDocumentTitle(S.settings.title);
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { user, setUser, logoutAll, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  /* name */
  const [name, setName] = useState(user?.name ?? '');
  const [nameErr, setNameErr] = useState('');
  useEffect(() => setName(user?.name ?? ''), [user?.name]);
  const saveName = useMutation({
    mutationFn: () => api.patch<{ user: NonNullable<typeof user> }>('/me', { name }),
    onSuccess: (d) => { setUser(d.user); toast.success(S.settings.nameSaved); setNameErr(''); },
    onError: (e) => setNameErr(e instanceof ApiError ? e.fields.name ?? e.message : errorText(e)),
  });

  /* theme: saved locally (no flash) and to the profile */
  const pickTheme = (t: ThemePref) => { setTheme(t); api.patch('/me', { theme: t }).catch(() => undefined); };

  /* password */
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwErr, setPwErr] = useState<Record<string, string>>({});
  const changePw = useMutation({
    mutationFn: () => api.post('/me/change-password', pw),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '', confirmPassword: '' }); setPwErr({}); toast.success(S.settings.passwordChanged); },
    onError: (e) => { if (e instanceof ApiError) setPwErr({ ...e.fields, ...(Object.keys(e.fields).length ? {} : { currentPassword: e.message }) }); else toast.error(errorText(e)); },
  });
  function submitPw(e: FormEvent) {
    e.preventDefault();
    const f: Record<string, string> = {};
    if (!pw.currentPassword) f.currentPassword = 'Enter your current password.';
    if (checkPassword(pw.newPassword, user?.name ?? '', user?.email ?? '').some((r) => !r.ok)) f.newPassword = 'Your password does not meet all the rules below.';
    if (pw.newPassword !== pw.confirmPassword) f.confirmPassword = S.auth.matchError;
    setPwErr(f);
    if (!Object.keys(f).length) changePw.mutate();
  }

  /* recovery codes */
  const codes = useQuery({ queryKey: ['recovery-status'], queryFn: () => api.get<CodeStatus>('/me/recovery-codes/status') });
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenPw, setRegenPw] = useState('');
  const [regenErr, setRegenErr] = useState('');
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const regen = useMutation({
    mutationFn: () => api.post<{ recoveryCodes: string[] }>('/me/recovery-codes/regenerate', { password: regenPw }),
    onSuccess: (d) => { setNewCodes(d.recoveryCodes); setRegenOpen(false); setRegenPw(''); setRegenErr(''); setSaved(false); qc.invalidateQueries({ queryKey: ['recovery-status'] }); },
    onError: (e) => setRegenErr(e instanceof ApiError ? e.fields.password ?? e.message : errorText(e)),
  });

  /* sessions + delete */
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [del, setDel] = useState({ confirm: '', password: '' });
  const [delErr, setDelErr] = useState('');
  const doLogoutAll = useMutation({ mutationFn: () => logoutAll(), onSuccess: () => navigate('/login', { replace: true }) });
  const doDelete = useMutation({
    mutationFn: () => api.del('/me', del),
    onSuccess: async () => { qc.clear(); await logout().catch(() => undefined); navigate('/login', { replace: true }); },
    onError: (e) => setDelErr(e instanceof ApiError ? e.fields.password ?? e.fields.confirm ?? e.message : errorText(e)),
  });
  void keys;

  const copyNew = async () => { try { await navigator.clipboard.writeText(newCodes!.join('\n')); toast.success(S.common.copied); } catch { toast.error('Could not copy. Please copy the codes manually.'); } };

  return (
    <>
      <PageHeader title={S.settings.title} />
      <div className="mx-auto max-w-3xl space-y-6">
        <Section title={S.settings.profileTitle}>
          <form onSubmit={(e) => { e.preventDefault(); saveName.mutate(); }} className="space-y-4" noValidate>
            <Input label={S.settings.name} value={name} onChange={(e) => setName(e.target.value)} error={nameErr} maxLength={60} />
            <Input label={S.settings.emailReadOnly} value={user?.email ?? ''} readOnly disabled />
            <Button type="submit" loading={saveName.isPending} disabled={name.trim() === user?.name}>{S.settings.saveName}</Button>
          </form>
        </Section>

        <Section title={S.settings.themeTitle}>
          <p className="mb-3 text-sm text-muted">{S.settings.themeBody}</p>
          <div role="radiogroup" aria-label={S.settings.themeTitle} className="grid grid-cols-3 gap-2">
            {([['light', Sun], ['dark', Moon], ['system', Monitor]] as const).map(([t, Icon]) => (
              <button key={t} role="radio" aria-checked={theme === t} onClick={() => pickTheme(t)} className={cx('option flex flex-col items-center gap-2 p-4', theme === t && 'option-selected')}>
                <Icon className="h-5 w-5" aria-hidden />{S.common.theme[t]}
              </button>
            ))}
          </div>
        </Section>

        <Section title={S.settings.passwordTitle}>
          <p className="mb-4 text-sm text-muted">{S.settings.passwordBody}</p>
          <form onSubmit={submitPw} className="space-y-4" noValidate>
            <PasswordInput label={S.settings.currentPassword} autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((s) => ({ ...s, currentPassword: e.target.value }))} error={pwErr.currentPassword} />
            <PasswordInput label={S.settings.newPassword} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((s) => ({ ...s, newPassword: e.target.value }))} error={pwErr.newPassword} />
            <PasswordChecklist password={pw.newPassword} name={user?.name ?? ''} email={user?.email ?? ''} />
            <PasswordInput label={S.settings.confirmPassword} autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw((s) => ({ ...s, confirmPassword: e.target.value }))} error={pwErr.confirmPassword} />
            <Button type="submit" loading={changePw.isPending}>{S.settings.changeButton}</Button>
          </form>
        </Section>

        <Section title={S.settings.codesTitle}>
          <p className="mb-3 text-sm text-muted">{S.settings.codesBody}</p>
          {codes.isLoading ? <Skeleton className="h-16" /> : codes.isError ? <ErrorState onRetry={() => codes.refetch()} className="py-4" /> : (
            <div className="space-y-3">
              <div className="flex items-center gap-3"><IconTile tone={codes.data!.warnLow ? 'warning' : 'gilt'}><KeyRound className="h-5 w-5" aria-hidden /></IconTile><span className="font-semibold">{S.settings.codesRemaining(codes.data!.remaining, codes.data!.total)}</span></div>
              {codes.data!.warnLow && <InlineNotice tone="warning">{S.settings.codesLowWarning}</InlineNotice>}
              <Button variant="secondary" onClick={() => setRegenOpen(true)}>{S.settings.codesRegenerate}</Button>
            </div>
          )}
        </Section>

        <Section title={S.settings.sessionsTitle}>
          <p className="mb-3 text-sm text-muted">{S.settings.sessionsBody}</p>
          <Button variant="secondary" icon={<LogOut className="h-4 w-4" />} onClick={() => setLogoutAllOpen(true)}>{S.settings.logoutAll}</Button>
        </Section>

        <Section title={S.settings.privacyTitle}>
          <div className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden /><p className="text-sm text-muted">{S.settings.privacyBody}</p></div>
          <div className="mt-3 flex gap-4 text-sm"><Link to="/privacy" className="link">{S.auth.privacy}</Link><Link to="/terms" className="link">{S.auth.terms}</Link></div>
        </Section>

        <Section title={S.settings.dangerTitle} tone="danger">
          <p className="mb-3 text-sm text-muted">{S.settings.dangerBody}</p>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDelOpen(true)}>{S.settings.deleteButton}</Button>
        </Section>
      </div>

      <Modal open={regenOpen} onClose={() => setRegenOpen(false)} title={S.settings.codesRegenerateTitle} size="sm"
        footer={<><Button variant="secondary" onClick={() => setRegenOpen(false)}>{S.common.cancel}</Button><Button onClick={() => regen.mutate()} loading={regen.isPending} disabled={!regenPw}>{S.settings.codesRegenerate}</Button></>}>
        <p className="mb-4 text-sm text-muted">{S.settings.codesRegenerateBody}</p>
        <PasswordInput label={S.auth.password} autoComplete="current-password" value={regenPw} onChange={(e) => setRegenPw(e.target.value)} error={regenErr} />
      </Modal>

      <Modal open={newCodes !== null} onClose={() => undefined} dismissible={false} title={S.settings.codesNew} size="sm"
        footer={<Button disabled={!saved} onClick={() => setNewCodes(null)}>{S.common.close}</Button>}>
        <InlineNotice tone="warning" className="mb-4">{S.auth.codesWarning}</InlineNotice>
        <ul className="grid gap-2 sm:grid-cols-2">{newCodes?.map((c) => <li key={c} className="select-all rounded-xl border border-border bg-surface-2 px-3 py-2 text-center font-mono text-sm">{c}</li>)}</ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<Copy className="h-4 w-4" />} onClick={copyNew}>{S.auth.codesCopy}</Button>
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={() => downloadTextFile('recovery-codes.txt', `${S.auth.codesFileHeader}\n\n${newCodes?.join('\n')}\n`)}>{S.auth.codesDownload}</Button>
        </div>
        <label className="mt-4 flex items-center gap-2.5 text-sm"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--primary))]" />{S.auth.codesSaved}</label>
      </Modal>

      <ConfirmDialog open={logoutAllOpen} title={S.settings.logoutAllTitle} message={S.settings.logoutAllBody} confirmLabel={S.settings.logoutAll} loading={doLogoutAll.isPending} onConfirm={() => doLogoutAll.mutate()} onClose={() => setLogoutAllOpen(false)} />

      <ConfirmDialog open={delOpen} danger title={S.settings.deleteTitle} message={S.settings.deleteBody} confirmLabel={S.settings.deleteFinal} loading={doDelete.isPending} confirmDisabled={del.confirm !== 'DELETE' || !del.password}
        onConfirm={() => doDelete.mutate()} onClose={() => { setDelOpen(false); setDel({ confirm: '', password: '' }); setDelErr(''); }}>
        <div className="mt-4 space-y-3">
          <Input label={S.settings.deleteType} value={del.confirm} onChange={(e) => setDel((s) => ({ ...s, confirm: e.target.value }))} autoComplete="off" />
          <PasswordInput label={S.auth.password} autoComplete="current-password" value={del.password} onChange={(e) => setDel((s) => ({ ...s, password: e.target.value }))} error={delErr} />
        </div>
      </ConfirmDialog>
    </>
  );
}
