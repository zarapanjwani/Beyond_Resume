import { describe, it, expect } from 'vitest';
import { EXPERIENCE_LEVELS, experienceLevelSchema, experienceText, isExperienced, profileSchema } from '../src/schemas/profile.js';

describe('one experience scale for the whole app', () => {
  it('has exactly four levels: Fresher, 0-1, 1-3, 3-5', () => {
    expect([...EXPERIENCE_LEVELS]).toEqual(['fresher', '0-1', '1-3', '3-5']);
  });
  it('maps the old words from older app versions instead of refusing them', () => {
    const s = experienceLevelSchema('x');
    expect(s.parse('intern')).toBe('fresher');
    expect(s.parse('experienced')).toBe('1-3');
    expect(s.parse('3-5')).toBe('3-5');
    expect(s.safeParse('5-8').success).toBe(false);
    expect(s.safeParse('internship').success).toBe(false);
  });
  it('profile accepts the new levels', () => {
    const ok = profileSchema.safeParse({ degree: 'B.Tech', fieldOfStudy: 'Computer Science', institution: 'Some College', graduationYear: 2026, experienceLevel: '0-1' });
    expect(ok.success).toBe(true);
  });
  it('only 1-3 and 3-5 years count as experienced for interviews and roadmaps', () => {
    expect(['fresher', '0-1', '1-3', '3-5', null].map(isExperienced)).toEqual([false, false, true, true, false]);
  });
  it('AI prompts get plain words, never a bare code', () => {
    expect(experienceText('1-3')).toBe('1 to 3 years of work experience');
    expect(experienceText(null)).toMatch(/^Fresher/);
  });
});
