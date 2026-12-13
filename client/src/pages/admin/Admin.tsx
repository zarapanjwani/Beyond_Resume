import { useCallback, useEffect, useState } from 'react';
import { Head, Wrap, useAdminData } from './parts';
import { DiscoveryTab, JobsTab, RolesTab, SourcesTab } from './DiscoveryAdmin';
import { FlaskConical, LogOut, ShieldCheck, Trash2, Users } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, Checkbox, ConfirmDialog, EmptyState, ErrorState, InlineNotice, Input, PasswordInput, Skeleton, TabPanel, Tabs, useToast } from '@/components/ui';
import { DailyLines } from '@/components/charts/Charts';
import { Monogram } from '@/components/brand/Brand';
import { formatDateTime } from '@/utils/format';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { AdminError, adminApi, type AdminUser, type AuditRow, type ErrorReport, type Overview } from './adminApi';

const t = S.admin;
type Tab = 'overview' | 'users' | 'testUsers' | 'problems' | 'security' | 'discovery' | 'sources' | 'jobs' | 'roles';
type Session = { ok: true };

/** The three account numbers. Real users is the headline; test users and all accounts sit beside it, smaller. */
function AccountCounts({ a }: { a: Overview['accounts'] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_1fr]">
      <div className="card card-framed p-5" data-testid="count-real">
        <div className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-gilt-ink" aria-hidden />{t.realUsers}</div>
        <div className="stat-num mt-2 text-[2.75rem] leading-none">{a.real.toLocaleString('en-IN')}</div>
        <div className="mt-2 text-xs text-muted">{t.realUsersNote}</div>
      </div>
      <div className="card p-4" data-testid="count-test">
        <div className="flex items-center gap-2 text-xs font-medium text-muted"><FlaskConical className="h-3.5 w-3.5" aria-hidden />{t.testUsers}</div>
        <div className="stat-num mt-2 text-[1.5rem]">{a.test.toLocaleString('en-IN')}</div>
        <div className="mt-1 text-xs text-muted">{t.testUsersNote}</div>
      </div>
      <div className="card p-4" data-testid="count-all">
        <div className="text-xs font-medium text-muted">{t.allAccounts}</div>
        <div className="stat-num mt-2 text-[1.5rem]">{a.all.toLocaleString('en-IN')}</div>
      </div>
    </div>
  );
}

/** Reports count real users only; the admin can choose to include test users. */
function ScopeToggle({ includeTest, onChange }: { includeTest: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2/50 px-4 py-2.5">
      <span className="text-xs text-muted">{includeTest ? t.scopeAll : t.scopeReal}</span>
      <Checkbox checked={includeTest} onChange={(e) => onChange(e.target.checked)} label={t.includeTest} />
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: number }) => (
  <div className="card p-4"><div className="text-xs font-medium text-muted">{label}</div><div className="stat-num mt-2 text-[1.75rem]">{value.toLocaleString('en-IN')}</div></div>
);
function SignIn({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try { await adminApi.post('/login', f); onDone(); } catch (x) { setErr((x as AdminError).message || t.failed); setF((s) => ({ ...s, password: '' })); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <div className="mb-6 flex items-center gap-3"><Monogram /><h1 className="text-2xl">{t.signInTitle}</h1><ShieldCheck className="ml-auto h-5 w-5 text-gilt-ink" aria-hidden /></div>
      <form onSubmit={submit} className="card card-framed space-y-4 p-7" noValidate autoComplete="off">
        <Input label={t.email} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" autoFocus />
        <PasswordInput label={t.password} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="off" />
        {err && <InlineNotice tone="danger">{err}</InlineNotice>}
        <Button type="submit" block size="lg" loading={busy} disabled={!f.email || !f.password}>{t.signIn}</Button>
      </form>
    </div>
  );
}

function OverviewTab({ out, includeTest, setIncludeTest }: { out: () => void; includeTest: boolean; setIncludeTest: (v: boolean) => void }) {
  const { data, error, loading, reload } = useAdminData<Overview>(`/overview?include=${includeTest ? 'test' : 'real'}`, out);
  if (loading && !data) return <Skeleton className="h-80" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  const tt = data.totals;
  const series = data.daily.map((d) => ({ label: d.day.slice(5), a: d.signups, b: d.active }));
  return (
    <div className="space-y-6">
      <AccountCounts a={data.accounts} />
      <ScopeToggle includeTest={includeTest} onChange={setIncludeTest} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t.new7} value={tt.new7} /><Stat label={t.new30} value={tt.new30} /><Stat label={t.never} value={tt.never} />
        <Stat label={t.active1} value={tt.active1} /><Stat label={t.active7} value={tt.active7} /><Stat label={t.active30} value={tt.active30} />
      </div>
      <section className="card p-5"><h3 className="mb-3">{t.dailyTitle}</h3>
        <div className="mb-2 flex gap-4 text-xs text-muted"><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />{t.signups}</span><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-success" />{t.activeUsers}</span></div>
        <DailyLines data={series} a={t.signups} b={t.activeUsers} /></section>
      <section><h3 className="mb-2">{t.featuresTitle}</h3>
        {data.features.length === 0 ? <EmptyState message={t.none} /> : (
          <Wrap><Head cols={[t.feature, t.uses, t.people, t.allTime]} /><tbody>{data.features.map((f) => (
            <tr key={f.type} className="border-b border-border last:border-0"><td className="px-3 py-2">{t.featureNames[f.type] ?? f.type}</td><td className="px-3 py-2 font-semibold">{f.last30}</td><td className="px-3 py-2">{f.users30}</td><td className="px-3 py-2 text-muted">{f.total}</td></tr>))}</tbody></Wrap>)}
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        <section><h3 className="mb-2">{t.creditsTitle}</h3>
          {data.creditsByAction.length === 0 ? <EmptyState message={t.none} /> : <Wrap narrow><Head cols={[t.action, t.uses, t.spent]} /><tbody>{data.creditsByAction.map((c) => <tr key={c.action} className="border-b border-border last:border-0"><td className="px-3 py-2">{S.credits.actionLabels[c.action] ?? c.action}</td><td className="px-3 py-2">{c.uses}</td><td className="px-3 py-2 font-semibold">{c.spent}</td></tr>)}</tbody></Wrap>}</section>
        <section><h3 className="mb-1">{t.refundsTitle}</h3><p className="mb-2 text-xs text-muted">{t.refundsNote}</p>
          {data.refundsByReason.length === 0 ? <EmptyState message={t.none} /> : <Wrap narrow><Head cols={[t.what, t.times]} /><tbody>{data.refundsByReason.map((r) => <tr key={r.reason} className="border-b border-border last:border-0"><td className="px-3 py-2">{S.credits.reasons[r.reason] ?? r.reason}</td><td className="px-3 py-2 font-semibold">{r.n}</td></tr>)}</tbody></Wrap>}</section>
      </div>
    </div>
  );
}

function UsersTab({ out }: { out: () => void }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const { data, error, loading, reload } = useAdminData<{ items: AdminUser[]; total: number; limit: number }>(`/users?page=${page}&q=${encodeURIComponent(applied)}`, out);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <div className="space-y-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(q.trim()); }} role="search">
        <Input label={t.search} value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" maxLength={100} />
        <Button type="submit" variant="secondary" className="self-end">{S.common.search}</Button>
      </form>
      {loading && !data ? <Skeleton className="h-64" /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState message={t.none} /> : (
        <>
          <Wrap><Head cols={[t.name, t.joined, t.lastSeen, t.credits, t.usage]} /><tbody>{data.items.map((u) => {
            const used = Object.entries(u.usage).filter(([, n]) => n > 0);
            return (
              <tr key={u.id} className="border-b border-border align-top last:border-0">
                <td className="px-3 py-2"><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.email}</div></td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">{formatDateTime(u.created_at)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">{u.last_seen_at ? formatDateTime(u.last_seen_at) : '—'}</td>
                <td className="px-3 py-2">{u.credits_balance}</td>
                <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{used.length ? used.map(([k, n]) => <Badge key={k}>{`${t.featureNames[k] ?? k} ${n}`}</Badge>) : <span className="text-xs text-muted">{t.noUsage}</span>}</div></td>
              </tr>);
          })}</tbody></Wrap>
          <div className="flex items-center justify-between text-sm"><span className="text-muted">{t.page} {page} / {pages}</span>
            <div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t.prev}</Button><Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t.next}</Button></div></div>
        </>
      )}
    </div>
  );
}

function TestUsersTab({ out }: { out: () => void }) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useAdminData<{ items: AdminUser[]; total: number; limit: number }>(`/users?kind=test&page=${page}`, out);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const remove = async () => {
    if (!data || busy) return;
    setBusy(true);
    try {
      const r = await adminApi.post<{ deleted: number }>('/test-users/delete', { expected: data.total });
      toast.success(t.deletedTest(r.deleted));
      setConfirm(false); setPage(1); reload();
    } catch (x) {
      if ((x as AdminError).status === 403) out();
      toast.error((x as AdminError).message);
      setConfirm(false); reload();
    } finally { setBusy(false); }
  };
  return (
    <section className="space-y-4" aria-labelledby="test-users-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 id="test-users-title" className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-muted" aria-hidden />{t.testTitle}{data && <Badge>{data.total.toLocaleString('en-IN')}</Badge>}</h3>
          <p className="mt-1 text-xs text-muted">{t.testNote}</p></div>
        {data && data.total > 0 && <Button variant="danger" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm(true)}>{t.deleteTest}</Button>}
      </div>
      {loading && !data ? <Skeleton className="h-64" /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState message={t.testNone} /> : (
        <>
          <Wrap><Head cols={[t.name, t.email, t.created]} /><tbody>{data.items.map((u) => (
            <tr key={u.id} className="border-b border-border last:border-0">
              <td className="px-3 py-2">{u.name}</td>
              <td className="px-3 py-2 font-mono text-xs">{u.email}</td>
              <td className="px-3 py-2 whitespace-nowrap text-muted">{formatDateTime(u.created_at)}</td>
            </tr>))}</tbody></Wrap>
          <div className="flex items-center justify-between text-sm"><span className="text-muted">{t.page} {page} / {pages}</span>
            <div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t.prev}</Button><Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t.next}</Button></div></div>
        </>
      )}
      <ConfirmDialog open={confirm} danger loading={busy} title={t.deleteTestTitle} message={data ? t.deleteTestBody(data.total) : ''}
        confirmLabel={data ? t.deleteTestConfirm(data.total) : t.deleteTest} onConfirm={remove} onClose={() => !busy && setConfirm(false)} />
    </section>
  );
}

function ProblemsTab({ out, includeTest, setIncludeTest }: { out: () => void; includeTest: boolean; setIncludeTest: (v: boolean) => void }) {
  const { data, error, loading, reload } = useAdminData<ErrorReport>(`/errors?include=${includeTest ? 'test' : 'real'}`, out);
  if (loading && !data) return <Skeleton className="h-64" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <ScopeToggle includeTest={includeTest} onChange={setIncludeTest} />
      <section><h3>{t.problemsTitle}</h3><p className="mb-2 text-xs text-muted">{t.problemsNote}</p>
        {data.byRoute.length === 0 ? <EmptyState message={t.none} /> : (
          <Wrap><Head cols={[t.where, t.what, t.times, t.users, t.last, t.sample]} /><tbody>{data.byRoute.map((r, i) => (
            <tr key={i} className="border-b border-border align-top last:border-0"><td className="px-3 py-2 font-mono text-xs">{r.route}</td><td className="px-3 py-2"><Badge tone={r.source === 'client' ? 'warning' : 'danger'}>{r.code}</Badge></td><td className="px-3 py-2 font-semibold">{r.n}</td><td className="px-3 py-2">{r.users}</td><td className="px-3 py-2 whitespace-nowrap text-muted">{formatDateTime(r.last_at)}</td><td className="px-3 py-2 text-muted">{r.sample}</td></tr>))}</tbody></Wrap>)}
      </section>
      <section><h3 className="mb-2">{t.recentTitle}</h3>
        {data.recent.length === 0 ? <EmptyState message={t.none} /> : (
          <Wrap><Head cols={[t.time, t.source, t.where, t.what]} /><tbody>{data.recent.map((r, i) => (
            <tr key={i} className="border-b border-border align-top last:border-0"><td className="px-3 py-2 whitespace-nowrap text-muted">{formatDateTime(r.created_at)}</td><td className="px-3 py-2">{r.source}</td><td className="px-3 py-2 font-mono text-xs">{r.route}</td><td className="px-3 py-2">{r.code}: {r.message}</td></tr>))}</tbody></Wrap>)}
      </section>
    </div>
  );
}

function SecurityTab({ out }: { out: () => void }) {
  const { data, error, loading, reload } = useAdminData<AuditRow[]>('/audit', out);
  if (loading && !data) return <Skeleton className="h-64" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  return (
    <section><h3 className="mb-2">{t.securityTitle}</h3>
      {data.length === 0 ? <EmptyState message={t.none} /> : (
        <Wrap><Head cols={[t.time, t.event, t.ip]} /><tbody>{data.map((a, i) => (
          <tr key={i} className="border-b border-border last:border-0"><td className="px-3 py-2 whitespace-nowrap text-muted">{formatDateTime(a.created_at)}</td><td className="px-3 py-2"><Badge tone={a.event === 'login_ok' ? 'success' : a.event === 'logout' ? 'neutral' : 'danger'}>{a.event}</Badge></td><td className="px-3 py-2 font-mono text-xs">{a.ip ?? '—'}</td></tr>))}</tbody></Wrap>)}
    </section>
  );
}

export default function Admin() {
  useDocumentTitle(t.title);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('overview');
  const [expired, setExpired] = useState(false);
  const [includeTest, setIncludeTest] = useState(false);
  const out = useCallback(() => { setSession(null); setExpired(true); }, []);

  useEffect(() => { adminApi.get<Session>('/session').then(setSession).catch(() => setSession(null)); }, []);

  if (session === undefined) return <div className="mx-auto max-w-5xl p-6"><Skeleton className="h-40" /></div>;
  if (session === null) return (
    <>
      {expired && <div className="mx-auto max-w-sm px-4 pt-6"><InlineNotice tone="warning">{t.expired}</InlineNotice></div>}
      <SignIn onDone={() => { setExpired(false); adminApi.get<Session>('/session').then(setSession).catch(() => setSession(null)); }} />
    </>
  );
  const tabs = (Object.keys(t.tabs) as Tab[]).map((id) => ({ id, label: t.tabs[id]! }));
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Monogram /><h1 className="text-2xl">{t.title}</h1><ShieldCheck className="h-5 w-5 text-gilt-ink" aria-hidden /></div>
        <Button variant="secondary" size="sm" icon={<LogOut className="h-4 w-4" />} onClick={async () => { await adminApi.post('/logout').catch(() => undefined); setSession(null); }}>{t.signOut}</Button>
      </header>
      <Tabs tabs={tabs} value={tab} onChange={setTab} label={t.title} />
      <div className="mt-5">
        <TabPanel id="overview" value={tab}><OverviewTab out={out} includeTest={includeTest} setIncludeTest={setIncludeTest} /></TabPanel>
        <TabPanel id="users" value={tab}><UsersTab out={out} /></TabPanel>
        <TabPanel id="testUsers" value={tab}><TestUsersTab out={out} /></TabPanel>
        <TabPanel id="problems" value={tab}><ProblemsTab out={out} includeTest={includeTest} setIncludeTest={setIncludeTest} /></TabPanel>
        <TabPanel id="security" value={tab}><SecurityTab out={out} /></TabPanel>
        <TabPanel id="discovery" value={tab}><DiscoveryTab out={out} /></TabPanel>
        <TabPanel id="sources" value={tab}><SourcesTab out={out} /></TabPanel>
        <TabPanel id="jobs" value={tab}><JobsTab out={out} /></TabPanel>
        <TabPanel id="roles" value={tab}><RolesTab out={out} /></TabPanel>
      </div>
    </div>
  );
}
