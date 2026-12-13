import { esc } from '../../utils/html.js';
import { interCss } from '../fonts.js';
import type { BuilderData } from '../../schemas/builder.js';
import { dateRange, eduTitle, eduYears, li, linkHtml, prepare, shell } from './shared.js';

const ICON = {
  mail: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  link: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};

/** Creative: bold header block, coloured section markers, icons and skill pills. */
export function creativeTemplate(data: BuilderData): string {
  const v = prepare(data);
  const { d, contacts } = v;
  const sec = (icon: string, title: string, inner: string) => (inner ? `<section><h2><i>${icon}</i>${title}</h2>${inner}</section>` : '');
  const items = [
    contacts.email && `<span>${ICON.mail}${esc(contacts.email)}</span>`,
    contacts.phone && `<span>${ICON.phone}${esc(contacts.phone)}</span>`,
    contacts.location && `<span>${ICON.pin}${esc(contacts.location)}</span>`,
    ...contacts.links.map((l) => `<span>${ICON.link}${linkHtml(l)}</span>`),
  ].filter(Boolean);

  const body = `<header><h1>${esc(v.name)}</h1><div class="meta">${items.join('')}</div></header>
<div class="content">
${sec('✦', 'About me', v.summary ? `<p>${esc(v.summary)}</p>` : '')}
${sec('◆', 'Skills', d.skills.map((s) => `${s.category ? `<div class="cat">${esc(s.category)}</div>` : ''}<div>${s.items.map((i) => `<span class="pill">${esc(i)}</span>`).join('')}</div>`).join(''))}
${sec('▲', 'Experience', d.experience.map((e) => `<div class="entry avoid"><div class="row"><strong>${esc(e.role)} <em>@ ${esc(e.company)}</em></strong><span class="date">${esc(dateRange(e))}</span></div>${li(e.bullets)}</div>`).join(''))}
${sec('●', 'Projects', d.projects.map((p) => `<div class="entry avoid"><strong>${esc(p.title)}</strong>${p.techStack.length ? `<div>${p.techStack.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>`).join(''))}
<div class="two">
${sec('■', 'Education', d.education.map((e) => `<div class="entry avoid"><strong>${esc(eduTitle(e))}</strong><div>${esc(e.institution)}</div><div class="date">${esc([eduYears(e), e.score].filter(Boolean).join(' · '))}</div></div>`).join(''))}
${sec('★', 'Achievements', li(d.achievements))}
</div>
${sec('✔', 'Certifications', d.certifications.map((c) => `<div class="entry avoid"><strong>${esc(c.name)}</strong> <span class="date">${esc([c.issuer, c.year].filter(Boolean).join(' · '))}</span></div>`).join(''))}
</div>`;

  const css = `${interCss()}
:root{--a:#7c3aed;--b:#ec4899}
body{font-family:'Inter',Arial,sans-serif;color:#1f2937;font-size:9.8pt;line-height:1.45}
header{background:linear-gradient(120deg,var(--a),var(--b));color:#fff;padding:12mm 14mm 9mm}
@media screen{header{margin:-14mm -14mm 0}}
h1{margin:0;font-size:28pt;line-height:1.05;font-weight:700;letter-spacing:-.5px}
.meta{margin-top:8px;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:9pt}.meta span{display:inline-flex;align-items:center;gap:5px}
.content{padding:6mm 14mm 6mm}
@media screen{.content{margin:0 -14mm}}
h2{display:flex;align-items:center;gap:8px;font-size:11pt;color:var(--a);margin:14px 0 6px;text-transform:uppercase;letter-spacing:1.2px;border-left:4px solid var(--b);padding-left:8px}
h2 i{font-style:normal;color:var(--b);font-size:9pt}
.pill{display:inline-block;background:#f3e8ff;color:#6b21a8;border-radius:999px;padding:2px 10px;margin:0 4px 4px 0;font-size:8.8pt;font-weight:500}
.tag{display:inline-block;border:1px solid #f9a8d4;color:#be185d;border-radius:4px;padding:0 6px;margin:3px 4px 0 0;font-size:8.4pt}
.cat{font-size:8.5pt;color:#6b7280;margin:4px 0 2px;font-weight:600}
.row{display:flex;justify-content:space-between;gap:10px}.date{color:#6b7280;font-size:8.8pt}em{font-style:normal;color:var(--a)}
.entry{margin-bottom:8px}p{margin:3px 0}.two{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}`;
  return shell({ title: `${v.name} - Resume`, css, body, pageMargin: '0' });
}
