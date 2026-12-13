import { z } from 'zod';

const str = (max = 300) => z.string().trim().min(1).max(max);
const strList = (maxItems: number, maxLen = 120) => z.array(str(maxLen)).max(maxItems);

export const roleRecSchema = z.object({
  role: str(80),
  category: z.enum(['technical', 'non_technical']),
  match_reason: str(400),
  matched_skills: strList(12, 60),
  missing_core_skills: strList(10, 60),
});
export const rolesTop5Schema = z.object({ roles: z.array(roleRecSchema).length(5) });
export type RoleRec = z.infer<typeof roleRecSchema>;

export const validateRoleSchema = z.object({
  is_valid_career_role: z.boolean(),
  normalized_role: z.string().trim().max(80),
  category: z.enum(['technical', 'non_technical']),
  reason: z.string().trim().max(300),
});
export type RoleValidation = z.infer<typeof validateRoleSchema>;

export const READINESS = ['Beginner', 'Developing', 'Almost ready'] as const;
export const gapAnalysisSchema = z.object({
  matched_skills: strList(25, 60),
  missing_skills: strList(25, 60),
  readiness_level: z.enum(READINESS),
  summary: str(500),
});
export type GapAnalysis = z.infer<typeof gapAnalysisSchema>;

export const ideaSchema = z.object({ title: str(80), summary: str(160) });
export const phaseIdeasSchema = z.object({ beginner: ideaSchema, intermediate: ideaSchema, advanced: ideaSchema, jobReady: ideaSchema });
export type PhaseIdeas = z.infer<typeof phaseIdeasSchema>;

export const phaseSchema = z.object({
  order: z.number().int().min(1).max(12),
  title: str(100),
  durationWeeks: z.number().int().min(1).max(26),
  goals: strList(6, 200),
  skillsToLearn: z.array(str(60)).min(1).max(10),
  learningTopics: strList(10, 120),
  practiceTasks: strList(8, 200),
  milestone: str(250),
  ideas: phaseIdeasSchema,
});
export const roadmapAiSchema = z.object({
  summary: str(600),
  requiredTechnologies: strList(20, 60),
  phases: z.array(phaseSchema).min(3).max(8),
  jobReadyChecklist: z.array(str(200)).min(3).max(12),
});
export type RoadmapAi = z.infer<typeof roadmapAiSchema>;

export const projectIdeaSchema = z.object({
  title: str(100),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  description: str(600),
  learningObjectives: z.array(str(200)).min(1).max(6),
  techStack: z.array(str(60)).min(1).max(12),
  skillsGained: z.array(str(60)).min(1).max(10),
  keyFeatures: z.array(str(200)).min(2).max(10),
  suggestedSteps: z.array(str(250)).min(2).max(10),
  linkedPhase: z.number().int().min(1).max(12),
  industryRelevance: str(250),
});
export const projectsAiSchema = z.object({ projects: z.array(projectIdeaSchema).min(3).max(5) });
export type ProjectIdea = z.infer<typeof projectIdeaSchema>;
