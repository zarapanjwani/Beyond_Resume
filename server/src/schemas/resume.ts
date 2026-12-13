import { z } from 'zod';

const clean = (max: number, label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1, `${label} cannot be empty.`).max(max, `${label} is too long.`));

export const projectSchema = z.object({
  title: clean(120, 'Project title'),
  tech_stack: z.array(clean(40, 'Technology')).max(30, 'A project can have at most 30 technologies.'),
  description: z
    .string()
    .transform((v) => v.replace(/[ \t]+/g, ' ').trim())
    .pipe(z.string().max(2000, 'Description is too long (max 2000 characters).')),
});

export const resumeContentSchema = z.object({
  skills: z.array(clean(60, 'Skill')).max(100, 'You can add at most 100 skills.'),
  projects: z.array(projectSchema).max(20, 'You can add at most 20 projects.'),
});

export const idParam = z.object({ id: z.string().uuid('Invalid id.') });
export const confirmSchema = resumeContentSchema.partial();
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
