import { describe, it, expect } from 'vitest';
import { computeReadiness } from '../src/services/dashboardService.js';

describe('readiness', () => {
  it('is 0 for an empty account', () => {
    expect(computeReadiness({ profileFilled: 0, skills: 0, projects: 0, interviewAvg: null, roadmapDone: 0, roadmapTotal: 0 }).score).toBe(0);
  });
  it('is 100 when everything is complete and caps overflow', () => {
    expect(computeReadiness({ profileFilled: 5, skills: 40, projects: 9, interviewAvg: 100, roadmapDone: 10, roadmapTotal: 10 }).score).toBe(100);
  });
  it('weights add up to 100 and tips point somewhere', () => {
    const r = computeReadiness({ profileFilled: 5, skills: 6, projects: 1, interviewAvg: 60, roadmapDone: 1, roadmapTotal: 4 });
    expect(r.factors.reduce((a, f) => a + f.weight, 0)).toBe(100);
    expect(r.factors.every((f) => f.to.startsWith('/'))).toBe(true);
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
  });
});
