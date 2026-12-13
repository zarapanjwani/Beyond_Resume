/**
 * Redaction (PRD 6.2). Runs on every piece of text before it reaches an AI provider.
 * It is best-effort pattern matching: it reliably catches emails, phones, links and
 * the account holder's own name/email, and makes a reasonable attempt at addresses.
 * It cannot recognise arbitrary third-party names or company names in free text.
 */

export type RedactionContext = {
  /** The account holder's name. Each part (3+ letters) is replaced wherever it appears. */
  name?: string | null;
  email?: string | null;
  /** Extra exact strings to remove (for example the institution name). */
  extraTerms?: string[];
};

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

const TLDS = 'com|org|net|io|in|co|dev|app|me|ai|edu|gov|info|biz|xyz|tech|online|site|page|us|uk|ly|gg|tv|so';
// Full URLs, www. links, and bare domains such as github.com/user or linkedin.com/in/user.
const URL_FULL = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const URL_BARE = new RegExp(`\\b(?:[A-Za-z0-9-]+\\.)+(?:${TLDS})\\b(?:\\/[^\\s<>"')\\]]*)?`, 'g');
// Technology names that look like domains but are not links.
const DOMAIN_LOOKALIKES = new Set(['socket.io', 'asp.net', 'vb.net']);

// "@handle" is only treated as a social handle when a platform word comes first (avoids @Override, @Component...).
const HANDLE_AFTER_PLATFORM = /\b(twitter|instagram|insta|telegram|github|linkedin|x|snapchat|facebook|fb)\b(\s*[:\-–]?\s*)@[A-Za-z0-9_.]{2,30}/gi;

// Phones. Order matters: international first, then Indian, then generic grouped numbers.
const PHONE_INTL = /(?<![\w])\+\d{1,3}[\s-]?\(?\d{1,5}\)?(?:[\s-]?\d{2,5}){2,4}(?![\w])/g;
const PHONE_IN = /(?<![\w])(?:\(?\+?91\)?[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![\w])/g;
const PHONE_US = /(?<![\w])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\w])/g;

// Addresses and postal codes (best effort).
const POSTAL_LABELLED = /\b(?:pin\s?code|pincode|pin|postal\s?code|zip\s?code|zip)\b\s*[:\-–]?\s*\d{5,6}\b/gi;
const POSTAL_AFTER_PLACE = /([A-Za-z]{3,})\s*[,\-–]\s*[1-9]\d{2}\s?\d{3}\b/g;
const ADDRESS_HINT =
  /\b(?:flat|house|plot|door|h\.?\s?no|house\s?no|building|bldg)\b\.?\s*(?:no\.?)?\s*[\w\-/]+[^\n]*|\b\d{1,5}[A-Za-z]?[\s,/-]+[A-Za-z0-9 .'-]{2,40}\b(?:street|st\.|road|rd\.|lane|ln\.|nagar|colony|sector|avenue|ave\.|marg|apartments?|apt\.|society|layout|cross|main road)\b[^\n]*/gi;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export type RedactionReport = { text: string; counts: Record<string, number> };

/** Redact one string and report what was replaced. */
export function redactWithReport(input: string, ctx: RedactionContext = {}): RedactionReport {
  const counts: Record<string, number> = {};
  let text = input;
  const swap = (re: RegExp, token: string, key: string, replacer?: (...args: string[]) => string) => {
    text = text.replace(re, (...args: unknown[]) => {
      counts[key] = (counts[key] ?? 0) + 1;
      return replacer ? replacer(...(args as string[])) : token;
    });
  };

  // 1. Exact known values first, so partial pattern matches cannot leave pieces behind.
  if (ctx.email) swap(new RegExp(escapeRegExp(ctx.email), 'gi'), '[EMAIL]', 'email');
  for (const term of ctx.extraTerms ?? []) {
    if (term && term.trim().length >= 3) swap(new RegExp(escapeRegExp(term.trim()), 'gi'), '[ORG]', 'extra');
  }

  // 2. Pattern based. Links go before names so a name inside a URL is removed with the whole URL.
  swap(EMAIL, '[EMAIL]', 'email');
  swap(URL_FULL, '[LINK]', 'link');
  swap(URL_BARE, '[LINK]', 'link', (m = '') => (DOMAIN_LOOKALIKES.has(m.toLowerCase()) ? m : '[LINK]'));
  swap(HANDLE_AFTER_PLATFORM, '', 'handle', (_m, platform = '', sep = '') => `${platform}${sep}[LINK]`);
  swap(PHONE_INTL, '[PHONE]', 'phone');
  swap(PHONE_IN, '[PHONE]', 'phone');
  swap(PHONE_US, '[PHONE]', 'phone');
  swap(POSTAL_LABELLED, '[ADDRESS]', 'address');
  swap(ADDRESS_HINT, '[ADDRESS]', 'address');
  swap(POSTAL_AFTER_PLACE, '', 'address', (_m, place = '') => `${place}, [ADDRESS]`);

  // 3. The account holder's own name (full name, then each part of 3+ letters).
  if (ctx.name) {
    const full = ctx.name.trim().replace(/\s+/g, '\\s+');
    if (full) swap(new RegExp(`\\b${full}\\b`, 'gi'), '[NAME]', 'name');
    const parts = ctx.name.split(/[\s.'-]+/).filter((p) => p.length >= 3);
    for (const p of parts) swap(new RegExp(`\\b${escapeRegExp(p)}\\b`, 'gi'), '[NAME]', 'name');
  }

  return { text, counts };
}

export function redactText(input: string, ctx: RedactionContext = {}): string {
  return redactWithReport(input, ctx).text;
}

/** Redact every string inside any JSON-like value (objects, arrays, nested). */
export function redactDeep<T>(value: T, ctx: RedactionContext = {}): T {
  if (typeof value === 'string') return redactText(value, ctx) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, ctx)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redactDeep(v, ctx);
    return out as T;
  }
  return value;
}
