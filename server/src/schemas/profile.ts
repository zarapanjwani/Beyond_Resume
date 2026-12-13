import { z } from 'zod';
import { currentYear } from '../utils/time.js';

export const DEGREES = ['B.Tech', 'B.E.', 'BCA', 'B.Sc', 'B.Com', 'BBA', 'MCA', 'M.Tech', 'M.Sc', 'MBA', 'Diploma', 'Other'] as const;
/** One experience scale for the whole app: profile, welcome questions, Find Jobs and certifications. Internships count as Fresher. */
export const EXPERIENCE_LEVELS = ['fresher', '0-1', '1-3', '3-5'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export const EXPERIENCE_TEXT: Record<ExperienceLevel, string> = {
  fresher: 'Fresher (student, intern or looking for a first job)',
  '0-1': '0 to 1 year of work experience',
  '1-3': '1 to 3 years of work experience',
  '3-5': '3 to 5 years of work experience',
};
/** Older app versions sent these words; they map onto the new scale. */
const LEGACY_LEVEL: Record<string, ExperienceLevel> = { intern: 'fresher', student: 'fresher', experienced: '1-3' };
export const toExperienceLevel = (v: unknown) => (typeof v === 'string' && v in LEGACY_LEVEL ? LEGACY_LEVEL[v] : v);
export const experienceLevelSchema = (message: string) => z.preprocess(toExperienceLevel, z.enum(EXPERIENCE_LEVELS, { message }));
/** Interview and roadmap tone: one year or less still counts as early career. */
export const isExperienced = (level: string | null | undefined) => level === '1-3' || level === '3-5';
/** Plain words for AI prompts and the chat context. */
export const experienceText = (level: string | null | undefined) => EXPERIENCE_TEXT[(level ?? 'fresher') as ExperienceLevel] ?? EXPERIENCE_TEXT.fresher;

export const GRAD_YEAR_ERROR = 'Enter a valid graduation year.';
/** How far back a graduation year may go. Experienced users finished studying years ago. */
export const GRAD_YEARS_BACK = 50;

/**
 * Pure rule (unit tested): a graduation year may be in the past (experienced
 * users) or up to 10 years ahead (students who have not finished yet).
 */
export function graduationYearError(year: number, now: Date = new Date()): string | null {
  const cy = currentYear(now);
  if (!Number.isInteger(year) || year < cy - GRAD_YEARS_BACK) return GRAD_YEAR_ERROR;
  if (year > cy + 10) return `Graduation year cannot be more than ${cy + 10}.`;
  return null;
}

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(min, `${label} must be at least ${min} characters.`).max(max, `${label} must be at most ${max} characters.`));

export const profileSchema = z
  .object({
    degree: z.enum(DEGREES, { message: 'Choose your degree.' }),
    fieldOfStudy: text('Field / Branch', 2, 80),
    institution: text('Institution', 2, 120),
    graduationYear: z.coerce.number({ error: 'Enter a valid year.' }).int('Enter a valid year.'),
    experienceLevel: experienceLevelSchema('Choose your experience level.'),
  })
  .superRefine((v, ctx) => {
    const err = graduationYearError(v.graduationYear);
    if (err) ctx.addIssue({ code: 'custom', path: ['graduationYear'], message: err });
  });
