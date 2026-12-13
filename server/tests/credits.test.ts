import { describe, it, expect } from 'vitest';
import { evaluateBalance } from '../src/services/creditsService.js';
import { CREDIT_COSTS } from '../src/config/credits.js';
import { istMonth, nextRefillDate, currentYear } from '../src/utils/time.js';
import { graduationYearError, GRAD_YEAR_ERROR } from '../src/schemas/profile.js';

describe('credit math', () => {
  it('knows when a user cannot pay', () => {
    expect(evaluateBalance(4, 10)).toMatchObject({ ok: false, shortBy: 6 });
    expect(evaluateBalance(10, 10).ok).toBe(true);
  });
  it('costs match the PRD', () => {
    expect(CREDIT_COSTS.JD_MATCH).toBe(5);
    expect(CREDIT_COSTS.RESUME_AI_BUILD).toBe(5);
    expect(CREDIT_COSTS.INTERVIEW_APTITUDE + CREDIT_COSTS.INTERVIEW_TECHNICAL + CREDIT_COSTS.INTERVIEW_HR).toBe(30);
  });
});

describe('IST month helpers', () => {
  it('uses the IST calendar month, not UTC', () => {
    // 2026-11-30 19:00 UTC is already 2026-12-01 00:30 in IST
    expect(istMonth(new Date('2026-11-30T19:00:00Z'))).toBe('2026-12');
    expect(istMonth(new Date('2026-11-30T17:00:00Z'))).toBe('2026-11');
  });
  it('computes the next refill date at 00:00 IST on the 1st', () => {
    expect(nextRefillDate(new Date('2026-11-27T10:00:00Z'))).toBe('2026-11-30T18:30:00.000Z');
    expect(nextRefillDate(new Date('2026-12-15T10:00:00Z'))).toBe('2026-12-31T18:30:00.000Z');
  });
});

describe('graduation year rule', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  it('allows this year up to +10', () => {
    expect(currentYear(now)).toBe(2026);
    expect(graduationYearError(2026, now)).toBeNull();
    expect(graduationYearError(2036, now)).toBeNull();
  });
  it('allows past years, because experienced users finished long ago', () => {
    expect(graduationYearError(2025, now)).toBeNull();
    expect(graduationYearError(2010, now)).toBeNull();
  });
  it('rejects nonsense years and too far ahead', () => {
    expect(graduationYearError(1850, now)).toBe(GRAD_YEAR_ERROR);
    expect(graduationYearError(2037, now)).toMatch(/cannot be more than 2036/);
  });
});
