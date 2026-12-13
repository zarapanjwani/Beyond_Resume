import { describe, it, expect } from 'vitest';
import { BACKFILL_TEST_EMAIL_RE, accountCounts, ownerScope, userScope } from '../src/admin/audience.js';

describe('real vs test account counts', () => {
  it('splits real, test and all', () => {
    expect(accountCounts([{ is_test: false, n: 7 }, { is_test: true, n: 31 }])).toEqual({ real: 7, test: 31, all: 38 });
  });
  it('is zero for a missing group', () => {
    expect(accountCounts([{ is_test: true, n: 4 }])).toEqual({ real: 0, test: 4, all: 4 });
    expect(accountCounts([{ is_test: false, n: 3 }])).toEqual({ real: 3, test: 0, all: 3 });
    expect(accountCounts([])).toEqual({ real: 0, test: 0, all: 0 });
  });
  it('counts real users only unless test users are asked for', () => {
    expect(userScope(false)).toBe('NOT u.is_test');
    expect(userScope(true)).toBe('TRUE');
    expect(ownerScope(false, 'activities.user_id')).toContain('tu.is_test');
    expect(ownerScope(false, 'activities.user_id')).toContain('activities.user_id IS NULL');
    expect(ownerScope(true, 'activities.user_id')).toBe('TRUE');
  });
  it('refuses anything but a plain column name in the SQL helpers', () => {
    expect(() => userScope(false, 'u.is_test; DROP TABLE users')).toThrow();
    expect(() => ownerScope(false, "x' OR 1=1")).toThrow();
  });
});

describe('backfill email patterns', () => {
  it('matches the addresses our test scripts use', () => {
    for (const e of ['e2e_1765432100000@example.com', 'e2e6_1765432100000@example.com', 'e2e8_1@example.com', 'smoke_1765432100000@example.com',
      'smoke_jobs_1765432100000@example.com', 'ui1765432100000@example.com', 'tour17654@example.com', 'walk1@example.com', 'dup42@example.com']) {
      expect(BACKFILL_TEST_EMAIL_RE.test(e), e).toBe(true);
    }
  });
  it('never matches real-looking addresses', () => {
    for (const e of ['sneha@gmail.com', 'e2e_123@gmail.com', 'ui123@example.org', 'priya@example.com', 'smoke@example.com', 'mytour1@example.com',
      'signup_check_1765432100000@example.com', 'e2e_abc@example.com', 'owner@example.com']) {
      expect(BACKFILL_TEST_EMAIL_RE.test(e), e).toBe(false);
    }
  });
});

describe('migration 016', () => {
  it('backfills with exactly the pattern the code documents', async () => {
    const { readFile } = await import('node:fs/promises');
    const sql = await readFile(new URL('../migrations/016_test_accounts.sql', import.meta.url), 'utf8');
    const m = /email\) ~ '([^']+)'/.exec(sql);
    expect(m?.[1]).toBe(BACKFILL_TEST_EMAIL_RE.source);
    expect(sql).toMatch(/is_test boolean NOT NULL DEFAULT false/);
  });
});
