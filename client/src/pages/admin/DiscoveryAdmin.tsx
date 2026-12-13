import { useEffect, useState } from 'react';
import { ExternalLink, Pencil, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { S } from '@/content/strings';
import { Badge, Button, Checkbox, ConfirmDialog, EmptyState, ErrorState, InlineNotice, Input, Modal, Select, Skeleton, Textarea, useToast } from '@/components/ui';
import { ChipInput } from '@/components/ChipInput';
import { formatDateTime } from '@/utils/format';
import { Head, Wrap, useAdminData } from './parts';
import { AdminError, adminApi, type AdminJob, type AdminJobFull, type AdminRole, type AdminSource, type DiscDashboard, type SourceKindInfo, type SourceTest } from './adminApi';

const t = S.admin.disc;
const j = S.jobs;
type Out = { out: () => void };
const when = (d: string | null) => (d ? formatDateTime(d) : t.never);
const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

/** Runs an admin write and reports the result; a 403 means the session ended. */
function useAct(out: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast.success(ok); return r; } catch (e) {
      const err = e as AdminError;
      if (err.status === 403) out();
      toast.error(err.message);
      throw err;
    } finally { setBusy(false); }
  };
  return { busy, act };
}

const Num = ({ label, value }: { label: string; value: number }) => (
  <div className="card p-4"><div className="text-xs font-medium text-muted">{label}</div><div className="stat-num mt-2 text-[1.6rem]">{value.toLocaleString('en-IN')}</div></div>
);
const statusTone = (s: string) => (s === 'success' || s === 'active' ? 'success' : s === 'partial' || s === 'expired' || s === 'needs_review' ? 'warning' : s === 'running' ? 'primary' : 'danger') as 'success' | 'warning' | 'primary' | 'danger';

/* ================================================================== collection runs */

export function DiscoveryTab({ out }: Out) {
  const { data, error, loading, reload } = useAdminData<DiscDashboard>('/discovery', out);
  const { busy, act } = useAct(out);
  const toast = useToast();
  // While a run is going, refresh every 5 seconds.
  useEffect(() => {
    if (!data?.runningSince) return undefined;
    const id = setInterval(reload, 5000);
    return () => clearInterval(id);
  }, [data?.runningSince, reload]);
  if (loading && !data) return <Skeleton className="h-80" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  const run = async () => {
    const r = await act(() => adminApi.post<{ started: boolean; message: string }>('/discovery/run', {})).catch(() => undefined);
    if (r) { (r.started ? toast.success : toast.info)(r.started ? t.started : t.busy); setTimeout(reload, 800); }
  };
  const c = data.counts;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Num label={t.active} value={c.active} /><Num label={t.new24} value={c.new24h} /><Num label={t.expired} value={c.expired} /><Num label={t.closed} value={c.closed} /><Num label={t.review} value={c.needsReview} />
      </div>
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div><dt className="text-xs text-muted">{t.lastRun}</dt><dd className="font-medium">{when(data.lastRefreshAt)}</dd></div>
          <div><dt className="text-xs text-muted">{t.nextRun}</dt><dd className="font-medium">{when(data.nextRefreshAt)}</dd></div>
          {data.runningSince && <div><dt className="sr-only">Status</dt><dd><Badge tone="primary"><RefreshCw className="h-3 w-3 animate-spin" aria-hidden />{t.running(formatDateTime(data.runningSince))}</Badge></dd></div>}
        </dl>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={reload}>{S.common.retry}</Button>
          <Button icon={<Play className="h-4 w-4" />} loading={busy} disabled={Boolean(data.runningSince)} onClick={run}>{t.runNow}</Button>
        </div>
      </section>
      <section><h3 className="mb-2">{t.runsTitle}</h3>
        {data.runs.length === 0 ? <EmptyState message={S.admin.none} /> : (
          <Wrap><Head cols={[t.started_, t.trigger, t.status, t.took, t.sourcesN, t.newN, t.updatedN, t.expiredN, t.errorsN]} /><tbody>{data.runs.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDateTime(r.started_at)}</td><td className="px-3 py-2">{r.trigger}</td>
              <td className="px-3 py-2"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
              <td className="px-3 py-2 tabular-nums">{r.finished_at ? `${Math.max(1, Math.round((new Date(r.finished_at).getTime() - new Date(r.started_at).getTime()) / 1000))}s` : '—'}</td>
              <td className="px-3 py-2 tabular-nums">{r.sources}</td><td className="px-3 py-2 font-semibold tabular-nums">{r.new_jobs}</td><td className="px-3 py-2 tabular-nums">{r.updated_jobs}</td>
              <td className="px-3 py-2 tabular-nums">{r.expired_jobs}</td><td className="px-3 py-2 tabular-nums">{r.errors}</td>
            </tr>))}</tbody></Wrap>)}
      </section>
      <section><h3 className="mb-2">{t.errorsTitle}</h3>
        {data.errors.length === 0 ? <EmptyState message={S.admin.none} /> : (
          <Wrap><Head cols={[S.admin.time, S.admin.source, S.admin.what]} /><tbody>{data.errors.map((e, i) => (
            <tr key={i} className="border-b border-border align-top last:border-0"><td className="whitespace-nowrap px-3 py-2 text-muted">{formatDateTime(e.created_at)}</td><td className="px-3 py-2">{e.source ?? '—'}</td><td className="px-3 py-2 text-muted">{e.message}</td></tr>))}</tbody></Wrap>)}
      </section>
    </div>
  );
}

/* ================================================================== sources */

type SourceForm = { id?: number; kind: string; name: string; identifier: string; company: string; enabled: boolean };

export function SourcesTab({ out }: Out) {
  const { data, error, loading, reload } = useAdminData<{ items: AdminSource[]; kinds: SourceKindInfo[] }>('/sources', out);
  const { busy, act } = useAct(out);
  const toast = useToast();
  const [edit, setEdit] = useState<SourceForm | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [del, setDel] = useState<AdminSource | null>(null);
  const [test, setTest] = useState<{ name: string; r: SourceTest | null } | null>(null);
  if (loading && !data) return <Skeleton className="h-80" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  const kindLabel = (k: string) => data.kinds.find((x) => x.kind === k)?.label ?? k;
  const hint = edit ? data.kinds.find((x) => x.kind === edit.kind)?.hint : undefined;

  const save = async () => {
    if (!edit) return;
    setFields({});
    try {
      const body = { name: edit.name, identifier: edit.identifier, company: edit.company.trim() || null, enabled: edit.enabled };
      await act(() => (edit.id ? adminApi.put(`/sources/${edit.id}`, body) : adminApi.post('/sources', { ...body, kind: edit.kind })), t.saved);
      setEdit(null); reload();
    } catch (e) { setFields((e as AdminError).fields ?? {}); }
  };
  const runTest = async (s: AdminSource) => {
    setTest({ name: s.name, r: null });
    const r = await act(() => adminApi.post<SourceTest>(`/sources/${s.id}/test`, {})).catch(() => undefined);
    if (r) { setTest({ name: s.name, r }); reload(); } else setTest(null);
  };
  const runOne = async (s: AdminSource) => {
    const r = await act(() => adminApi.post<{ started: boolean }>('/discovery/run', { sourceId: s.id })).catch(() => undefined);
    if (r) toast.info(r.started ? t.started : t.busy);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button icon={<Plus className="h-4 w-4" />} onClick={() => { setFields({}); setEdit({ kind: data.kinds[0]?.kind ?? 'greenhouse', name: '', identifier: '', company: '', enabled: true }); }}>{t.addSource}</Button></div>
      <Wrap><Head cols={[t.name, t.kind, t.identifier, t.activeJobs, t.lastRun, '']} /><tbody>{data.items.map((s) => (
        <tr key={s.id} className="border-b border-border align-top last:border-0">
          <td className="px-3 py-2"><div className="font-medium">{s.name}</div>
            <div className="mt-0.5 flex flex-wrap gap-1">{!s.enabled && <Badge>{t.disabled}</Badge>}{s.fixed && <Badge tone="gilt">{t.builtIn}</Badge>}{s.unavailable && <Badge tone="warning">{t.unavailable}</Badge>}</div>
            {s.last_error && <p className="mt-1 max-w-xs text-xs text-danger">{s.last_error}</p>}</td>
          <td className="px-3 py-2">{kindLabel(s.kind)}</td>
          <td className="max-w-[14rem] break-all px-3 py-2 font-mono text-xs">{s.identifier || '—'}</td>
          <td className="px-3 py-2 tabular-nums">{s.active_jobs}<span className="text-xs text-muted"> / {s.last_count ?? '—'}</span></td>
          <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{when(s.last_success_at)}</td>
          <td className="px-3 py-2"><div className="flex flex-wrap justify-end gap-1">
            {!s.fixed && <Button size="sm" variant="ghost" onClick={() => runTest(s)}>{t.test}</Button>}
            {!s.fixed && s.enabled && <Button size="sm" variant="ghost" icon={<Play className="h-3.5 w-3.5" />} onClick={() => runOne(s)}>{t.runOne}</Button>}
            <Button size="sm" variant="ghost" aria-label={`${t.editSource}: ${s.name}`} icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setFields({}); setEdit({ id: s.id, kind: s.kind, name: s.name, identifier: s.identifier, company: s.company ?? '', enabled: s.enabled }); }} />
            {!s.fixed && <Button size="sm" variant="ghost" aria-label={`${t.delete}: ${s.name}`} icon={<Trash2 className="h-3.5 w-3.5 text-danger" />} onClick={() => setDel(s)} />}
          </div></td>
        </tr>))}</tbody></Wrap>

      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? t.editSource : t.addSource}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t.cancel}</Button><Button loading={busy} onClick={save}>{t.save}</Button></>}>
        {edit && (
          <div className="space-y-4">
            {!edit.id && <Select label={t.kind} value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} options={data.kinds.map((k) => ({ value: k.kind, label: k.unavailable ? `${k.label} (${t.unavailable})` : k.label }))} />}
            <Input label={t.name} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={80} error={fields.name} />
            {!(edit.id && data.items.find((x) => x.id === edit.id)?.fixed) && <Input label={t.identifier} value={edit.identifier} onChange={(e) => setEdit({ ...edit, identifier: e.target.value })} maxLength={300} hint={hint} error={fields.identifier} />}
            <Input label={t.company} value={edit.company} onChange={(e) => setEdit({ ...edit, company: e.target.value })} maxLength={120} hint={t.companyHint} />
            <Checkbox label={t.enabled} checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} />
          </div>
        )}
      </Modal>

      <Modal open={Boolean(test)} onClose={() => setTest(null)} title={`${t.test}: ${test?.name ?? ''}`} size="lg">
        {!test?.r ? <p className="flex items-center gap-2 text-sm text-muted"><RefreshCw className="h-4 w-4 animate-spin" aria-hidden />{t.testing}</p> : (
          <div className="space-y-3">
            <InlineNotice tone={test.r.ok ? 'success' : 'danger'}>{test.r.message}</InlineNotice>
            {test.r.sample.length > 0 && <><h4 className="text-sm font-semibold">{t.sample}</h4>
              <ul className="space-y-2 text-sm">{test.r.sample.map((x, i) => <li key={i} className="panel p-3"><div className="font-medium">{x.title}</div><div className="text-xs text-muted">{x.company} · {x.location || '—'} · {j.modeLabels[x.workMode] ?? j.modeUnknown}</div>{x.skills.length > 0 && <div className="mt-1 text-xs text-muted">{x.skills.join(', ')}</div>}</li>)}</ul></>}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(del)} title={t.deleteSource} message={t.deleteSourceBody} confirmLabel={t.delete} danger loading={busy} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; await act(() => adminApi.del(`/sources/${del.id}`), t.deleted).catch(() => undefined); setDel(null); reload(); }} />
    </div>
  );
}

/* ================================================================== jobs */

type ManualForm = {
  title: string; company: string; description: string; roleId: string; location: string; workMode: string; remoteRegion: string; employmentType: string;
  expMin: string; expMax: string; skills: string[]; salaryMin: string; salaryMax: string; salaryCurrency: string; salaryPeriod: string; postedAt: string;
  applyUrl: string; sourceUrl: string; sourceLabel: string; linkedinUrl: string; status: string;
};
const blankManual = (): ManualForm => ({ title: '', company: '', description: '', roleId: '', location: '', workMode: 'unknown', remoteRegion: '', employmentType: 'unknown', expMin: '', expMax: '', skills: [], salaryMin: '', salaryMax: '', salaryCurrency: 'INR', salaryPeriod: 'year', postedAt: '', applyUrl: '', sourceUrl: '', sourceLabel: '', linkedinUrl: '', status: 'active' });
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const toManualBody = (f: ManualForm) => ({
  ...f, roleId: f.roleId ? Number(f.roleId) : null, expMin: numOrNull(f.expMin), expMax: numOrNull(f.expMax), salaryMin: numOrNull(f.salaryMin), salaryMax: numOrNull(f.salaryMax), postedAt: f.postedAt || null,
});
const fromFull = (x: AdminJobFull): ManualForm => ({
  title: x.title, company: x.company, description: x.description, roleId: x.role_id ? String(x.role_id) : '', location: x.location, workMode: x.work_mode, remoteRegion: x.remote_region ?? '', employmentType: x.employment_type,
  expMin: x.exp_min?.toString() ?? '', expMax: x.exp_max?.toString() ?? '', skills: x.skills, salaryMin: x.salary_min?.toString() ?? '', salaryMax: x.salary_max?.toString() ?? '', salaryCurrency: x.salary_currency ?? 'INR', salaryPeriod: x.salary_period ?? 'year',
  postedAt: x.posted_at ? x.posted_at.slice(0, 10) : '', applyUrl: x.apply_url, sourceUrl: x.source_url === x.apply_url ? '' : x.source_url, sourceLabel: x.source_label ?? '', linkedinUrl: x.linkedin_url ?? '', status: x.status,
});

function ManualJobForm({ f, set, fields, roles }: { f: ManualForm; set: (p: Partial<ManualForm>) => void; fields: Record<string, string>; roles: AdminRole[] }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t.title} value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} error={fields.title} />
        <Input label={S.admin.disc.company.replace(' (optional)', '')} value={f.company} onChange={(e) => set({ company: e.target.value })} maxLength={120} error={fields.company} />
      </div>
      <Textarea label={t.description} value={f.description} onChange={(e) => set({ description: e.target.value })} rows={6} counter={20000} error={fields.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t.role} value={f.roleId} onChange={(e) => set({ roleId: e.target.value })} placeholder={t.noRole} options={roles.filter((r) => r.enabled).map((r) => ({ value: String(r.id), label: `${r.name} (${r.category})` }))} />
        <Input label={t.where} value={f.location} onChange={(e) => set({ location: e.target.value })} maxLength={200} placeholder="Pune, Maharashtra" />
        <Select label={t.mode} value={f.workMode} onChange={(e) => set({ workMode: e.target.value })} options={[...opts({ onsite: j.modeLabels.onsite!, hybrid: j.modeLabels.hybrid!, remote: j.modeLabels.remote! }), { value: 'unknown', label: j.modeUnknown }]} />
        {f.workMode === 'remote' ? <Input label={t.remoteRegion} value={f.remoteRegion} onChange={(e) => set({ remoteRegion: e.target.value })} maxLength={120} placeholder="India" /> : <div className="hidden sm:block" />}
        <Select label={t.type} value={f.employmentType} onChange={(e) => set({ employmentType: e.target.value })} options={opts(j.typeLabels)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label={t.expMin} type="number" min={0} max={40} value={f.expMin} onChange={(e) => set({ expMin: e.target.value })} />
          <Input label={t.expMax} type="number" min={0} max={40} value={f.expMax} onChange={(e) => set({ expMax: e.target.value })} error={fields.expMax} />
        </div>
      </div>
      <ChipInput label={t.skills} value={f.skills} onChange={(skills) => set({ skills })} max={40} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Input label={t.salaryMin} type="number" min={0} value={f.salaryMin} onChange={(e) => set({ salaryMin: e.target.value })} />
        <Input label={t.salaryMax} type="number" min={0} value={f.salaryMax} onChange={(e) => set({ salaryMax: e.target.value })} />
        <Input label={t.currency} value={f.salaryCurrency} onChange={(e) => set({ salaryCurrency: e.target.value.toUpperCase() })} maxLength={8} />
        <Select label={t.period} value={f.salaryPeriod} onChange={(e) => set({ salaryPeriod: e.target.value })} options={opts({ year: 'Year', month: 'Month', hour: 'Hour' })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t.applyUrl} type="url" value={f.applyUrl} onChange={(e) => set({ applyUrl: e.target.value })} maxLength={1000} error={fields.applyUrl} />
        <Input label={t.sourceUrl} type="url" value={f.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} maxLength={1000} error={fields.sourceUrl} optionalLabel />
        <Input label={t.sourceLabel} value={f.sourceLabel} onChange={(e) => set({ sourceLabel: e.target.value })} maxLength={80} placeholder="Acme careers" optionalLabel />
        <Input label={t.postedAt} type="date" value={f.postedAt} onChange={(e) => set({ postedAt: e.target.value })} error={fields.postedAt} />
        <Input label={t.linkedinUrl} type="url" value={f.linkedinUrl} onChange={(e) => set({ linkedinUrl: e.target.value })} hint={t.linkedinHint} error={fields.linkedinUrl} />
        <Select label={t.jobStatus} value={f.status} onChange={(e) => set({ status: e.target.value })} options={opts(t.statuses)} />
      </div>
    </div>
  );
}

function JobEditor({ id, roles, onClose, onChanged, out }: { id: string; roles: AdminRole[]; onClose: () => void; onChanged: () => void; out: () => void }) {
  const { data, error, loading, reload } = useAdminData<AdminJobFull>(`/jobs/${id}`, out);
  const { busy, act } = useAct(out);
  const [manual, setManual] = useState<ManualForm | null>(null);
  const [lim, setLim] = useState({ status: 'active', verification: 'source', linkedinUrl: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!data) return;
    if (data.source_kind === 'manual') setManual(fromFull(data));
    setLim({ status: data.status, verification: data.verification, linkedinUrl: data.linkedin_url ?? '' });
  }, [data]);
  const isManual = data?.source_kind === 'manual';
  const save = async () => {
    setFields({});
    const body = isManual && manual ? { manual: toManualBody(manual), verification: lim.verification } : lim;
    try { await act(() => adminApi.put(`/jobs/${id}`, body), t.saved); onChanged(); onClose(); } catch (e) { setFields(Object.fromEntries(Object.entries((e as AdminError).fields ?? {}).map(([k, v]) => [k.replace(/^manual\./, ''), v]))); }
  };
  const split = async (r: AdminJobFull['refs'][number]) => {
    await act(() => adminApi.post(`/jobs/${id}/split`, { sourceId: r.source_id, sourceJobId: r.source_job_id }), t.splitDone).catch(() => undefined);
    reload(); onChanged();
  };
  return (
    <Modal open onClose={onClose} title={t.editJob} size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>{t.cancel}</Button><Button loading={busy} disabled={!data} onClick={save}>{t.save}</Button></>}>
      {loading && !data ? <Skeleton className="h-64" /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : (
        <div className="space-y-5">
          <div className="text-sm"><div className="font-serif text-lg">{data.title}</div><div className="text-muted">{data.company} · {data.source_name} ({data.source_kind})</div>
            <a href={data.apply_url} target="_blank" rel="noopener noreferrer" className="link mt-1 inline-flex items-center gap-1 text-xs">{t.open}<ExternalLink className="h-3 w-3" aria-hidden /></a></div>
          {isManual && manual ? <ManualJobForm f={manual} set={(p) => setManual({ ...manual, ...p })} fields={fields} roles={roles} /> : (
            <>
              <InlineNotice tone="primary">{t.onlyManual}</InlineNotice>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label={t.jobStatus} value={lim.status} onChange={(e) => setLim({ ...lim, status: e.target.value })} options={opts(t.statuses)} />
                <Select label={t.verification} value={lim.verification} onChange={(e) => setLim({ ...lim, verification: e.target.value })} options={opts(j.verification)} />
              </div>
              <Input label={t.linkedinUrl} type="url" value={lim.linkedinUrl} onChange={(e) => setLim({ ...lim, linkedinUrl: e.target.value })} hint={t.linkedinHint} error={fields.linkedinUrl} />
            </>
          )}
          <div className="border-t border-border pt-4">
            <h4 className="mb-2 text-sm font-semibold">{t.refsTitle}</h4>
            {data.refs.length === 0 ? <p className="text-xs text-muted">{t.noRefs}</p> : (
              <ul className="space-y-1.5">{data.refs.map((r) => (
                <li key={`${r.source_id}:${r.source_job_id}`} className="panel flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="link truncate">{r.name}</a>
                  <Button size="sm" variant="ghost" onClick={() => split(r)}>{t.split}</Button>
                </li>))}</ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function JobsTab({ out }: Out) {
  const [q, setQ] = useState('');
  const [f, setF] = useState({ q: '', status: 'all', sourceId: '', duplicates: false, page: 1 });
  const path = `/jobs?${new URLSearchParams({ q: f.q, status: f.status, duplicates: String(f.duplicates), page: String(f.page), ...(f.sourceId ? { sourceId: f.sourceId } : {}) })}`;
  const { data, error, loading, reload } = useAdminData<{ items: AdminJob[]; total: number; limit: number }>(path, out);
  const sources = useAdminData<{ items: AdminSource[] }>('/sources', out);
  const roles = useAdminData<{ items: AdminRole[] }>('/roles', out);
  const { busy, act } = useAct(out);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<ManualForm | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [del, setDel] = useState<AdminJob | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [merge, setMerge] = useState(false);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const pickedJobs = (data?.items ?? []).filter((x) => picked.includes(x.id));

  const setStatus = async (x: AdminJob, status: string) => { await act(() => adminApi.put(`/jobs/${x.id}`, { status }), t.saved).catch(() => undefined); reload(); };
  const add = async () => {
    if (!adding) return;
    setFields({});
    try { await act(() => adminApi.post('/jobs', toManualBody(adding)), t.saved); setAdding(null); reload(); } catch (e) { setFields((e as AdminError).fields ?? {}); }
  };
  const doMerge = async (keepId: string) => {
    const dropId = picked.find((x) => x !== keepId)!;
    await act(() => adminApi.post('/jobs/merge', { keepId, dropId }), t.merged).catch(() => undefined);
    setMerge(false); setPicked([]); reload();
  };

  return (
    <div className="space-y-4">
      <form className="grid gap-3 sm:grid-cols-[1fr_10rem_12rem_auto] sm:items-end" role="search" onSubmit={(e) => { e.preventDefault(); setF({ ...f, q: q.trim(), page: 1 }); }}>
        <Input label={t.search} value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        <Select label={t.jobStatus} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })} options={[{ value: 'all', label: t.all }, ...opts(t.statuses)]} />
        <Select label={S.admin.source} value={f.sourceId} onChange={(e) => setF({ ...f, sourceId: e.target.value, page: 1 })} placeholder={t.allSources} options={(sources.data?.items ?? []).map((s) => ({ value: String(s.id), label: s.name }))} />
        <Button type="submit" variant="secondary">{S.common.search}</Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label={t.duplicates} checked={f.duplicates} onChange={(e) => setF({ ...f, duplicates: e.target.checked, page: 1 })} />
        <div className="flex gap-2">
          <Button variant="secondary" disabled={picked.length !== 2} onClick={() => setMerge(true)}>{t.merge}{picked.length ? ` (${picked.length}/2)` : ''}</Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => { setFields({}); setAdding(blankManual()); }}>{t.addJob}</Button>
        </div>
      </div>

      {loading && !data ? <Skeleton className="h-64" /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState message={S.admin.none} /> : (
        <>
          <Wrap><Head cols={['', t.title, S.admin.source, t.jobStatus, t.found, t.refs, '']} /><tbody>{data.items.map((x) => (
            <tr key={x.id} className="border-b border-border align-top last:border-0">
              <td className="px-3 py-2"><input type="checkbox" aria-label={`${t.merge}: ${x.title}`} checked={picked.includes(x.id)} disabled={!picked.includes(x.id) && picked.length >= 2}
                onChange={() => setPicked((p) => (p.includes(x.id) ? p.filter((y) => y !== x.id) : [...p, x.id]))} className="h-4 w-4 accent-[rgb(var(--primary))]" /></td>
              <td className="px-3 py-2"><div className="font-medium">{x.title}</div><div className="text-xs text-muted">{x.company}{x.location ? ` · ${x.location}` : ''} · {j.modeLabels[x.work_mode] ?? j.modeUnknown}</div>
                {f.duplicates && <div className="mt-0.5 font-mono text-[10px] text-muted">{x.fingerprint}</div>}</td>
              <td className="px-3 py-2 text-xs">{x.source_name}<div className="text-muted">{x.source_kind}</div></td>
              <td className="px-3 py-2"><Badge tone={statusTone(x.status)}>{t.statuses[x.status] ?? x.status}</Badge>{x.verification === 'admin' && <div className="mt-1"><Badge tone="gilt">{j.verification.admin}</Badge></div>}</td>
              <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{formatDateTime(x.first_seen_at)}</td>
              <td className="px-3 py-2 tabular-nums">{x.refs}</td>
              <td className="px-3 py-2"><div className="flex flex-wrap justify-end gap-1">
                {x.status === 'needs_review' && <Button size="sm" variant="ghost" onClick={() => setStatus(x, 'active')}>{t.approve}</Button>}
                {x.status === 'active' ? <Button size="sm" variant="ghost" onClick={() => setStatus(x, 'closed')}>{t.close}</Button>
                  : x.status !== 'needs_review' && <Button size="sm" variant="ghost" onClick={() => setStatus(x, 'active')}>{t.reopen}</Button>}
                <Button size="sm" variant="ghost" aria-label={`${t.editJob}: ${x.title}`} icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(x.id)} />
                <Button size="sm" variant="ghost" aria-label={`${t.delete}: ${x.title}`} icon={<Trash2 className="h-3.5 w-3.5 text-danger" />} onClick={() => setDel(x)} />
              </div></td>
            </tr>))}</tbody></Wrap>
          <div className="flex items-center justify-between text-sm"><span className="text-muted">{data.total.toLocaleString('en-IN')} · {S.admin.page} {f.page} / {pages}</span>
            <div className="flex gap-2"><Button variant="secondary" size="sm" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>{S.admin.prev}</Button><Button variant="secondary" size="sm" disabled={f.page >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>{S.admin.next}</Button></div></div>
        </>
      )}

      {editing && <JobEditor id={editing} roles={roles.data?.items ?? []} out={out} onClose={() => setEditing(null)} onChanged={reload} />}
      <Modal open={Boolean(adding)} onClose={() => setAdding(null)} title={t.addJob} size="lg"
        footer={<><Button variant="secondary" onClick={() => setAdding(null)}>{t.cancel}</Button><Button loading={busy} onClick={add}>{t.save}</Button></>}>
        {adding && <ManualJobForm f={adding} set={(p) => setAdding({ ...adding, ...p })} fields={fields} roles={roles.data?.items ?? []} />}
      </Modal>
      <Modal open={merge} onClose={() => setMerge(false)} title={t.mergeTitle} size="md">
        <p className="mb-4 text-sm text-muted">{t.mergeBody}</p>
        <div className="space-y-2">{pickedJobs.map((x) => (
          <div key={x.id} className="panel flex items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0"><div className="truncate font-medium">{x.title}</div><div className="truncate text-xs text-muted">{x.company} · {x.source_name}</div></div>
            <Button size="sm" loading={busy} onClick={() => doMerge(x.id)}>{t.keep}</Button>
          </div>))}</div>
      </Modal>
      <ConfirmDialog open={Boolean(del)} title={t.deleteJob} message={t.deleteJobBody} confirmLabel={t.delete} danger loading={busy} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; await act(() => adminApi.del(`/jobs/${del.id}`), t.deleted).catch(() => undefined); setDel(null); reload(); }} />
    </div>
  );
}

/* ================================================================== roles */

type RoleForm = { id?: number; name: string; category: string; aliases: string[]; skills: string[]; enabled: boolean };

export function RolesTab({ out }: Out) {
  const { data, error, loading, reload } = useAdminData<{ items: AdminRole[] }>('/roles', out);
  const { busy, act } = useAct(out);
  const [edit, setEdit] = useState<RoleForm | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [del, setDel] = useState<AdminRole | null>(null);
  const [filter, setFilter] = useState('');
  if (loading && !data) return <Skeleton className="h-80" />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  const categories = [...new Set(data.items.map((r) => r.category))];
  const ql = filter.trim().toLowerCase();
  const shown = ql ? data.items.filter((r) => r.name.toLowerCase().includes(ql) || r.category.toLowerCase().includes(ql) || r.aliases.some((a) => a.toLowerCase().includes(ql))) : data.items;
  const save = async () => {
    if (!edit) return;
    setFields({});
    const { id, ...body } = edit;
    try { await act(() => (id ? adminApi.put(`/roles/${id}`, body) : adminApi.post('/roles', body)), t.saved); setEdit(null); reload(); } catch (e) { setFields((e as AdminError).fields ?? {}); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Input label={S.common.search} value={filter} onChange={(e) => setFilter(e.target.value)} className="w-full max-w-xs" />
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => { setFields({}); setEdit({ name: '', category: categories[0] ?? '', aliases: [], skills: [], enabled: true }); }}>{t.addRole}</Button>
      </div>
      <Wrap><Head cols={[t.name, t.category, t.aliases, t.activeJobs, '']} /><tbody>{shown.map((r) => (
        <tr key={r.id} className="border-b border-border align-top last:border-0">
          <td className="px-3 py-2 font-medium">{r.name}{!r.enabled && <Badge className="ml-2">{t.disabled}</Badge>}</td>
          <td className="px-3 py-2 text-xs text-muted">{r.category}</td>
          <td className="max-w-xs px-3 py-2 text-xs text-muted">{r.aliases.join(', ') || '—'}</td>
          <td className="px-3 py-2 tabular-nums">{r.active_jobs}</td>
          <td className="px-3 py-2"><div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" aria-label={`${t.editRole}: ${r.name}`} icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setFields({}); setEdit({ id: r.id, name: r.name, category: r.category, aliases: r.aliases, skills: r.skills, enabled: r.enabled }); }} />
            <Button size="sm" variant="ghost" aria-label={`${t.delete}: ${r.name}`} icon={<Trash2 className="h-3.5 w-3.5 text-danger" />} onClick={() => setDel(r)} />
          </div></td>
        </tr>))}</tbody></Wrap>

      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? t.editRole : t.addRole}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t.cancel}</Button><Button loading={busy} onClick={save}>{t.save}</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Input label={t.name} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={80} error={fields.name} />
            <Input label={t.category} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} maxLength={60} list="role-categories" error={fields.category} />
            <datalist id="role-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            <ChipInput label={t.aliases} hint={t.aliasesHint} value={edit.aliases} onChange={(aliases) => setEdit({ ...edit, aliases })} max={40} itemMax={80} />
            <ChipInput label={t.roleSkills} value={edit.skills} onChange={(skills) => setEdit({ ...edit, skills })} max={30} />
            <Checkbox label={t.enabled} checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(del)} title={t.deleteRole} message={t.deleteRoleBody} confirmLabel={t.delete} danger loading={busy} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; await act(() => adminApi.del(`/roles/${del.id}`), t.deleted).catch(() => undefined); setDel(null); reload(); }} />
    </div>
  );
}
