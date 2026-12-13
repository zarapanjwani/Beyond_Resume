import { pool } from '../db/pool.js';
import { getProfile } from './profileService.js';
import { spendableNow } from './creditsService.js';
import { phaseKeys } from './careerService.js';

export type ReadinessFactor = { key: 'profile' | 'skills' | 'projects' | 'interview' | 'roadmap'; score: number; weight: number; tip: string; to: string };

const pct = (n: number, of: number) => Math.max(0, Math.min(100, Math.round((n / of) * 100)));

/** Plain, explainable maths. No AI: the same inputs always give the same number. */
export function computeReadiness(i: { profileFilled: number; skills: number; projects: number; interviewAvg: number | null; roadmapDone: number; roadmapTotal: number }) {
  const factors: ReadinessFactor[] = [
    { key: 'profile', score: pct(i.profileFilled, 5), weight: 15, tip: 'Complete your profile.', to: '/profile' },
    { key: 'skills', score: pct(i.skills, 12), weight: 25, tip: 'Add more skills to your resume.', to: '/resume' },
    { key: 'projects', score: pct(i.projects, 3), weight: 20, tip: 'Add 3 solid projects.', to: '/resume' },
    { key: 'interview', score: i.interviewAvg === null ? 0 : Math.round(i.interviewAvg), weight: 20, tip: i.interviewAvg === null ? 'Take a mock interview.' : 'Practice to lift your score.', to: '/interview' },
    { key: 'roadmap', score: i.roadmapTotal === 0 ? 0 : pct(i.roadmapDone, i.roadmapTotal), weight: 20, tip: i.roadmapTotal === 0 ? 'Create a roadmap.' : 'Finish the next task.', to: '/career' },
  ];
  const score = Math.round(factors.reduce((a, f) => a + (f.score * f.weight) / 100, 0));
  return { score, factors };
}

type Activity = { id: string; type: string; title: string; meta: Record<string, unknown>; created_at: Date };

/** Everything on the dashboard comes from the database for the logged-in user. No placeholders. */
export async function getDashboard(userId: string, name: string) {
  const [day, credits, resumeCount, latestResume, jd, roadmaps, interviews, activities, progress, latestRoadmap, profile, anyResume] = await Promise.all([
    spendableNow(userId),
    pool.query<{ credits_balance: number }>('SELECT credits_balance FROM users WHERE id=$1', [userId]),
    pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM resumes WHERE user_id=$1 AND deleted_at IS NULL AND status='ready'", [userId]),
    pool.query<{ id: string; label: string; created_at: Date; skills: unknown[]; projects: unknown[]; source: string }>(
      `SELECT id, label, created_at, skills, projects, source FROM resumes
        WHERE user_id=$1 AND status='ready' AND deleted_at IS NULL AND confirmed_at IS NOT NULL ORDER BY confirmed_at DESC LIMIT 1`,
      [userId],
    ),
    pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM jd_matches WHERE user_id=$1 AND status='completed'", [userId]),
    pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM roadmaps WHERE user_id=$1', [userId]),
    pool.query<{ completed: number; avg: string | null }>(
      "SELECT COUNT(*) FILTER (WHERE status='completed')::int AS completed, AVG(overall_score) FILTER (WHERE status='completed' AND overall_score IS NOT NULL) AS avg FROM interview_sessions WHERE user_id=$1",
      [userId],
    ),
    pool.query<Activity>('SELECT id, type, title, meta, created_at FROM activities WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [userId]),
    pool.query<{ id: string; role: string; overall_score: string; created_at: Date }>(
      "SELECT id, role, overall_score, COALESCE(ended_at, created_at) AS created_at FROM interview_sessions WHERE user_id=$1 AND status='completed' AND overall_score IS NOT NULL ORDER BY COALESCE(ended_at, created_at) ASC LIMIT 30",
      [userId],
    ),
    pool.query<{ id: string; role: string; roadmap: { phases?: Array<{ order: number; practiceTasks?: unknown[] }>; missingSkills?: unknown[]; estimatedTotalWeeks?: number; readinessLevel?: string; jobReadyChecklist?: unknown[] }; progress: { done?: string[] }; created_at: Date }>(
      'SELECT id, role, roadmap, progress, created_at FROM roadmaps WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1',
      [userId],
    ),
    getProfile(userId),
    pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM resumes WHERE user_id=$1 AND deleted_at IS NULL', [userId]),
  ]);

  const lr = latestResume.rows[0];
  const rm = latestRoadmap.rows[0];
  const avg = interviews.rows[0]!.avg;
  const rmTotal = rm ? (rm.roadmap.phases ?? []).reduce((n, p) => n + phaseKeys(p as never).length, 0) + (rm.roadmap.jobReadyChecklist?.length ?? 0) : 0;
  const rmDone = rm ? (rm.progress?.done ?? []).length : 0;
  const readiness = computeReadiness({
    profileFilled: [profile.degree, profile.fieldOfStudy, profile.institution, profile.graduationYear, profile.targetRole].filter(Boolean).length,
    skills: lr?.skills.length ?? 0,
    projects: lr?.projects.length ?? 0,
    interviewAvg: avg === null ? null : Number(avg),
    roadmapDone: Math.min(rmDone, rmTotal),
    roadmapTotal: rmTotal,
  });
  return {
    name,
    today: new Date().toISOString(),
    isNewUser: anyResume.rows[0]!.n === 0 && activities.rows.every((a) => a.type === 'ACCOUNT_CREATED' || a.type === 'FEATURE_EXPLORED'),
    stats: {
      creditsLeft: Math.min(credits.rows[0]?.credits_balance ?? 0, day.dailyLeft),
      creditsBalance: credits.rows[0]?.credits_balance ?? 0,
      dailyLeft: day.dailyLeft,
      dailyLimit: day.dailyLimit,
      resumes: { count: resumeCount.rows[0]!.n, latestLabel: lr?.label ?? null },
      targetRole: profile.targetRole,
      jdMatches: jd.rows[0]!.n,
      roadmaps: roadmaps.rows[0]!.n,
      interviewsCompleted: interviews.rows[0]!.completed,
      averageInterviewScore: avg === null ? null : Math.round(Number(avg) * 10) / 10,
    },
    readiness,
    recentActivity: activities.rows.map((a) => ({ id: a.id, type: a.type, title: a.title, meta: a.meta, createdAt: a.created_at })),
    progress: progress.rows.map((p) => ({ sessionId: p.id, role: p.role, score: Number(p.overall_score), date: p.created_at })),
    currentFocus: {
      targetRole: profile.targetRole,
      roadmap: rm
        ? {
            id: rm.id,
            role: rm.role,
            phases: rm.roadmap.phases?.length ?? 0,
            skillsToLearn: rm.roadmap.missingSkills?.length ?? 0,
            estimatedTotalWeeks: rm.roadmap.estimatedTotalWeeks ?? 0,
            readinessLevel: rm.roadmap.readinessLevel ?? null,
            createdAt: rm.created_at,
          }
        : null,
    },
    latestResume: lr ? { id: lr.id, label: lr.label, source: lr.source, createdAt: lr.created_at, skillsCount: lr.skills.length, projectsCount: lr.projects.length } : null,
  };
}
