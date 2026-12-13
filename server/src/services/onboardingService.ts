import { pool } from '../db/pool.js';
import { recordActivity } from './activityService.js';
import { getProfile } from './profileService.js';
import type { ExperienceLevel } from '../schemas/profile.js';

/**
 * First-run state. Both flags live on the account, not in the browser, so a
 * user who signs in on a second device is not asked the same questions again.
 */
export async function getOnboarding(userId: string) {
  const { rows } = await pool.query<{ onboarded_at: Date | null; tour_done_at: Date | null; created_at: Date }>(
    'SELECT onboarded_at, tour_done_at, created_at FROM users WHERE id = $1',
    [userId],
  );
  const r = rows[0];
  const profile = await getProfile(userId);
  return {
    needsOnboarding: !r?.onboarded_at,
    needsTour: !r?.tour_done_at,
    profile,
  };
}

export type OnboardingAnswers = {
  experienceLevel: ExperienceLevel;
  targetRole?: string;
  degree?: string;
  fieldOfStudy?: string;
  institution?: string;
  graduationYear?: number;
};

/**
 * Saves whatever the user answered. Every field is optional except the stage
 * they are at, because a first-run questionnaire that refuses to end is worse
 * than a half-filled profile the user can complete later on the Profile page.
 */
export async function saveOnboarding(userId: string, a: OnboardingAnswers) {
  await pool.query(
    `UPDATE users SET
       experience_level = $2,
       target_role      = COALESCE(NULLIF($3, ''), target_role),
       role_chosen_at   = CASE WHEN NULLIF($3, '') IS NULL THEN role_chosen_at ELSE now() END,
       degree           = COALESCE(NULLIF($4, ''), degree),
       field_of_study   = COALESCE(NULLIF($5, ''), field_of_study),
       institution      = COALESCE(NULLIF($6, ''), institution),
       graduation_year  = COALESCE($7, graduation_year),
       onboarded_at     = COALESCE(onboarded_at, now())
     WHERE id = $1`,
    [userId, a.experienceLevel, a.targetRole ?? '', a.degree ?? '', a.fieldOfStudy ?? '', a.institution ?? '', a.graduationYear ?? null],
  );
  await recordActivity(userId, 'PROFILE_UPDATED', 'Completed the welcome questions');
  return getOnboarding(userId);
}

/** Skipping still counts as done: the user is not asked again on every login. */
export async function skipOnboarding(userId: string) {
  await pool.query('UPDATE users SET onboarded_at = COALESCE(onboarded_at, now()) WHERE id = $1', [userId]);
  return getOnboarding(userId);
}

export async function markTourDone(userId: string) {
  await pool.query('UPDATE users SET tour_done_at = COALESCE(tour_done_at, now()) WHERE id = $1', [userId]);
  return { ok: true };
}

/** Replaying the tour from the menu clears the flag so it can run again. */
export async function resetTour(userId: string) {
  await pool.query('UPDATE users SET tour_done_at = NULL WHERE id = $1', [userId]);
  return { ok: true };
}
