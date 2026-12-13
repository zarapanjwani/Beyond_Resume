import { describe, it, expect } from 'vitest';
import { rolePreCheck, validateRolesTop5, validateGap, validateRoadmap, validateProjects, referencesResume, INVALID_ROLE_MESSAGE, phaseKeys, unlockState, keyAllowed } from '../src/services/careerService.js';
import type { RoleRec, RoadmapAi, ProjectIdea } from '../src/ai/schemas/career.js';

const resume = {
  skills: ['React', 'Node.js', 'MongoDB', 'JavaScript'],
  projects: [{ title: 'Chatly Chat App', tech_stack: ['React', 'Socket.io'], description: 'x' }],
};
const role = (over: Partial<RoleRec> = {}): RoleRec => ({
  role: 'Frontend Developer',
  category: 'technical',
  match_reason: 'Strong React skills shown in Chatly Chat App.',
  matched_skills: ['React'],
  missing_core_skills: ['TypeScript'],
  ...over,
});
const five = (): RoleRec[] => ['Frontend Developer', 'Full Stack Developer', 'Backend Developer', 'Web Developer', 'MERN Stack Developer'].map((r) => role({ role: r }));

describe('role pre-check', () => {
  it('accepts real roles and rejects junk', () => {
    for (const ok of ['HR Manager', 'Content Writer', 'Backend Developer', 'Digital Marketer', 'Accountant']) expect(rolePreCheck(ok)).toBeNull();
    for (const bad of ['', 'a', '12345', '!!!???', 'asdf', 'test', 'aaaaaa', 'x'.repeat(61), '1234 5678 90']) expect(rolePreCheck(bad)).toBe(INVALID_ROLE_MESSAGE);
  });
});

describe('Top 5 validation', () => {
  it('accepts a good set', () => expect(validateRolesTop5(five(), resume)).toBeNull());
  it('rejects wrong count and duplicates', () => {
    expect(validateRolesTop5(five().slice(0, 4), resume)).toMatch(/exactly 5/);
    const dup = five();
    dup[1] = role({ role: 'frontend  developer' });
    expect(validateRolesTop5(dup, resume)).toMatch(/duplicated/);
  });
  it('rejects reasons that do not reference the resume', () => {
    const r = five();
    r[2] = role({ role: 'Backend Developer', match_reason: 'Great fit for many companies.' });
    expect(validateRolesTop5(r, resume)).toMatch(/must mention a real skill/);
  });
  it('rejects matched skills that are not in the resume', () => {
    const r = five();
    r[0] = role({ matched_skills: ['Kubernetes'] });
    expect(validateRolesTop5(r, resume)).toMatch(/not in the resume/);
  });
  it('understands synonyms when matching', () => {
    expect(referencesResume('Good at reactjs work', resume)).toBe(true);
    expect(referencesResume('Good at cooking', resume)).toBe(false);
  });
});

describe('gap analysis validation', () => {
  it('rejects invented matched skills and overlap', () => {
    expect(validateGap({ matched_skills: ['Docker'], missing_skills: [], readiness_level: 'Beginner', summary: 's' }, resume)).toMatch(/Not found/);
    expect(validateGap({ matched_skills: ['react'], missing_skills: ['React'], readiness_level: 'Beginner', summary: 's' }, resume)).toMatch(/already has/);
    expect(validateGap({ matched_skills: ['React'], missing_skills: ['TypeScript'], readiness_level: 'Developing', summary: 's' }, resume)).toBeNull();
  });
});

const phase = (order: number, skills: string[]) => ({ order, title: `Phase ${order}`, durationWeeks: 3, goals: ['g'], skillsToLearn: skills, learningTopics: ['t'], practiceTasks: ['p'], milestone: 'm', ideas: { beginner: { title: 'a', summary: 'a' }, intermediate: { title: 'b', summary: 'b' }, advanced: { title: 'c', summary: 'c' }, jobReady: { title: 'd', summary: 'd' } } });
const roadmap = (phases: RoadmapAi['phases']): RoadmapAi => ({ summary: 's', requiredTechnologies: ['Docker'], phases, jobReadyChecklist: ['a', 'b', 'c'] });

describe('roadmap validation', () => {
  it('requires every phase to cover a missing or required skill', () => {
    const ok = roadmap([phase(1, ['TypeScript']), phase(2, ['Docker']), phase(3, ['typescript basics'])]);
    expect(validateRoadmap(ok, ['TypeScript'])).toBeNull();
    const bad = roadmap([phase(1, ['TypeScript']), phase(2, ['Gardening']), phase(3, ['Docker'])]);
    expect(validateRoadmap(bad, ['TypeScript'])).toMatch(/Phase 2/);
  });
  it('rejects made-up URLs and wrong ordering', () => {
    const withUrl = roadmap([phase(1, ['TypeScript']), phase(2, ['Docker']), phase(3, ['TypeScript'])]);
    withUrl.phases[0]!.learningTopics = ['See https://example.com/course'];
    expect(validateRoadmap(withUrl, ['TypeScript'])).toMatch(/URL/);
    const wrongOrder = roadmap([phase(2, ['TypeScript']), phase(1, ['Docker']), phase(3, ['TypeScript'])]);
    expect(validateRoadmap(wrongOrder, ['TypeScript'])).toMatch(/order/);
  });
});

const project = (over: Partial<ProjectIdea> = {}): ProjectIdea => ({
  title: 'Task API with Docker',
  difficulty: 'Intermediate',
  description: 'd',
  learningObjectives: ['o'],
  techStack: ['Node.js', 'Docker'],
  skillsGained: ['Docker'],
  keyFeatures: ['a', 'b'],
  suggestedSteps: ['a', 'b'],
  linkedPhase: 2,
  industryRelevance: 'r',
  ...over,
});

describe('project validation', () => {
  const missing = ['Docker', 'TypeScript'];
  it('accepts good projects', () => {
    expect(validateProjects([project(), project({ title: 'Typed Blog Platform', skillsGained: ['TypeScript'], linkedPhase: 1 }), project({ title: 'Monitoring Dashboard Tool' })], missing, [1, 2, 3], ['Chatly Chat App'])).toBeNull();
  });
  it('rejects phases that do not exist, unrelated skills and copies of existing projects', () => {
    expect(validateProjects([project({ linkedPhase: 9 })], missing, [1, 2], [])).toMatch(/linkedPhase/);
    expect(validateProjects([project({ skillsGained: ['Cooking'] })], missing, [1, 2], [])).toMatch(/missing skills/);
    expect(validateProjects([project({ title: 'Chatly Chat App Clone' })], missing, [1, 2], ['Chatly Chat App'])).toMatch(/too similar/);
  });
});

describe('roadmap levels', () => {
  const phases = [{ order: 1, practiceTasks: ['a', 'b'] }, { order: 2, practiceTasks: ['c'] }, { order: 3 }];
  it('opens only the first level at the start', () => {
    const st = unlockState(phases, new Set());
    expect(st.levels.map((l) => l.unlocked)).toEqual([true, false, false]);
    expect(st.checklistUnlocked).toBe(false);
  });
  it('opens the next level when every task of the earlier level is ticked', () => {
    expect(unlockState(phases, new Set(['p1t0'])).levels[1]!.unlocked).toBe(false);
    const st = unlockState(phases, new Set(['p1t0', 'p1t1']));
    expect(st.levels[0]!.complete).toBe(true);
    expect(st.levels[1]!.unlocked).toBe(true);
  });
  it('uses one key for a level that has no practice tasks and opens the checklist after the last level', () => {
    expect(phaseKeys(phases[2]!)).toEqual(['p3']);
    const all = new Set(['p1t0', 'p1t1', 'p2t0', 'p3']);
    expect(unlockState(phases, all).checklistUnlocked).toBe(true);
  });
  it('refuses ticks on locked levels, unknown keys and a locked checklist', () => {
    expect(keyAllowed('p1t0', phases, 5, new Set())).toBeNull();
    expect(keyAllowed('p2t0', phases, 5, new Set())).not.toBeNull();
    expect(keyAllowed('p1t9', phases, 5, new Set())).not.toBeNull();
    expect(keyAllowed('c0', phases, 5, new Set())).not.toBeNull();
    expect(keyAllowed('c0', phases, 5, new Set(['p1t0', 'p1t1', 'p2t0', 'p3']))).toBeNull();
    expect(keyAllowed('c7', phases, 5, new Set(['p1t0', 'p1t1', 'p2t0', 'p3']))).not.toBeNull();
  });
});
