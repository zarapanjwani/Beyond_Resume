import { z } from 'zod';
import { paginationQuery } from './resume.js';

const roundEnum = z.enum(['aptitude', 'technical', 'hr']);

export const createSessionSchema = z.object({
  role: z.string().transform((v) => v.replace(/\s+/g, ' ').trim()).pipe(z.string().min(2, 'Choose or enter a role.').max(60, 'Role is too long.')),
  rounds: z.array(roundEnum, { message: 'Choose at least one round.' }).min(1, 'Choose at least one round.').max(3),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced'], { message: 'Choose a difficulty.' }),
  level: z.enum(['fresher', 'intern', 'experienced'], { message: 'Choose your level.' }).transform((v) => (v === 'intern' ? 'fresher' : v)),
});

export const answerSchema = z.object({
  text: z.string().max(2000, 'Answers can be up to 2000 characters.').optional(),
  selectedIndex: z.number().int().min(0).max(3).nullable().optional(),
  inputMode: z.enum(['text', 'voice']).optional(),
});

export const draftSchema = z.object({
  text: z.string().max(2000, 'Answers can be up to 2000 characters.').optional(),
  index: z.number().int().min(0).max(3).nullable().optional(),
});

export const roundParams = z.object({ id: z.string().uuid('Invalid id.'), roundId: z.string().uuid('Invalid id.') });

export const historyQuery = paginationQuery.extend({
  role: z.string().trim().max(60).optional(),
  round: roundEnum.optional(),
  status: z.enum(['completed', 'incomplete', 'abandoned', 'in_progress']).optional(),
});

export const compareQuery = z.object({ a: z.string().uuid('Invalid interview.'), b: z.string().uuid('Invalid interview.') });
