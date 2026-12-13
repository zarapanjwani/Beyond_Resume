import { z } from 'zod';
import { currentYear } from '../utils/time.js';

export const TEMPLATES = ['classic', 'creative', 'modern', 'professional'] as const;
export type TemplateName = (typeof TEMPLATES)[number];

const t = (max: number) => z.string().trim().max(max, `Too long (max ${max} characters).`).default('');
const list = (max: number, len: number) => z.array(z.string().trim().max(len)).max(max).default([]);

/**
 * Lenient shape for autosave and live preview: anything may still be empty.
 * Strict completeness rules are in validateBuilderComplete().
 */
export const builderDataSchema = z.object({
  personal: z
    .object({
      fullName: t(60),
      email: t(254),
      phone: t(20),
      location: t(80),
      links: z.array(z.object({ label: t(30), url: t(200) })).max(6).default([]),
    })
    .default({ fullName: '', email: '', phone: '', location: '', links: [] }),
  summary: t(800),
  education: z
    .array(z.object({ degree: t(80), field: t(80), institution: t(120), startYear: t(4), endYear: t(4), score: t(30) }))
    .max(6)
    .default([]),
  skills: z.array(z.object({ category: t(40), items: list(40, 40) })).max(10).default([]),
  projects: z
    .array(z.object({ title: t(120), techStack: list(20, 40), description: t(1200), link: t(200) }))
    .max(8)
    .default([]),
  noExperience: z.boolean().default(false),
  experience: z
    .array(z.object({ role: t(80), company: t(100), startDate: t(20), endDate: t(20), current: z.boolean().default(false), bullets: list(8, 300) }))
    .max(8)
    .default([]),
  achievements: list(10, 250),
  certifications: z.array(z.object({ name: t(120), issuer: t(100), year: t(4) })).max(10).default([]),
});
export type BuilderData = z.infer<typeof builderDataSchema>;

export const emptyBuilderData = (): BuilderData => builderDataSchema.parse({});

export const draftUpdateSchema = z.object({
  data: builderDataSchema.optional(),
  step: z.number().int().min(0).max(10).optional(),
  template: z.enum(TEMPLATES).optional(),
});
export const draftCreateSchema = z.object({ mode: z.enum(['ai', 'manual']) });
export const renderSchema = z.object({ data: builderDataSchema, template: z.enum(TEMPLATES) });
export const finalizeSchema = z.object({ template: z.enum(TEMPLATES).optional() });
export const pdfQuery = z.object({ template: z.enum(TEMPLATES).optional() });

const NAME_RE = /^\p{L}[\p{L} .'-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Completeness rules for generating/finalizing (PRD 12.2). Returns { "path": "message" }. */
export function validateBuilderComplete(d: BuilderData, now = new Date()): Record<string, string> {
  const f: Record<string, string> = {};
  const p = d.personal;
  if (p.fullName.length < 2 || !NAME_RE.test(p.fullName)) f['personal.fullName'] = 'Enter your full name (letters only).';
  if (!EMAIL_RE.test(p.email)) f['personal.email'] = 'Enter a valid email address.';
  if (!/^[+()\-\s\d]{7,20}$/.test(p.phone) || p.phone.replace(/\D/g, '').length < 10 || p.phone.replace(/\D/g, '').length > 13) f['personal.phone'] = 'Enter a valid phone number.';

  const cy = currentYear(now);
  if (d.education.length === 0) f['education'] = 'Add at least one education entry.';
  d.education.forEach((e, i) => {
    if (!e.degree) f[`education.${i}.degree`] = 'Enter the degree.';
    if (!e.field) f[`education.${i}.field`] = 'Enter the field or branch.';
    if (!e.institution) f[`education.${i}.institution`] = 'Enter the institution.';
    const y = Number(e.endYear);
    if (!/^\d{4}$/.test(e.endYear) || y < 1980 || y > cy + 10) f[`education.${i}.endYear`] = 'Enter a valid year.';
  });

  const skillCount = d.skills.reduce((n, s) => n + s.items.filter(Boolean).length, 0);
  if (skillCount < 3) f['skills'] = 'Add at least 3 skills.';

  const projects = d.projects.filter((x) => x.title || x.description);
  projects.forEach((x, i) => {
    if (!x.title) f[`projects.${i}.title`] = 'Enter the project title.';
    if (!x.description) f[`projects.${i}.description`] = 'Describe the project.';
  });
  const experience = d.noExperience ? [] : d.experience.filter((x) => x.role || x.company);
  experience.forEach((x, i) => {
    if (!x.role) f[`experience.${i}.role`] = 'Enter the role.';
    if (!x.company) f[`experience.${i}.company`] = 'Enter the company.';
    if (!x.startDate) f[`experience.${i}.startDate`] = 'Enter the start date.';
    if (!x.current && !x.endDate) f[`experience.${i}.endDate`] = 'Enter the end date or tick "Current".';
  });
  if (projects.length === 0 && experience.length === 0) f['projects'] = 'Add at least one project or one work experience.';
  return f;
}

/** Remove empty rows before saving a finished resume or sending to AI. */
export function compactBuilderData(d: BuilderData): BuilderData {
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
