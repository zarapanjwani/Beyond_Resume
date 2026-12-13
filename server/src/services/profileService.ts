import { pool } from '../db/pool.js';
import type { ExperienceLevel } from '../schemas/profile.js';
import { recordActivity } from './activityService.js';

type ProfileRow = {
  degree: string | null;
  field_of_study: string | null;
  institution: string | null;
  graduation_year: number | null;
  experience_level: ExperienceLevel | null;
  target_role: string | null;
};

const toProfile = (r: ProfileRow) => ({
  degree: r.degree,
  fieldOfStudy: r.field_of_study,
  institution: r.institution,
  graduationYear: r.graduation_year,
  experienceLevel: r.experience_level,
  targetRole: r.target_role,
  isComplete: Boolean(r.degree && r.field_of_study && r.institution && r.graduation_year && r.experience_level),
});

export async function getProfile(userId: string) {
  const { rows } = await pool.query<ProfileRow>(
    'SELECT degree, field_of_study, institution, graduation_year, experience_level, target_role FROM users WHERE id = $1',
    [userId],
  );
  return toProfile(rows[0]!);
}

export async function saveProfile(
  userId: string,
  p: { degree: string; fieldOfStudy: string; institution: string; graduationYear: number; experienceLevel: string },
) {
  const { rows } = await pool.query<ProfileRow>(
    `UPDATE users SET degree=$2, field_of_study=$3, institution=$4, graduation_year=$5, experience_level=$6
     WHERE id=$1 RETURNING degree, field_of_study, institution, graduation_year, experience_level, target_role`,
    [userId, p.degree, p.fieldOfStudy, p.institution, p.graduationYear, p.experienceLevel],
  );
  await recordActivity(userId, 'PROFILE_UPDATED', 'Updated education profile');
  return toProfile(rows[0]!);
}

/** Used by AI modules. The institution is deliberately NOT included (never sent to AI). */
export async function getAiProfile(userId: string) {
  const p = await getProfile(userId);
  return { degree: p.degree, fieldOfStudy: p.fieldOfStudy, graduationYear: p.graduationYear, experienceLevel: p.experienceLevel, targetRole: p.targetRole };
}
