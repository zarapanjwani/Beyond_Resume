import { S } from '@/content/strings';

/** Same rules as the server (PRD 7.1). The server is authoritative. */
const COMMON = new Set(['password', 'password1', 'password123', 'qwerty123', '12345678', '123456789', 'iloveyou', 'admin123', 'welcome1', 'letmein1', 'abc12345', 'passw0rd', 'qwertyui', 'asdfghjk', 'p@ssw0rd', 'p@ssword1', 'welcome123', 'india123', 'monkey123', 'dragon123']);
export type RuleResult = { key: keyof typeof S.auth.passwordRules; ok: boolean };

export function checkPassword(pw: string, name: string, email: string): RuleResult[] {
  const lower = pw.toLowerCase();
  const emailPart = email.split('@')[0]?.toLowerCase() ?? '';
  const nameParts = name.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
  const personal = (emailPart.length >= 3 && lower.includes(emailPart)) || nameParts.some((p) => lower.includes(p));
  return [
    { key: 'length', ok: pw.length >= 8 && pw.length <= 64 },
    { key: 'upper', ok: /[A-Z]/.test(pw) },
    { key: 'lower', ok: /[a-z]/.test(pw) },
    { key: 'number', ok: /\d/.test(pw) },
    { key: 'special', ok: /[^A-Za-z0-9\s]/.test(pw) },
    { key: 'spaces', ok: pw.length > 0 && !/\s/.test(pw) },
    { key: 'personal', ok: pw.length > 0 && !personal },
    { key: 'common', ok: pw.length > 0 && !COMMON.has(lower) },
  ];
}

export function strength(pw: string, rules: RuleResult[]): 0 | 1 | 2 | 3 {
  if (!pw) return 0;
  const passed = rules.filter((r) => r.ok).length;
  const bonus = (pw.length >= 12 ? 1 : 0) + (new Set(pw).size >= 8 ? 1 : 0);
  const score = passed + bonus;
  return score >= 9 ? 3 : score >= 7 ? 2 : 1;
}
