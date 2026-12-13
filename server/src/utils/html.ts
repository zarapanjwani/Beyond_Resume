/** Escape text for safe insertion into HTML. Every user value in a template goes through this. */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only http(s) and mailto links are allowed in generated documents. */
export function safeUrl(url: unknown): string {
  const u = String(url ?? '').trim();
  if (/^(https?:\/\/|mailto:)/i.test(u)) return esc(u);
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return esc(`https://${u}`);
  return '';
}
