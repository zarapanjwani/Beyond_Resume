import { esc } from '../../utils/html.js';
import { interCss } from '../fonts.js';
import type { BuilderData } from '../../schemas/builder.js';
import { dateRange, eduTitle, eduYears, li, linkHtml, prepare, shell } from './shared.js';

/** Professional: compact, ATS friendly, single column, plain text structure, minimal colour. */
export function professionalTemplate(data: BuilderData): string {
  const v = prepare(data);
  const { d, contacts } = v;
  const section = (title: string, inner: string) => (inner ? `<section><h2>${title}</h2>${inner}</section>` : '');
  const contactLine = [contacts.email, contacts.phone, contacts.location].filter(Boolean).map(esc).concat(contacts.links.map(linkHtml)).join(' | ');

  const body = `<header><h1>${esc(v.name)}</h1><p class="contact">${contactLine}</p></header>
${section('Summary', v.summary ? `<p>${esc(v.summary)}</p>` : '')}
${section('Skills', d.skills.map((s) => `<p>${s.category ? `<strong>${esc(s.category)}:</strong> ` : ''}${esc(s.items.join(', '))}</p>`).join(''))}
${section('Experience', d.experience.map((e) => `<div class="entry avoid"><div class="row"><span><strong>${esc(e.role)}</strong>, ${esc(e.company)}</span><span>${esc(dateRange(e))}</span></div>${li(e.bullets)}</div>`).join(''))}
${section('Projects', d.projects.map((p) => `<div class="entry avoid"><div class="row"><span><strong>${esc(p.title)}</strong>${p.techStack.length ? ` | ${esc(p.techStack.join(', '))}` : ''}</span></div>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>`).join(''))}
${section('Education', d.education.map((e) => `<div class="entry avoid"><div class="row"><span><strong>${esc(eduTitle(e))}</strong>, ${esc(e.institution)}</span><span>${esc(eduYears(e))}</span></div>${e.score ? `<div>${esc(e.score)}</div>` : ''}</div>`).join(''))}
${section('Achievements', li(d.achievements))}
${section('Certifications', li(d.certifications.map((c) => [c.name, c.issuer, c.year].filter(Boolean).join(', '))))}`;

  const css = `${interCss()}
body{font-family:'Inter',Arial,sans-serif;color:#111;font-size:9.5pt;line-height:1.4}
h1{font-size:19pt;margin:0;font-weight:700}
.contact{margin:3px 0 0;font-size:9pt;color:#333}
header{margin-bottom:4px}
h2{font-size:9.8pt;text-transform:uppercase;letter-spacing:1px;font-weight:700;border-bottom:1px solid #111;margin:11px 0 5px;padding-bottom:1px}
.row{display:flex;justify-content:space-between;gap:10px}.entry{margin-bottom:5px}p{margin:2px 0}`;
  return shell({ title: `${v.name} - Resume`, css, body, pageMargin: '12mm 13mm' });
}
