import { esc } from '../../utils/html.js';
import { loraCss } from '../fonts.js';
import type { BuilderData } from '../../schemas/builder.js';
import { dateRange, eduTitle, eduYears, li, linkHtml, prepare, shell } from './shared.js';

/** Classic: single column, serif, traditional. */
export function classicTemplate(data: BuilderData): string {
  const v = prepare(data);
  const { d, contacts } = v;
  const contactLine = [contacts.email, contacts.phone, contacts.location].filter(Boolean).map(esc).concat(contacts.links.map(linkHtml)).join(' &nbsp;•&nbsp; ');
  const section = (title: string, inner: string) => (inner ? `<section><h2>${title}</h2>${inner}</section>` : '');

  const body = `
<header><h1>${esc(v.name)}</h1><p class="contact">${contactLine}</p></header>
${section('Summary', v.summary ? `<p>${esc(v.summary)}</p>` : '')}
${section('Education', d.education.map((e) => `<div class="entry avoid"><div class="row"><strong>${esc(eduTitle(e))}</strong><span>${esc(eduYears(e))}</span></div><div class="sub">${esc(e.institution)}${e.score ? ` — ${esc(e.score)}` : ''}</div></div>`).join(''))}
${section('Experience', d.experience.map((e) => `<div class="entry avoid"><div class="row"><strong>${esc(e.role)}</strong><span>${esc(dateRange(e))}</span></div><div class="sub">${esc(e.company)}</div>${li(e.bullets)}</div>`).join(''))}
${section('Projects', d.projects.map((p) => `<div class="entry avoid"><div class="row"><strong>${esc(p.title)}</strong>${p.techStack.length ? `<span class="tech">${esc(p.techStack.join(', '))}</span>` : ''}</div>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>`).join(''))}
${section('Skills', d.skills.map((s) => `<p class="skills">${s.category ? `<strong>${esc(s.category)}:</strong> ` : ''}${esc(s.items.join(', '))}</p>`).join(''))}
${section('Achievements', li(d.achievements))}
${section('Certifications', li(d.certifications.map((c) => [c.name, c.issuer, c.year].filter(Boolean).join(' — '))))}`;

  const css = `${loraCss()}
body{font-family:'Lora',Georgia,'Times New Roman',serif;color:#1a1a1a;font-size:10.5pt;line-height:1.45}
header{text-align:center;border-bottom:2px solid #1a1a1a;padding-bottom:8px;margin-bottom:6px}
h1{font-size:24pt;font-weight:700;margin:0;letter-spacing:.5px}
.contact{margin:4px 0 0;font-size:9.5pt;color:#333}
h2{font-size:11pt;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;border-bottom:1px solid #999;margin:14px 0 6px;padding-bottom:2px}
.row{display:flex;justify-content:space-between;gap:12px}
.sub{font-style:italic;color:#444}
.tech{font-style:italic;color:#555;font-size:9.5pt;text-align:right}
.entry{margin-bottom:7px}p{margin:2px 0}.skills{margin:2px 0}`;
  return shell({ title: `${v.name} - Resume`, css, body });
}
