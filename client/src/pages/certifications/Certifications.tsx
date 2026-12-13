import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, ChevronDown, ExternalLink, Info } from 'lucide-react';
import { S } from '@/content/strings';
import { TRACKS, certsFor, trackForRole, type Cert, type Track } from '@/content/certifications';
import { Badge, PageHeader, Stagger, StaggerItem, buttonClass } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useCareerHistory, useProfile, useRecommendations } from '@/services/queries';
import type { ExperienceLevel } from '@/services/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/utils/format';

const t = S.certifications;
const LEVELS: ExperienceLevel[] = ['fresher', '0-1', '1-3', '3-5'];
const isLevel = (v: string | null | undefined): v is ExperienceLevel => !!v && (LEVELS as string[]).includes(v);

/**
 * Certifications for the user's role and experience. Website only: the list lives in
 * content/certifications.ts and every card links straight to the provider's official page.
 */
export default function Certifications() {
  useDocumentTitle(t.title);
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const profile = useProfile();
  const recs = useRecommendations();
  const history = useCareerHistory();

  // The user's own roles: target role first, then suggested roles, then roles they built roadmaps for.
  const myRoles = useMemo(() => {
    const out: string[] = [];
    const add = (r?: string | null) => { const v = r?.trim(); if (v && !out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v); };
    add(params.get('role'));
    add(user?.targetRole);
    for (const r of recs.data?.recommendation?.roles ?? []) add(r.role);
    for (const r of history.data?.roadmaps ?? []) add(r.role);
    return out;
  }, [params, user?.targetRole, recs.data, history.data]);

  const [pick, setPick] = useState<string | null>(null);
  const selected = pick ?? (myRoles[0] ? `role:${myRoles[0]}` : `track:${TRACKS[0]!.id}`);
  const [level, setLevel] = useState<ExperienceLevel | null>(null);
  const lvl: ExperienceLevel = level ?? (isLevel(params.get('level')) ? (params.get('level') as ExperienceLevel) : isLevel(profile.data?.experienceLevel) ? profile.data!.experienceLevel! : 'fresher');

  const role = selected.startsWith('role:') ? selected.slice(5) : null;
  const track: Track | null = role ? trackForRole(role) : TRACKS.find((x) => `track:${x.id}` === selected) ?? null;
  const result = track ? certsFor(track, lvl) : null;

  const choose = (v: string) => {
    setPick(v);
    const next = new URLSearchParams(params);
    if (v.startsWith('role:')) next.set('role', v.slice(5)); else next.delete('role');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <section className="card mb-6 grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end" aria-label={t.title}>
        <div>
          <label htmlFor="cert-role" className="mb-1.5 block text-[0.8125rem] font-semibold">{t.roleLabel}</label>
          <div className="relative">
            <select id="cert-role" value={selected} onChange={(e) => choose(e.target.value)} className="input-base appearance-none pr-9">
              {myRoles.length > 0 && <optgroup label={t.yourRoles}>{myRoles.map((r) => <option key={r} value={`role:${r}`}>{r}</option>)}</optgroup>}
              <optgroup label={t.allTracks}>{TRACKS.map((x) => <option key={x.id} value={`track:${x.id}`}>{x.label}</option>)}</optgroup>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[0.8125rem] font-semibold">{t.levelLabel}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.levelLabel}>
            {LEVELS.map((x) => (
              <button key={x} type="button" role="radio" aria-checked={lvl === x} onClick={() => setLevel(x)} className={cx('option whitespace-nowrap px-3.5 py-1.5', lvl === x && 'option-selected')}>{t.levels[x]}</button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">{t.levelHint}</p>
        </fieldset>
      </section>

      {role && <p className="mb-4 text-sm text-muted" role="status">{track ? t.matchedFrom(role, track.label) : t.noTrack(role)}</p>}

      {result && track && (
        <div className="space-y-10">
          <section aria-labelledby="cert-main">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="cert-main" className="text-xl">{t.mainTitle}</h2>
              <p className="text-sm text-muted">{t.forTrack(track.label, t.levels[lvl]!)} · {t.count(result.main.length)}</p>
            </div>
            {result.main.length === 0 ? <p className="card p-5 text-sm text-muted">{t.none}</p> : <CertGrid certs={result.main} />}
          </section>
          {result.general.length > 0 && (
            <section aria-labelledby="cert-general">
              <h2 id="cert-general" className="mb-4 text-xl">{t.generalTitle}</h2>
              <CertGrid certs={result.general} />
            </section>
          )}
        </div>
      )}

      <p className="mt-10 flex items-start gap-2 border-t border-border pt-5 text-xs leading-relaxed text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t.note}</p>
    </>
  );
}

const COST_TONE = { free: 'success', free_to_learn: 'gilt', paid: 'neutral' } as const;

function CertGrid({ certs }: { certs: Cert[] }) {
  return (
    <Stagger as="ul" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {certs.map((c) => (
        <StaggerItem as="li" key={c.id} className="card flex flex-col p-5">
          <div className="flex items-start gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"><Award className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h3 className="font-serif text-[1.05rem] font-normal leading-snug">{c.name}</h3>
              <p className="mt-0.5 text-xs text-muted">{t.by(c.provider)}</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-fg/85">{c.about}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone={COST_TONE[c.cost]}>{t.cost[c.cost]}</Badge>
            <Badge className="whitespace-normal">{t.levelsFit}: {c.levels.map((l) => t.levels[l]).join(', ')}</Badge>
          </div>
          <div className="mt-auto pt-4">
            <a href={c.url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md', 'w-full gap-2')}>
              {t.open(c.site)}<ExternalLink className="h-4 w-4" aria-hidden /><span className="sr-only">{t.newTab}</span>
            </a>
          </div>
        </StaggerItem>
      ))}
    </Stagger>
  );
}

