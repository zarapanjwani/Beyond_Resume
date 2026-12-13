import { describe, it, expect } from 'vitest';
import { failedPasswordRules } from '../src/utils/passwordRules.js';

describe('password rules', () => {
  const ctx = { name: 'Priya Sharma', email: 'priya.sharma@example.com' };
  it('accepts a strong password', () => {
    expect(failedPasswordRules('Tr@vel-Mango-42', ctx)).toEqual([]);
  });
  it('rejects short, missing classes and spaces', () => {
    expect(failedPasswordRules('Ab1!', ctx).length).toBeGreaterThan(0);
    expect(failedPasswordRules('alllowercase1!', ctx)).toContain('One uppercase letter');
    expect(failedPasswordRules('ALLUPPERCASE1!', ctx)).toContain('One lowercase letter');
    expect(failedPasswordRules('NoNumbers!!', ctx)).toContain('One number');
    expect(failedPasswordRules('NoSpecial123', ctx)).toContain('One special character');
    expect(failedPasswordRules('Has Space1!', ctx)).toContain('No spaces');
  });
  it('rejects passwords containing the name or email part', () => {
    expect(failedPasswordRules('Priya@12345', ctx)).toContain('Must not contain your name or email');
    expect(failedPasswordRules('Sharma#9876', ctx)).toContain('Must not contain your name or email');
    expect(failedPasswordRules('xx.priya.sharma!1A', ctx)).toContain('Must not contain your name or email');
  });
  it('rejects very common passwords', () => {
    expect(failedPasswordRules('Password@123', {})).toContain('Must not be a very common password');
  });
  it('rejects more than 64 characters', () => {
    expect(failedPasswordRules('Aa1!' + 'x'.repeat(70), {})).toContain('8 to 64 characters');
  });
});
