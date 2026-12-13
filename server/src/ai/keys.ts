/** Split a setting that may hold one value or a comma separated list. Trims, drops quotes, removes duplicates. */
export function splitList(...values: Array<string | undefined>): string[] {
  const out: string[] = [];
  for (const value of values) {
    for (const raw of (value ?? '').split(',')) {
      const item = raw.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
      if (item && !out.includes(item)) out.push(item);
    }
  }
  return out;
}
