import { describe, it, expect } from 'vitest';
import { computeMatch, resolveJdInput, validateAnalysis, JD_CONFLICT_MESSAGE } from '../src/services/jdService.js';

const resume = {
  skills: ['React', 'JavaScript', 'Node.js', 'MongoDB', 'Git'],
  projects: [{ title: 'Chatly', tech_stack: ['Socket.io', 'Docker'], description: '' }],
};

describe('JD input conflict rule', () => {
  it('rejects text + file together', () => {
    expect(() => resolveJdInput({ jdText: 'some text', hasFile: true })).toThrowError(JD_CONFLICT_MESSAGE);
    try {
      resolveJdInput({ jdText: 'some text', hasFile: true });
    } catch (e) {
      expect((e as { code: string }).code).toBe('JD_INPUT_CONFLICT');
    }
  });
  it('rejects neither', () => {
    expect(() => resolveJdInput({ jdText: '   ', hasFile: false })).toThrowError(/Paste the job description/);
    expect(() => resolveJdInput({ hasFile: false })).toThrow();
  });
  it('accepts exactly one', () => {
    expect(resolveJdInput({ jdText: 'text', hasFile: false })).toBe('text');
    expect(resolveJdInput({ jdText: '', hasFile: true })).toBe('pdf');
    expect(resolveJdInput({ jdText: '   ', hasFile: true })).toBe('pdf');
  });
});

describe('match score (required 70% / preferred 30%)', () => {
  it('computes a weighted score with synonyms and project tech', () => {
    const r = computeMatch({ requiredSkills: ['reactjs', 'Node', 'TypeScript', 'Docker'], preferredSkills: ['MongoDB', 'AWS'] }, resume);
    // required: React, Node.js, Docker matched = 3/4 -> 0.75 ; preferred: MongoDB matched = 1/2 -> 0.5
    expect(r.requiredPct).toBe(75);
    expect(r.preferredPct).toBe(50);
    expect(r.score).toBe(Math.round((0.7 * 0.75 + 0.3 * 0.5) * 100)); // 68
    expect(r.matched).toEqual(['React', 'Node.js', 'Docker', 'MongoDB']);
    expect(r.missing).toEqual(['TypeScript', 'AWS']);
  });
  it('is deterministic and uses full weight when only one group exists', () => {
    const jd = { requiredSkills: ['React', 'Git'], preferredSkills: [] };
    expect(computeMatch(jd, resume).score).toBe(100);
    expect(computeMatch(jd, resume).score).toBe(computeMatch(jd, resume).score);
    expect(computeMatch({ requiredSkills: [], preferredSkills: ['AWS'] }, resume).score).toBe(0);
  });
  it('returns null when the JD has no skills, and does not double count a skill listed twice', () => {
    expect(computeMatch({ requiredSkills: [], preferredSkills: [] }, resume).score).toBeNull();
    const r = computeMatch({ requiredSkills: ['React'], preferredSkills: ['react', 'AWS'] }, resume);
    expect(r.matchedPreferred).toEqual([]);
    expect(r.missingPreferred).toEqual(['AWS']);
  });
  it('counts a multi-word phrase that names a resume skill', () => {
    expect(computeMatch({ requiredSkills: ['Hands-on experience with Node.js and Express'], preferredSkills: [] }, resume).score).toBe(100);
  });
});

describe('analysis validation', () => {
  it('requires strengths to reference the resume', () => {
    const base = { skillGaps: [], improvementAreas: [], resumeSuggestions: [], summary: 's' };
    expect(validateAnalysis({ ...base, strengths: ['Strong React experience'] }, resume, 2)).toBeNull();
    expect(validateAnalysis({ ...base, strengths: ['Great team player'] }, resume, 2)).toMatch(/must reference/);
    expect(validateAnalysis({ ...base, strengths: [] }, resume, 2)).toMatch(/at least one strength/);
    expect(validateAnalysis({ ...base, strengths: [] }, resume, 0)).toBeNull();
  });
});
