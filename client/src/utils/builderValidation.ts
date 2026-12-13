import type { BuilderData } from '@/services/types';

const NAME_RE = /^\p{L}[\p{L} .'-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emptyBuilderData = (): BuilderData => ({
  personal: { fullName: '', email: '', phone: '', location: '', links: [] },
  summary: '', education: [], skills: [], projects: [], noExperience: false, experience: [], achievements: [], certifications: [],
});

/** Same completeness rules as the server (PRD 12.2). Keys look like "personal.fullName" or "education.0.endYear". */
export function validateBuilder(d: BuilderData): Record<string, string> {
  const f: Record<string, string> = {};
  const p = d.personal;
  if (p.fullName.trim().length < 2 || !NAME_RE.test(p.fullName.trim())) f['personal.fullName'] = 'Enter your full name (letters only).';
  if (!EMAIL_RE.test(p.email.trim())) f['personal.email'] = 'Enter a valid email address.';
  const digits = p.phone.replace(/\D/g, '');
  if (!/^[+()\-\s\d]{7,20}$/.test(p.phone) || digits.length < 10 || digits.length > 13) f['personal.phone'] = 'Enter a valid phone number.';
  const cy = new Date().getFullYear();
  if (d.education.length === 0) f.education = 'Add at least one education entry.';
  d.education.forEach((e, i) => {
    if (!e.degree.trim()) f[`education.${i}.degree`] = 'Enter the degree.';
    if (!e.field.trim()) f[`education.${i}.field`] = 'Enter the field or branch.';
    if (!e.institution.trim()) f[`education.${i}.institution`] = 'Enter the institution.';
    const y = Number(e.endYear);
    if (!/^\d{4}$/.test(e.endYear) || y < 1980 || y > cy + 10) f[`education.${i}.endYear`] = 'Enter a valid year.';
  });
  if (d.skills.reduce((n, s) => n + s.items.filter(Boolean).length, 0) < 3) f.skills = 'Add at least 3 skills.';
  const projects = d.projects.filter((x) => x.title || x.description);
  projects.forEach((x, i) => {
    if (!x.title.trim()) f[`projects.${i}.title`] = 'Enter the project title.';
    if (!x.description.trim()) f[`projects.${i}.description`] = 'Describe the project.';
  });
  const exp = d.noExperience ? [] : d.experience.filter((x) => x.role || x.company);
  exp.forEach((x, i) => {
    if (!x.role.trim()) f[`experience.${i}.role`] = 'Enter the role.';
    if (!x.company.trim()) f[`experience.${i}.company`] = 'Enter the company.';
    if (!x.startDate.trim()) f[`experience.${i}.startDate`] = 'Enter the start date.';
    if (!x.current && !x.endDate.trim()) f[`experience.${i}.endDate`] = 'Enter the end date or tick "Current".';
  });
  if (projects.length === 0 && exp.length === 0) f.projects = 'Add at least one project or one work experience.';
  return f;
}

/** Which wizard step owns an error key. */
export const stepOfKey = (k: string): number => (k.startsWith('personal') ? 0 : k.startsWith('education') ? 1 : k.startsWith('skills') ? 2 : k.startsWith('projects') ? 3 : k.startsWith('experience') ? 4 : 5);

export function compact(d: BuilderData): BuilderData {
  return {
    ...d,
    skills: d.skills.map((s) => ({ ...s, items: s.items.filter(Boolean) })).filter((s) => s.items.length),
    education: d.education.filter((e) => e.degree || e.field || e.institution),
    projects: d.projects.filter((p) => p.title || p.description).map((p) => ({ ...p, techStack: p.techStack.filter(Boolean) })),
    experience: d.noExperience ? [] : d.experience.filter((e) => e.role || e.company).map((e) => ({ ...e, bullets: e.bullets.filter(Boolean) })),
    achievements: d.achievements.filter(Boolean),
    certifications: d.certifications.filter((c) => c.name),
  };
}
