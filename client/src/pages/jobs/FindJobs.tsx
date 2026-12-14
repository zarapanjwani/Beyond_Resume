import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, MapPin, PencilLine, Search, SlidersHorizontal, Upload, X } from 'lucide-react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { S } from '@/content/strings';
import { Button, Checkbox, EmptyState, ErrorState, InlineNotice, PageHeader, Select, Skeleton, Stagger, StaggerItem, Tabs, buttonClass } from '@/components/ui';
import { ChipInput } from '@/components/ChipInput';
import { api, ApiError } from '@/services/api';
import { useLatestResume, useProfile } from '@/services/queries';
import { useAuth } from '@/context/AuthContext';
import { errorText } from '@/hooks/useApiError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/utils/format';
import type { EmploymentType, ExpLevel, JobRefine, JobSearchResult, NearbyPlaces, Place, SearchMode } from '@/services/types';
import { Combobox, type ComboOption } from './Combobox';
import { Browse } from './Browse';
import { DEFAULT_REFINE, JobRow, SiteLinks, jobKeys, loadSearch, storeSearch, t, toCriteria, useJobsMeta, type SearchForm } from './shared';

const MODES: SearchMode[] = ['onsite', 'hybrid', 'remote'];
const EXP: ExpLevel[] = ['fresher', '0-1', '1-3', '3-5'];
const TYPES: Array<Exclude<EmploymentType, 'unknown'>> = ['full_time', 'part_time', 'contract', 'freelance'];

const blankForm = (): SearchForm => ({
  role: { text: '' }, city: '', radiusKm: 30, includeNearby: true, excludeCities: [], modes: [...MODES], experience: [], employmentTypes: [], includeRestrictedRemote: false, skills: [],
});
const remoteOnly = (modes: SearchMode[]) => modes.length === 1 && modes[0] === 'remote';
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** Waits until a value stops changing, for type-ahead lookups. */
function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = useState(v);
  useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

/* ================================================================== form */

/** Numbered section of the search form: a serif numeral in the margin, then the fields. */
const Group = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <fieldset className="grid gap-4 border-t border-border px-5 py-6 first:border-t-0 sm:grid-cols-[3rem_1fr] sm:px-7">
    <legend className="sr-only">{title}</legend>
    <div aria-hidden className="flex items-baseline gap-3 sm:block">
      <span className="stat-num text-[1.9rem] text-gilt">{n}</span>
      <span className="font-serif text-lg sm:hidden">{title}</span>
    </div>
    <div className="min-w-0 space-y-4">
      <h2 className="hidden text-lg sm:block" aria-hidden>{title}</h2>
      {children}
    </div>
  </fieldset>
);

const Chip = ({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) => (
  <button type="button" role="checkbox" aria-checked={on} onClick={onClick} disabled={disabled} className={cx('option px-3.5 py-1.5', on && 'option-selected', disabled && 'cursor-not-allowed')}>{children}</button>
);

function RoleField({ value, onChange, error }: { value: SearchForm['role']; onChange: (r: SearchForm['role']) => void; error?: string }) {
  const meta = useJobsMeta();
  const q = value.text.trim().toLowerCase();
  const options = useMemo<ComboOption[]>(() => {
    const out: ComboOption[] = [];
    for (const c of meta.data?.categories ?? []) {
      for (const r of c.roles) {
        const alias = q ? r.aliases.find((a) => a.toLowerCase().includes(q)) : undefined;
        if (q && !r.name.toLowerCase().includes(q) && !alias) continue;
        out.push({ key: String(r.id), label: r.name, sub: alias && !r.name.toLowerCase().includes(q) ? alias : undefined, group: c.name });
      }
    }
    // Exact name first, then the catalogue order.
    return out.sort((a, b) => Number(b.label.toLowerCase() === q) - Number(a.label.toLowerCase() === q)).slice(0, 60);
  }, [meta.data, q]);
  const typed = value.text.trim();
  return (
    <Combobox label={t.role} value={value.text} placeholder={t.rolePlaceholder} hint={t.roleHint} error={error} loading={meta.isLoading}
      icon={<Search className="h-4 w-4" />} options={options} empty={t.roleNone}
      onText={(text) => onChange({ text })} onPick={(o) => onChange({ id: Number(o.key), text: o.label })}
      footer={typed.length >= 2 && !value.id && !options.some((o) => o.label.toLowerCase() === typed.toLowerCase())
        ? <button type="button" onMouseDown={(e) => { e.preventDefault(); onChange({ text: typed }); (document.activeElement as HTMLElement | null)?.blur(); }} className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-primary hover:bg-surface-2">{t.roleTyped(typed)}</button>
        : undefined} />
  );
}

function CityField({ value, onChange, error, optional }: { value: string; onChange: (v: string) => void; error?: string; optional: boolean }) {
  const q = useDebounced(value.trim(), 200);
  const s = useQuery({ queryKey: ['jobs', 'places', q.toLowerCase()], queryFn: async () => (await api.get<{ items: Place[] }>(`/jobs/locations?q=${encodeURIComponent(q)}`)).items, enabled: q.length >= 2, staleTime: 3_600_000 });
  const options = (s.data ?? []).filter((p) => p.name.toLowerCase() !== value.trim().toLowerCase() || (s.data?.length ?? 0) > 1).map((p) => ({ key: `${p.name}|${p.state}`, label: p.name, sub: p.state }));
  return (
    <Combobox label={t.city} value={value} onText={onChange} onPick={(o) => onChange(o.label)} options={options} placeholder={t.cityPlaceholder}
      icon={<MapPin className="h-4 w-4" />} loading={s.isFetching} empty={s.isFetched && q.length >= 2 ? t.cityNone : undefined}
      error={error} hint={optional ? t.cityHint : undefined} />
  );
}

function NearbyField({ form, set }: { form: SearchForm; set: (p: Partial<SearchForm>) => void }) {
  const radius = useDebounced(form.radiusKm, 300);
  const city = useDebounced(form.city.trim(), 400);
  const on = form.includeNearby && radius > 0 && city.length >= 2;
  const n = useQuery({ queryKey: ['jobs', 'nearby', city.toLowerCase(), radius], queryFn: () => api.get<NearbyPlaces>(`/jobs/locations/nearby?city=${encodeURIComponent(city)}&radius=${radius}`), enabled: on, staleTime: 3_600_000, retry: false });
  const excluded = new Set(form.excludeCities.map((c) => c.toLowerCase()));
  return (
    <div className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label={t.nearby} checked={form.includeNearby} onChange={(e) => set({ includeNearby: e.target.checked })} />
        <span className="text-sm font-semibold tabular-nums text-fg" aria-live="polite">{t.radius(form.radiusKm)}</span>
      </div>
      {form.includeNearby && (
        <>
          <input type="range" min={0} max={150} step={5} value={form.radiusKm} onChange={(e) => set({ radiusKm: Number(e.target.value) })}
            aria-label={t.radius(form.radiusKm)} className="w-full accent-[rgb(var(--gilt))]" />
          {on && (n.isLoading ? <p className="text-xs text-muted">{t.nearbyLoading}</p>
            : n.isError ? <p className="text-xs text-danger">{n.error instanceof ApiError ? n.error.message : t.cityNone}</p>
            : n.data && n.data.nearby.length === 0 ? <p className="text-xs text-muted">{t.nearbyNone(radius)}</p>
            : n.data ? (
              <div>
                <div className="flex flex-wrap gap-1.5">
                  {n.data.nearby.map((p) => {
                    const off = excluded.has(p.name.toLowerCase());
                    return (
                      <button key={p.name} type="button" aria-pressed={!off} onClick={() => set({ excludeCities: off ? form.excludeCities.filter((c) => c.toLowerCase() !== p.name.toLowerCase()) : [...form.excludeCities, p.name] })}
                        className={cx('chip py-1 transition', off ? 'border-dashed bg-transparent text-muted line-through' : 'border-primary/20 bg-primary-soft text-primary')}>
                        {p.name}<span className="font-normal opacity-70">{p.km} km</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-muted">{t.nearbyHelp}</p>
              </div>
            ) : null)}
        </>
      )}
    </div>
  );
}

function SearchFormView({ initial, onSubmit, editing, onCancel }: { initial: SearchForm; onSubmit: (f: SearchForm) => void; editing: boolean; onCancel?: () => void }) {
  const [form, setForm] = useState<SearchForm>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (p: Partial<SearchForm>) => { setForm((f) => ({ ...f, ...p })); setErrors({}); };
  const resume = useLatestResume();
  const profile = useProfile();
  const meta = useJobsMeta();
  const filled = useRef(editing);

  // First visit: skills from the latest resume, and a starting experience from the profile. Only once, never over the user's edits.
  useEffect(() => {
    if (filled.current || resume.isLoading || profile.isLoading) return;
    filled.current = true;
    const lvl = profile.data?.experienceLevel;
    setForm((f) => ({
      ...f,
      skills: f.skills.length ? f.skills : (resume.data?.skills ?? []).slice(0, 80),
      experience: f.experience.length ? f.experience : lvl === 'fresher' ? ['fresher', '0-1'] : lvl ? [lvl] : [],
    }));
  }, [resume.isLoading, profile.isLoading, resume.data, profile.data]);

  // A role typed or passed in the link that is really a catalogue role becomes that role.
  useEffect(() => {
    if (form.role.id || !meta.data || !form.role.text) return;
    const want = form.role.text.trim().toLowerCase();
    const hit = meta.data.categories.flatMap((c) => c.roles).find((r) => r.name.toLowerCase() === want);
    if (hit) setForm((f) => ({ ...f, role: { id: hit.id, text: hit.name } }));
  }, [meta.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const ro = remoteOnly(form.modes);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (form.role.text.trim().length < 2) err.role = t.needRole;
    if (!ro && form.city.trim().length < 2) err.city = t.needCity;
    if (form.modes.length === 0) err.modes = t.needMode;
    setErrors(err);
    if (Object.keys(err).length === 0) onSubmit({ ...form, role: { ...form.role, text: form.role.text.trim().replace(/\s+/g, ' ') }, city: ro && !form.city.trim() ? '' : form.city.trim() });
  };

  return (
    <form data-tour="jobs-search" onSubmit={submit} noValidate className="card card-framed max-w-3xl">
      <Group n={1} title={t.stepRole}>
        <RoleField value={form.role} onChange={(role) => set({ role })} error={errors.role} />
      </Group>

      <Group n={2} title={t.stepPlace}>
        <CityField value={form.city} onChange={(city) => set({ city, excludeCities: [] })} error={errors.city} optional={ro} />
        {!ro && <NearbyField form={form} set={set} />}
      </Group>

      <Group n={3} title={t.stepWork}>
        <div>
          <p className="mb-2 text-[0.8125rem] font-semibold">{t.modes}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t.modes}>
            {MODES.map((m) => <Chip key={m} on={form.modes.includes(m)} onClick={() => set({ modes: toggle(form.modes, m) })}>{t.modeLabels[m]}</Chip>)}
          </div>
          {errors.modes && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.modes}</p>}
          {form.modes.includes('remote') && <Checkbox className="mt-3" label={<span className="text-muted">{t.restricted}</span>} checked={form.includeRestrictedRemote} onChange={(e) => set({ includeRestrictedRemote: e.target.checked })} />}
        </div>
        <div>
          <p className="mb-2 text-[0.8125rem] font-semibold">{t.experience}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t.experience}>
            {EXP.map((x) => <Chip key={x} on={form.experience.includes(x)} onClick={() => set({ experience: toggle(form.experience, x) })}>{t.expLabels[x]}</Chip>)}
          </div>
          <p className="mt-1.5 text-xs text-muted">{t.experienceHint}</p>
        </div>
        <details className="group" open={form.employmentTypes.length > 0 || undefined}>
          <summary className="cursor-pointer text-[0.8125rem] font-semibold marker:text-gilt">{t.types}</summary>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t.types}>
            {TYPES.map((x) => <Chip key={x} on={form.employmentTypes.includes(x)} onClick={() => set({ employmentTypes: toggle(form.employmentTypes, x) })}>{t.typeLabels[x]}</Chip>)}
          </div>
        </details>
      </Group>

      <Group n={4} title={t.stepSkills}>
        <ChipInput label={t.skills} value={form.skills} onChange={(skills) => set({ skills })} placeholder={t.skillsPlaceholder} max={80}
          hint={resume.data ? t.skillsFromResume(resume.data.label) : undefined} />
        {!resume.isLoading && !resume.data && (
          <InlineNotice tone="primary" className="flex flex-wrap items-center justify-between gap-3">
            <span>{t.skillsNoResume}</span>
            <Link to="/resume" className={buttonClass('secondary', 'sm')}><Upload className="h-3.5 w-3.5" aria-hidden />{t.uploadResume}</Link>
          </InlineNotice>
        )}
      </Group>

      <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-5 sm:px-7">
        <Button type="submit" size="lg" icon={<Search className="h-4 w-4" />}>{t.search}</Button>
        {editing && onCancel && <Button variant="ghost" onClick={onCancel}>{S.common.cancel}</Button>}
      </div>
    </form>
  );
}

/* ================================================================== results */

function Facet({ title, items, selected, onToggle }: { title: string; items: Array<{ name: string; n: number }>; selected: string[]; onToggle: (v: string) => void }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, 6);
  return (
    <div className="border-t border-border pt-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">{title}</p>
      <ul className="space-y-1">
        {shown.map((f) => (
          <li key={f.name}>
            <label className="flex cursor-pointer items-center gap-2 rounded-md py-0.5 text-sm">
              <input type="checkbox" checked={selected.includes(f.name)} onChange={() => onToggle(f.name)} className="h-4 w-4 shrink-0 rounded border-border accent-[rgb(var(--primary))]" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-xs tabular-nums text-muted">{f.n}</span>
            </label>
          </li>
        ))}
      </ul>
      {items.length > 6 && <button type="button" onClick={() => setAll((a) => !a)} className="link mt-1.5 text-xs">{all ? t.showLess : t.showMore(items.length - 6)}</button>}
    </div>
  );
}

function RefineRail({ data, refine, set }: { data: JobSearchResult | undefined; refine: JobRefine; set: (p: Partial<JobRefine>) => void }) {
  const ctx = data?.context;
  const distances = ctx?.center ? [0, 5, 10, 20, 30, 50, 75, 100, 150].filter((k) => k < ctx.radiusKm) : [];
  const dirty = refine.companies.length + refine.sources.length + refine.requiredSkills.length > 0 || refine.salaryListed || refine.verifiedOnly || refine.postedWithinDays !== undefined || refine.maxDistanceKm !== undefined;
  return (
    <div className="space-y-4">
      <Select label={t.sort} value={refine.sort} onChange={(e) => set({ sort: e.target.value as JobRefine['sort'] })} options={Object.entries(t.sorts).map(([value, label]) => ({ value, label }))} />
      <Select label={t.posted} value={refine.postedWithinDays ? String(refine.postedWithinDays) : ''} onChange={(e) => set({ postedWithinDays: e.target.value ? Number(e.target.value) : undefined })}
        options={['', '1', '3', '7', '14', '30'].map((v) => ({ value: v, label: t.postedOptions[v]! }))} />
      {distances.length > 0 && (
        <Select label={t.distance} value={refine.maxDistanceKm === undefined ? '' : String(refine.maxDistanceKm)} onChange={(e) => set({ maxDistanceKm: e.target.value === '' ? undefined : Number(e.target.value) })}
          options={[{ value: '', label: t.distanceAny }, ...distances.map((k) => ({ value: String(k), label: t.distanceUpTo(k) }))]} />
      )}
      <div className="space-y-2 border-t border-border pt-4">
        <Checkbox label={t.salaryListed} checked={refine.salaryListed} onChange={(e) => set({ salaryListed: e.target.checked })} />
        <Checkbox label={t.verifiedOnly} checked={refine.verifiedOnly} onChange={(e) => set({ verifiedOnly: e.target.checked })} />
      </div>
      {data && (
        <>
          <Facet title={t.mustHave} items={data.facets.skills} selected={refine.requiredSkills} onToggle={(v) => set({ requiredSkills: toggle(refine.requiredSkills, v).slice(0, 10) })} />
          <Facet title={t.companies} items={data.facets.companies} selected={refine.companies} onToggle={(v) => set({ companies: toggle(refine.companies, v) })} />
          <Facet title={t.sources} items={data.facets.sources} selected={refine.sources} onToggle={(v) => set({ sources: toggle(refine.sources, v) })} />
        </>
      )}
      {dirty && <Button variant="ghost" size="sm" icon={<X className="h-3.5 w-3.5" />} onClick={() => set({ ...DEFAULT_REFINE, sort: refine.sort, view: refine.view })}>{t.clear}</Button>}
    </div>
  );
}

function Results({ form, refine, setRefine, onEdit }: { form: SearchForm; refine: JobRefine; setRefine: (r: JobRefine) => void; onEdit: () => void }) {
  const criteria = useMemo(() => toCriteria(form), [form]);
  const q = useInfiniteQuery({
    queryKey: [...jobKeys.search, criteria, refine],
    queryFn: ({ pageParam }) => api.post<JobSearchResult>('/jobs/search', { ...criteria, ...refine, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    staleTime: 2 * 60_000,
    placeholderData: (prev) => prev,
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
  });
  const set = (p: Partial<JobRefine>) => setRefine({ ...refine, ...p });
  const first = q.data?.pages[0];
  const items = (q.data?.pages ?? []).flatMap((p) => p.items);
  const ctx = first?.context;
  const included = ctx?.nearby.filter((n) => n.included) ?? [];
  const title = t.resultsTitle(ctx?.role.name ?? form.role.text);
  const placeLine = ctx ? `${t.place(ctx.center?.name ?? null, included.length, ctx.radiusKm)}${ctx.center && form.modes.includes('remote') ? `, ${t.remoteToo}` : ''}` : '';

  return (
    <>
      <PageHeader title={title} subtitle={placeLine}
        actions={<>
          <Link to="/jobs/saved" className={buttonClass('ghost')}><Bookmark className="h-4 w-4" aria-hidden />{t.savedJobs}</Link>
          <Button variant="secondary" icon={<PencilLine className="h-4 w-4" />} onClick={onEdit}>{t.editSearch}</Button>
        </>} />

      {q.isError && !first ? (
        <div className="card pb-8 text-center">
          <ErrorState message={errorText(q.error)} onRetry={q.error instanceof ApiError && q.error.status < 500 ? undefined : () => q.refetch()} />
          <Button variant="secondary" icon={<PencilLine className="h-4 w-4" />} onClick={onEdit}>{t.editSearch}</Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[15.5rem_1fr] lg:gap-8">
          {/* Refine: a sticky rail on wide screens, a fold-out on phones. */}
          <aside aria-label={t.refine}>
            <div className="hidden lg:sticky lg:top-20 lg:block"><RefineRail data={first} refine={refine} set={set} /></div>
            <details className="card p-4 lg:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden"><SlidersHorizontal className="h-4 w-4 text-gilt-ink" aria-hidden />{t.refine}</summary>
              <div className="mt-4"><RefineRail data={first} refine={refine} set={set} /></div>
            </details>
          </aside>

          <div className="min-w-0" data-tour="jobs-search">
            <Tabs label={t.title} value={refine.view} onChange={(view) => set({ view })} tabs={[
              { id: 'matches', label: t.tabMatches, badge: first ? <span className="rounded-full bg-surface-2 px-2 py-0.5 text-2xs tabular-nums text-muted">{first.counts.matches}</span> : undefined },
              { id: 'unknown_mode', label: t.tabUnknown, badge: first ? <span className="rounded-full bg-surface-2 px-2 py-0.5 text-2xs tabular-nums text-muted">{first.counts.unknownMode}</span> : undefined },
            ]} />
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              {first && first.total > 0 && <p className="text-xs tabular-nums text-muted">{t.count(items.length, first.total)}</p>}
            </div>
            {refine.view === 'unknown_mode' && first && first.total > 0 && <InlineNotice tone="warning" className="mb-4">{t.unknownNote}</InlineNotice>}
            {first?.widened && first.widened.roles.length > 0 && (
              <InlineNotice tone="primary" className="mb-4">
                {first.widened.step === 'related' ? t.widenedRelated(ctx?.role.name ?? '', first.widened.roles) : t.widenedTop(ctx?.role.name ?? '', first.widened.roles)}
              </InlineNotice>
            )}
            {first && !ctx?.matchAvailable && <InlineNotice tone="primary" className="mb-4">{t.whyNoSkills}</InlineNotice>}

            {q.isLoading ? (
              <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
            ) : items.length === 0 ? (
              <div className="card">
                <EmptyState title={t.emptyTitle} message={refine.view === 'unknown_mode' ? t.emptyUnknown : first?.lastRefreshAt ? t.emptyBody : t.noJobsYet}
                  action={<Button variant="secondary" icon={<PencilLine className="h-4 w-4" />} onClick={onEdit}>{t.editSearch}</Button>} />
              </div>
            ) : (
              <div className={cx('transition-opacity', q.isPlaceholderData && 'opacity-60')} aria-busy={q.isFetching || undefined}>
                <Stagger as="ul" className="space-y-3">
                  {items.map((j) => <StaggerItem as="li" key={j.id} className="list-none"><JobRow job={j} from="search" /></StaggerItem>)}
                </Stagger>
                {q.hasNextPage && <div className="mt-5 text-center"><Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{t.loadMore}</Button></div>}
              </div>
            )}
            <div className="mt-8"><SiteLinks links={first?.siteLinks ?? []} /></div>
          </div>
        </div>
      )}
    </>
  );
}

/* ================================================================== page */

export default function FindJobs() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const linkRole = params.get('role')?.trim().slice(0, 80) ?? '';
  const [stored, setStored] = useState(() => (linkRole ? null : loadSearch()));
  const [editing, setEditing] = useState(!stored);
  useDocumentTitle(!editing && stored ? t.resultsTitle(stored.form.role.text) : t.title);

  // A link like /jobs?role=Data Analyst starts a fresh form with that role.
  useEffect(() => { if (linkRole) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const initial: SearchForm = stored?.form ?? { ...blankForm(), role: { text: linkRole || user?.targetRole || '' } };

  const submit = (form: SearchForm) => {
    const next = { form, refine: { ...DEFAULT_REFINE } };
    storeSearch(next);
    setStored(next);
    setEditing(false);
    window.scrollTo({ top: 0 });
  };

  if (!editing && stored) {
    return <Results form={stored.form} refine={stored.refine} onEdit={() => setEditing(true)}
      setRefine={(refine) => { const next = { ...stored, refine }; storeSearch(next); setStored(next); }} />;
  }

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle}
        actions={<Link to="/jobs/saved" className={buttonClass('ghost')}><Bookmark className="h-4 w-4" aria-hidden />{t.savedJobs}</Link>} />
      {/* New visitors see the trusted companies first; someone editing a search sees the form first. */}
      {!stored && <Browse />}
      <section aria-labelledby="search-h" className="border-t border-border pt-8">
        <h2 id="search-h" className="text-[1.5rem]">{t.searchTitle}</h2>
        <p className="mb-5 mt-1 text-sm text-muted">{t.searchBody}</p>
        <SearchFormView key={stored ? 'edit' : 'new'} initial={initial} editing={Boolean(stored)} onCancel={() => setEditing(false)}
          onSubmit={submit} />
      </section>
      {stored && <div className="mt-10"><Browse /></div>}
    </>
  );
}
