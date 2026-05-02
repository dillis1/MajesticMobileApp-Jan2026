import type { UserProfileResponse } from '../types/healthProfile';

/**
 * Maps UserProfileResponse to a Set of good_if tags.
 * Secondary scoring signal only — not used for hard-gate filtering.
 * Actions whose good_if list intersects these tags get a small scoring bonus.
 */
export function profileToGoodIfTags(profile: UserProfileResponse): Set<string> {
  const tags = new Set<string>();

  // Age bands
  if (profile.dateOfBirth) {
    const birth = profile.dateOfBirth;
    // Parse as local midnight to avoid UTC off-by-one
    const parts = birth.split('-').map(Number);
    if (parts.length === 3) {
      const [y, m, d] = parts;
      const birthMs = new Date(y, m - 1, d).getTime();
      const todayMs = Date.now();
      const age = Math.floor((todayMs - birthMs) / (365.25 * 86_400_000));
      if (age >= 60) tags.add('age_60_plus');
      else if (age >= 40) tags.add('age_40_59');
      else tags.add('age_under_40');
    }
  }

  // Sex
  if (profile.sex === 'Female') tags.add('sex_female');
  if (profile.sex === 'Male') tags.add('sex_male');

  // Blood pressure (self-reported — good_if signal only, not avoid_if)
  if (profile.highBloodPressure === 'Yes') tags.add('blood_pressure_high');

  // Alcohol
  if ((profile.alcoholDrinksPerWeek ?? 0) > 7) tags.add('alcohol_elevated');

  // Chronic conditions as good_if tags
  const conditions = profile.chronicConditions.map(c => c.conditionName.toLowerCase());
  if (conditions.some(c => c.includes('diabetes'))) tags.add('has_diabetes');
  if (conditions.some(c => c.includes('arthritis'))) tags.add('has_arthritis');
  if (conditions.some(c => c.includes('anxiety') || c.includes('depression')))
    tags.add('mental_health_concern');
  if (conditions.some(c => c.includes('hypertension') || c.includes('blood pressure')))
    tags.add('has_hypertension');

  // Smoker
  if (profile.smoker === true) tags.add('smoker');

  // Stress signals — high alcohol can correlate
  if ((profile.alcoholDrinksPerWeek ?? 0) > 14) tags.add('stress_high');

  return tags;
}
