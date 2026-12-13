/** Small, dependency-free text helpers shared by several modules. */

export const normalizeForMatch = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}\s+#.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were', 'be', 'by', 'as', 'at', 'it', 'this', 'that', 'what', 'how', 'why', 'do', 'does', 'you', 'your', 'can', 'would', 'about']);

export const tokens = (s: string): string[] => normalizeForMatch(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w));

/** Jaccard similarity of word sets (0..1). Used to catch repeated questions and project titles. */
export function similarity(a: string, b: string): number {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Very small stemmer so "caching", "cached" and "caches" compare equal. */
export function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`; // queries -> query
  for (const suf of ['ings', 'ing', 'edly', 'ed', 'es', 's', 'ly']) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  return w;
}

export const containsPhrase = (haystack: string, needle: string): boolean => {
  const h = ` ${normalizeForMatch(haystack)} `;
  const n = normalizeForMatch(needle);
  return n.length > 0 && h.includes(` ${n} `);
};

export const URL_PATTERN = /(?:https?:\/\/|www\.)\S+/i;

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
