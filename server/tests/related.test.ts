import { describe, expect, it } from 'vitest';
import { baseRoleName, CLOSE_SCORE, rankRelatedRoles, type CatalogueRole } from '../src/discovery/related.js';
import { ROLE_SEEDS } from '../src/discovery/roles.js';
import { evaluate, type Criteria, type JobForMatch } from '../src/discovery/matching.js';

const catalogue: CatalogueRole[] = ROLE_SEEDS.map((r, i) => ({ id: i + 1, name: r.name, category: r.category, aliases: r.aliases ?? [], skills: r.skills ?? [] }));
const names = (role: { name: string; aliases: string[] }, n = 5) => rankRelatedRoles(role, catalogue).slice(0, n).map((r) => r.name);

describe('baseRoleName', () => {
  it('drops level words', () => {
    expect(baseRoleName('Junior Web Developer')).toBe('Web Developer');
    expect(baseRoleName('Sr. Data Analyst')).toBe('Data Analyst');
    expect(baseRoleName('Software Engineer II')).toBe('Software Engineer');
    expect(baseRoleName('Graduate Trainee Accountant')).toBe('Accountant');
  });
  it('returns null when nothing changes', () => {
    expect(baseRoleName('Web Developer')).toBeNull();
    expect(baseRoleName('Frontend Developer')).toBeNull();
  });
});

describe('rankRelatedRoles', () => {
  it('a web developer is close to frontend and full stack roles', () => {
    const top = names({ name: 'Junior Web Developer', aliases: [] });
    expect(top).toContain('Frontend Developer');
    expect(top).toContain('Full Stack Developer');
    expect(top).not.toContain('Data Analyst');
    expect(top).not.toContain('Accountant');
  });
  it('a catalogue role ranks its own family first and never itself', () => {
    const fe = catalogue.find((r) => r.name === 'Frontend Developer')!;
    const top = names(fe);
    expect(top).not.toContain('Frontend Developer');
    expect(top.slice(0, 3)).toContain('React Developer');
  });
  it('data roles stay with data roles', () => {
    const da = catalogue.find((r) => r.name === 'Data Analyst')!;
    const top = names(da, 3);
    expect(top.some((n) => /Business Intelligence|Data Scientist|Data Engineer/.test(n))).toBe(true);
    expect(top).not.toContain('Android Developer');
  });
  it('the closest web roles count as closely related', () => {
    const ranked = rankRelatedRoles({ name: 'Web Developer', aliases: [] }, catalogue);
    expect(ranked[0]!.score).toBeGreaterThanOrEqual(CLOSE_SCORE);
  });
  it('a role with nothing in common gives an empty list', () => {
    expect(rankRelatedRoles({ name: 'Zookeeper', aliases: [] }, catalogue)).toEqual([]);
  });
});

describe('evaluate when widened', () => {
  const job: JobForMatch = { title: 'Web Developer', cities: ['Ahmedabad'], city: 'Ahmedabad', lat: 23.02, lon: 72.57, work_mode: 'onsite', remote_scope: null, employment_type: 'full_time', exp_min: 0, exp_max: 1, skills: [], preferred_skills: [] };
  const criteria: Criteria = { role: { name: 'Junior Web Developer', aliases: [] }, skills: [], experience: ['0-1'], employmentTypes: [], modes: ['onsite', 'remote', 'hybrid'], center: { name: 'Ahmedabad', lat: 23.02, lon: 72.57 }, radiusKm: 80, places: ['Ahmedabad'], includeRestrictedRemote: false };

  it('the exact search does not show a merely similar title', () => {
    expect(evaluate(job, criteria).include).toBe(false);
  });
  it('the widened search shows it, marked related, and keeps the other filters', () => {
    const ev = evaluate(job, { ...criteria, role: { name: 'Web Developer', aliases: [] } }, { widened: true });
    expect(ev.include && ev.explanation.role.level).toBe('related');
    expect(evaluate({ ...job, exp_min: 5, exp_max: null }, { ...criteria, role: { name: 'Web Developer', aliases: [] } }, { widened: true }).include).toBe(false);
    expect(evaluate({ ...job, cities: ['Delhi'], city: 'Delhi', lat: 28.6, lon: 77.2 }, { ...criteria, role: { name: 'Web Developer', aliases: [] } }, { widened: true }).include).toBe(false);
  });
});
