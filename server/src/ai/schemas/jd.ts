import { z } from 'zod';

const s = (max = 200) => z.string().trim().min(1).max(max);

export const jdExtractSchema = z.object({
  looks_like_jd: z.boolean(),
  jobTitle: z.string().trim().max(120),
  requiredSkills: z.array(s(60)).max(40),
  preferredSkills: z.array(s(60)).max(40),
  responsibilities: z.array(s(250)).max(15),
  experienceRequired: z.string().trim().max(120),
});
export type JdExtract = z.infer<typeof jdExtractSchema>;

export const jdAnalysisSchema = z.object({
  strengths: z.array(s(300)).max(8),
  skillGaps: z.array(z.object({ skill: s(60), why: s(300) })).max(15),
  improvementAreas: z.array(s(300)).max(8),
  resumeSuggestions: z.array(s(300)).max(8),
  summary: s(600),
});
export type JdAnalysis = z.infer<typeof jdAnalysisSchema>;
