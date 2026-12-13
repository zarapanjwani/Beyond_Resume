// Marks accounts created by test scripts as test accounts (users.is_test), right after they sign up,
// so they never count as real users in the admin panel.
//
// There is no API for this on purpose: only scripts with direct database access can mark an account.
// Two extra guards: it refuses to run when NODE_ENV=production, and it only accepts @example.com
// addresses (a domain reserved for examples), so a real person's account can never be hidden.
//
// From a script:   import { markTestAccount } from './testAccounts.mts'; await markTestAccount(email);
// From a shell:    npm run mark-test -- ui1765432100@example.com   (for browser / Playwright test runs)
// Checked before the database code even loads, so production can never reach the UPDATE below.
if (process.env.NODE_ENV === 'production') { console.error('Refusing to mark test accounts when NODE_ENV=production.'); process.exit(1); }
const { pool } = await import('../src/db/pool.js');

const TEST_DOMAIN_RE = /@example\.com$/i;

export async function markTestAccount(email: string): Promise<string> {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to mark test accounts when NODE_ENV=production.');
  const e = email.trim().toLowerCase();
  if (!TEST_DOMAIN_RE.test(e)) throw new Error(`Test accounts must use an @example.com address (got "${email}").`);
  const r = await pool.query<{ id: string }>('UPDATE users SET is_test = true WHERE email = $1 RETURNING id', [e]);
  if (!r.rows[0]) throw new Error(`No account with email ${e}.`);
  return r.rows[0].id;
}

// CLI: npm run mark-test -- <email> [<email> ...]
const isMain = process.argv[1] && /testAccounts\.mts$/.test(process.argv[1]);
if (isMain) {
  const emails = process.argv.slice(2);
  if (!emails.length) { console.error('Usage: npm run mark-test -- <email@example.com> [...]'); process.exit(2); }
  let failed = 0;
  for (const e of emails) {
    try { await markTestAccount(e); console.log(`marked as test: ${e}`); } catch (err) { failed++; console.error((err as Error).message); }
  }
  await pool.end();
  process.exit(failed ? 1 : 0);
}
