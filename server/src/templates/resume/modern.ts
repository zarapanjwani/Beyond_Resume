import { esc } from '../../utils/html.js';
import { interCss } from '../fonts.js';
import type { BuilderData } from '../../schemas/builder.js';
import { dateRange, eduTitle, eduYears, li, linkHtml, prepare, shell } from './shared.js';

/** Modern: two columns with a coloured sidebar, clean sans-serif, accent colour. */
export function modernTemplate(data: BuilderData): string {
  const v = prepare(data);
  const { d, contacts } = v;
  const side = (title: string, inner: string) => (inner ? `<div class="s"><h3>${title}</h3>${inner}</div>` : '');
  const main = (title: string, inner: string) => (inner ? `<section><h2>${title}</h2>${inner}</section>` : '');

  const contactHtml = [contacts.email, contacts.phone, contacts.location].filter(Boolean).map((c) => `<div class="c">${esc(c)}</div>`).join('') + contacts.links.map((l) => `<div class="c">${linkHtml(l)}</div>`).join('');

  const body = `<div class="wrap">
<aside>
${side('Contact', contactHtml)}
${side('Skills', d.skills.map((s) => `${s.category ? `<div class="cat">${esc(s.category)}</div>` : ''}<div class="chips">${s.items.map((i) => `<span>${esc(i)}</span>`).join('')}</div>`).join(''))}
${side('Education', d.education.map((e) => `<div class="edu avoid"><strong>${esc(eduTitle(e))}</strong><div>${esc(e.institution)}</div><div class="dim">${esc([eduYears(e), e.score].filter(Boolean).join(' · '))}</div></div>`).join(''))}
${side('Certifications', d.certifications.map((c) => `<div class="edu avoid"><strong>${esc(c.name)}</strong><div class="dim">${esc([c.issuer, c.year].filter(Boolean).join(' · '))}</div></div>`).join(''))}
</aside>
<main>
<h1>${esc(v.name)}</h1>
${main('Profile', v.summary ? `<p>${esc(v.summary)}</p>` : '')}
${main('Experience', d.experience.map((e) => `<div class="entry avoid"><div class="row"><strong>${esc(e.role)}</strong><span class="dim">${esc(dateRange(e))}</span></div><div class="accent">${esc(e.company)}</div>${li(e.bullets)}</div>`).join(''))}
${main('Projects', d.projects.map((p) => `<div class="entry avoid"><strong>${esc(p.title)}</strong>${p.techStack.length ? `<div class="accent">${esc(p.techStack.join(' · '))}</div>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>`).join(''))}
${main('Achievements', li(d.achievements))}
</main></div>`;

  const css = `${interCss()}
:root{--accent:#2563eb;--side:#0f172a}
body{font-family:'Inter',Arial,sans-serif;color:#1f2937;font-size:9.8pt;line-height:1.45}
.wrap{display:grid;grid-template-columns:62mm 1fr}
/* The sidebar colour is a background stripe on the page itself, so it fills every page top to bottom. */
@media print{html{background:linear-gradient(to right,var(--side) 62mm,#fff 62mm)}}
@media screen{body{background:linear-gradient(to right,var(--side) 62mm,#fff 62mm)!important;min-height:297mm}}
aside{color:#e2e8f0;padding:2mm 7mm 4mm}
main{padding:2mm 10mm 4mm 10mm}
h1{font-size:25pt;line-height:1.1;margin:0 0 8px;color:#0f172a;font-weight:700}
h2{font-size:10.5pt;text-transform:uppercase;letter-spacing:1.6px;color:var(--accent);margin:14px 0 6px;font-weight:700}
h3{font-size:9pt;text-transform:uppercase;letter-spacing:1.5px;color:#93c5fd;margin:0 0 6px;font-weight:600}
.s{margin-bottom:16px}.c{margin:3px 0;word-break:break-word;font-size:9pt}
.cat{font-size:8.5pt;color:#94a3b8;margin:6px 0 3px}.chips span{display:inline-block;background:#1e293b;border-radius:4px;padding:2px 7px;margin:0 4px 4px 0;font-size:8.6pt}
.edu{margin-bottom:8px;font-size:9pt}.dim{color:#94a3b8;font-size:8.6pt}
main .dim{color:#6b7280}.row{display:flex;justify-content:space-between;gap:10px}
.accent{color:var(--accent);font-weight:500;font-size:9.3pt}.entry{margin-bottom:9px}p{margin:3px 0}`;
  return shell({ title: `${v.name} - Resume`, css, body, pageMargin: '10mm 0' });
}
