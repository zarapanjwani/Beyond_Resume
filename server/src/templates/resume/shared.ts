import { esc, safeUrl } from '../../utils/html.js';
import type { BuilderData } from '../../schemas/builder.js';
import { compactBuilderData } from '../../schemas/builder.js';

export type ResumeView = ReturnType<typeof prepare>;

/** Clean, display-ready values. Every string is still escaped at output time. */
export function prepare(raw: BuilderData) {
  const d = compactBuilderData(raw);
  const p = d.personal;
  const links = p.links.filter((l) => safeUrl(l.url));
  return {
    d,
    name: p.fullName || 'Your Name',
    contacts: {
      email: p.email,
      phone: p.phone,
      location: p.location,
      links: links.map((l) => ({ label: l.label || l.url.replace(/^https?:\/\//, ''), url: safeUrl(l.url) })),
    },
    summary: d.summary,
  };
}

export const dateRange = (e: { startDate: string; endDate: string; current: boolean }) =>
  [e.startDate, e.current ? 'Present' : e.endDate].filter(Boolean).join(' – ');

export const eduYears = (e: { startYear: string; endYear: string }) => [e.startYear, e.endYear].filter(Boolean).join(' – ');

export const eduTitle = (e: { degree: string; field: string }) => [e.degree, e.field].filter(Boolean).join(', ');

export const li = (items: string[]) => (items.length ? `<ul>${items.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '');

export const linkHtml = (l: { label: string; url: string }) => `<a href="${l.url}">${esc(l.label)}</a>`;

/** Document shell. @page margins apply to the PDF, body padding to the on-screen preview. */
export function shell(opts: { title: string; css: string; body: string; pageMargin?: string }): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(opts.title)}</title>
<style>
@page{size:A4;margin:${opts.pageMargin ?? '14mm'}}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0}
a{color:inherit;text-decoration:none}
ul{margin:3px 0 0 16px;padding:0}li{margin:1.5px 0}
.avoid{break-inside:avoid}
@media screen{html{background:#e5e7eb}body{width:210mm;min-height:297mm;margin:12px auto;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.15);padding:${opts.pageMargin ?? '14mm'}}}
${opts.css}
</style></head><body>${opts.body}</body></html>`;
}
