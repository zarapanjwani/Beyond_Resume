/**
 * Who the admin numbers are about. Real users are people who signed up on the website;
 * test users are accounts our own test scripts created and marked (users.is_test).
 * Every report counts real users only unless the admin asks to include test users.
 */

/** The email shapes migration 016 backfilled as test accounts. Kept here so a unit test pins them. */
export const BACKFILL_TEST_EMAIL_RE = /^(e2e[0-9]*_[0-9]+|smoke(_[a-z]+)?_[0-9]+|(ui|tour|walk|dup)[0-9]+)@example\.com$/;

/** SQL condition on a users row: real users only, or everyone. `col` is the is_test column, e.g. "u.is_test". */
export function userScope(includeTest: boolean, col = 'u.is_test'): string {
  if (!/^[a-z_]+(\.[a-z_]+)?$/.test(col)) throw new Error('Bad column name');
  return includeTest ? 'TRUE' : `NOT ${col}`;
}

/**
 * SQL condition for a row that belongs to a user (activities, credits, errors). Rows with no user
 * (for example an error before sign-in) are kept; rows of a test user are left out.
 */
export function ownerScope(includeTest: boolean, userIdCol: string): string {
  if (!/^[a-z_]+(\.[a-z_]+)?$/.test(userIdCol)) throw new Error('Bad column name');
  return includeTest ? 'TRUE' : `(${userIdCol} IS NULL OR NOT EXISTS (SELECT 1 FROM users tu WHERE tu.id = ${userIdCol} AND tu.is_test))`;
}

export type AccountCounts = { real: number; test: number; all: number };

/** The three headline numbers from the per-flag counts. */
export function accountCounts(rows: Array<{ is_test: boolean; n: number }>): AccountCounts {
  const real = rows.filter((r) => !r.is_test).reduce((s, r) => s + r.n, 0);
  const test = rows.filter((r) => r.is_test).reduce((s, r) => s + r.n, 0);
  return { real, test, all: real + test };
}
