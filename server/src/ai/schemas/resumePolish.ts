import { z } from 'zod';

export const resumePolishSchema = z.object({
  summary: z.string().trim().max(900),
  projects: z.array(z.object({ index: z.number().int().min(0).max(20), description: z.string().trim().max(1500) })).max(20),
  experience: z.array(z.object({ index: z.number().int().min(0).max(20), bullets: z.array(z.string().trim().min(1).max(400)).max(12) })).max(20),
  achievements: z.array(z.string().trim().max(400)).max(20),
});
export type ResumePolishOutput = z.infer<typeof resumePolishSchema>;
