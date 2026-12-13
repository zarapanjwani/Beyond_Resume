// Live smoke test of account flows against a running server (default http://localhost:4000).
// Every account it creates is marked as a test account in the database right after sign-up,
// so it never counts as a real user in the admin panel (see scripts/testAccounts.mts).
import { markTestAccount } from './testAccounts.mts';
import { pool } from '../src/db/pool.js';
const base = process.env.BASE ?? 'http://localhost:4000/api/v1';
class Client {
  jar: Record<string, string> = {};
  async call(method: string, path: string, body?: unknown) {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', Cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
    for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const [k, ...v] = kv!.split('='); if (v.join('=') === '' || /Max-Age=0|Expires=Thu, 01 Jan 1970/.test(c)) delete this.jar[k!]; else this.jar[k!] = v.join('='); }
    const j: any = await r.json().catch(() => null);
    return { status: r.status, ...(j ?? {}) } as any;
  }
}
let pass = 0, fail = 0;
const check = (n: string, ok: boolean, x?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + JSON.stringify(x)}`); };
const email = `smoke_${Date.now()}@example.com`, pw = 'Str0ng!Passw0rd#1', pw2 = 'An0ther!Passw0rd#2', pw3 = 'Third!Passw0rd#3x';
const PHASE = process.env.PHASE ?? '1';
if (PHASE === '1') {
const a = new Client();
const reg = await a.call('POST', '/auth/register', { name: 'Smoke Test', email, password: pw, confirmPassword: pw, acceptTerms: true });
check('register', reg.status === 201, reg);
await markTestAccount(email);
const codes: string[] = reg.data.recoveryCodes; check('2 recovery codes of 20 chars', codes.length === 2 && codes.every((x) => x.replace(/-/g, '').length === 20) && codes[0] !== codes[1], codes);
check('wrong email says so', (await new Client().call('POST', '/auth/login', { email: 'nobody_' + email, password: pw })).error?.fields?.email?.startsWith('No account'));
check('wrong password says so', (await new Client().call('POST', '/auth/login', { email, password: 'Wrong!Passw0rd#9' })).error?.fields?.password?.startsWith('Incorrect password'));
check('register without terms rejected', (await new Client().call('POST', '/auth/register', { name: 'X Y', email: 'n' + email, password: pw, confirmPassword: pw, acceptTerms: false })).status === 400);
check('me works', (await a.call('GET', '/me')).status === 200);
check('refresh rotates', (await a.call('POST', '/auth/refresh')).status === 200 && (await a.call('GET', '/me')).status === 200);
// forgot-reset
const b = new Client();
check('verify wrong code says so', (await b.call('POST', '/auth/forgot-verify', { email, code: 'AAAAA-BBBBB-CCCCC-DDDDD' })).error?.fields?.code !== undefined);
check('verify right code ok', (await b.call('POST', '/auth/forgot-verify', { email, code: codes[0] })).status === 200);
const reset = await b.call('POST', '/auth/forgot-reset', { email, code: codes[0], newPassword: pw2, confirmPassword: pw2 });
check('forgot-reset with valid code signs in', reset.status === 200 && reset.data?.user && (await b.call('GET', '/me')).status === 200, reset);
check('same code cannot be reused', (await new Client().call('POST', '/auth/forgot-reset', { email, code: codes[0], newPassword: pw3, confirmPassword: pw3 })).status >= 400);
check('wrong code rejected generically', (await new Client().call('POST', '/auth/forgot-reset', { email, code: 'AAAAA-BBBBB-CCCCC-DDDDD', newPassword: pw3, confirmPassword: pw3 })).status >= 400);
check('old password no longer works', (await new Client().call('POST', '/auth/login', { email, password: pw })).status === 401);
check('old session invalidated after reset', (await a.call('GET', '/me')).status === 401);
const c = new Client();
check('login with new password', (await c.call('POST', '/auth/login', { email, password: pw2 })).status === 200);
// change password
const wrong = await c.call('POST', '/me/change-password', { currentPassword: 'Wrong!Passw0rd#9', newPassword: pw3, confirmPassword: pw3 });
check('change-password wrong current rejected', wrong.status >= 400, wrong);
const ch = await c.call('POST', '/me/change-password', { currentPassword: pw2, newPassword: pw3, confirmPassword: pw3 });
check('change-password ok', ch.status === 200, ch);
check('login with changed password', (await new Client().call('POST', '/auth/login', { email, password: pw3 })).status === 200);

} else {
const reg2 = await new Client().call('POST', '/auth/register', { name: 'Smoke Two', email, password: pw3, confirmPassword: pw3, acceptTerms: true });
check('phase 2 register', reg2.status === 201, reg2);
await markTestAccount(email);
// logout all
const d1 = new Client(), d2 = new Client();
await d1.call('POST', '/auth/login', { email, password: pw3 }); await d2.call('POST', '/auth/login', { email, password: pw3 });
check('two devices logged in', (await d1.call('GET', '/me')).status === 200 && (await d2.call('GET', '/me')).status === 200);
check('logout-all ok', (await d1.call('POST', '/auth/logout-all')).status === 200);
check('other device is out', (await d2.call('GET', '/me')).status === 401);
check('refresh also dead', (await d2.call('POST', '/auth/refresh')).status === 401);
// regenerate codes + delete account
const e = new Client(); await e.call('POST', '/auth/login', { email, password: pw3 });
const regen = await e.call('POST', '/me/recovery-codes/regenerate', { password: pw3 });
check('regenerate codes', regen.status === 200 && regen.data.recoveryCodes?.length === 2, regen);
check('delete needs DELETE text', (await e.call('DELETE', '/me', { confirm: 'delete', password: pw3 })).status === 400);
check('delete wrong password rejected', (await e.call('DELETE', '/me', { confirm: 'DELETE', password: pw })).status >= 400);
check('delete account', (await e.call('DELETE', '/me', { confirm: 'DELETE', password: pw3 })).status === 200);
check('deleted account cannot log in', (await new Client().call('POST', '/auth/login', { email, password: pw3 })).status === 401);
check('session gone after delete', (await e.call('GET', '/me')).status === 401);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
