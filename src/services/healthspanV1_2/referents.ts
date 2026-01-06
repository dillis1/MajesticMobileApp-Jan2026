/**
 * Healthspan v1.2 Reference Values
 * 
 * Target/neutral values for VO2 max, RHR, and LBM based on age and sex.
 */

import { Sex } from '../../types/healthspanV1_2';

/**
 * VO2 max target by decade and sex.
 * Values represent "good" cardiorespiratory fitness for age/sex.
 */
export function getVo2Target(age: number, sex: Sex): number {
  // Clamp age to valid decades (teens use 20s targets, 90+ use 80s targets)
  const clampedAge = Math.max(20, Math.min(age, 89));
  const decade = Math.floor(clampedAge / 10) * 10;

  const male: Record<number, number> = {
    20: 42, 30: 40, 40: 37, 50: 34, 60: 31, 70: 28, 80: 25,
  };
  const female: Record<number, number> = {
    20: 36, 30: 34, 40: 31, 50: 28, 60: 26, 70: 23, 80: 20,
  };

  const table = sex === "male" ? male : female;
  return table[decade] ?? (sex === "male" ? 30 : 24);
}

/**
 * Neutral resting heart rate by sex.
 * Values where RHR has zero impact on biological age.
 */
export function getNeutralRhr(sex: Sex): number {
  return sex === "male" ? 60 : 64;
}

/**
 * Lean body mass percentage target by age and sex.
 * Accounts for natural decline after age 30.
 */
export function getLbmTarget(age: number, sex: Sex): number {
  const base = sex === "male" ? 75 : 65;
  // ~2 percentage points decline by age 70 (0.05 per year after 30)
  const decline = Math.max(0, age - 30) * 0.05;
  return base - decline;
}


