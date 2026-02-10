/**
 * VO2max → weekly plan lookup (vo2max_weekly_plan_lookup_v5).
 * Bucket boundaries: half-open [0,20)→0-19, [20,30)→20-29, … [90,∞)→90+.
 * Never returns null: uses fallback row no_vo2max when vo2Max is null or row missing.
 */

import type { PlanId, WeeklyTargets } from '../types/plan';
import { DEFAULT_PLAN_ID, STEPS_TARGET_DEFAULT } from '../types/plan';

export type Vo2BucketKey =
  | 'no_vo2max'
  | '0-19'
  | '20-29'
  | '30-39'
  | '40-49'
  | '50-59'
  | '60-69'
  | '70-79'
  | '80-89'
  | '90+';

const BUCKET_BOUNDS: { max: number; key: Vo2BucketKey }[] = [
  { max: 20, key: '0-19' },
  { max: 30, key: '20-29' },
  { max: 40, key: '30-39' },
  { max: 50, key: '40-49' },
  { max: 60, key: '50-59' },
  { max: 70, key: '60-69' },
  { max: 80, key: '70-79' },
  { max: 90, key: '80-89' },
  { max: Infinity, key: '90+' },
];

/**
 * Map VO2max value to bucket key. Half-open intervals: 20→"20-29", 30→"30-39", 90→"90+".
 * Below 0 → "0-19"; do not persist bucket in PlanState.
 */
export function getVo2BucketKey(vo2Max: number): Vo2BucketKey {
  if (vo2Max < 0) return '0-19';
  for (const { max, key } of BUCKET_BOUNDS) {
    if (vo2Max < max) return key;
  }
  return '90+';
}

/** Lookup table: bucket key → planId → WeeklyTargets. Fallback row = no_vo2max.
 *  Source of truth: vo2max_weekly_plan_lookup_v5.csv (Majestic/Plans). */
const VO2_LOOKUP_TABLE: Record<Vo2BucketKey, Record<PlanId, WeeklyTargets>> = {
  no_vo2max: {
    improve_cardio: { zone1: 60, zones2to3: 140, zones4to5: 5, strength: 70, stepsPerWeek: 63_000 },
    get_stronger: { zone1: 50, zones2to3: 130, zones4to5: 10, strength: 140, stepsPerWeek: 56_000 },
    feel_better: { zone1: 40, zones2to3: 140, zones4to5: 5, strength: 50, stepsPerWeek: 56_000 },
  },
  '0-19': {
    improve_cardio: { zone1: 50, zones2to3: 150, zones4to5: 0, strength: 60, stepsPerWeek: 56_000 },
    get_stronger: { zone1: 40, zones2to3: 150, zones4to5: 0, strength: 120, stepsPerWeek: 52_000 },
    feel_better: { zone1: 40, zones2to3: 150, zones4to5: 0, strength: 50, stepsPerWeek: 56_000 },
  },
  '20-29': {
    improve_cardio: { zone1: 55, zones2to3: 145, zones4to5: 5, strength: 60, stepsPerWeek: 60_000 },
    get_stronger: { zone1: 45, zones2to3: 140, zones4to5: 5, strength: 130, stepsPerWeek: 56_000 },
    feel_better: { zone1: 45, zones2to3: 145, zones4to5: 5, strength: 50, stepsPerWeek: 58_000 },
  },
  '30-39': {
    improve_cardio: { zone1: 60, zones2to3: 140, zones4to5: 10, strength: 70, stepsPerWeek: 65_000 },
    get_stronger: { zone1: 50, zones2to3: 135, zones4to5: 10, strength: 140, stepsPerWeek: 60_000 },
    feel_better: { zone1: 50, zones2to3: 140, zones4to5: 5, strength: 50, stepsPerWeek: 60_000 },
  },
  '40-49': {
    improve_cardio: { zone1: 65, zones2to3: 140, zones4to5: 15, strength: 80, stepsPerWeek: 70_000 },
    get_stronger: { zone1: 55, zones2to3: 140, zones4to5: 10, strength: 150, stepsPerWeek: 65_000 },
    feel_better: { zone1: 55, zones2to3: 145, zones4to5: 5, strength: 50, stepsPerWeek: 65_000 },
  },
  '50-59': {
    improve_cardio: { zone1: 70, zones2to3: 145, zones4to5: 20, strength: 90, stepsPerWeek: 75_000 },
    get_stronger: { zone1: 60, zones2to3: 145, zones4to5: 15, strength: 160, stepsPerWeek: 70_000 },
    feel_better: { zone1: 60, zones2to3: 150, zones4to5: 10, strength: 60, stepsPerWeek: 70_000 },
  },
  '60-69': {
    improve_cardio: { zone1: 75, zones2to3: 150, zones4to5: 25, strength: 90, stepsPerWeek: 80_000 },
    get_stronger: { zone1: 65, zones2to3: 150, zones4to5: 20, strength: 170, stepsPerWeek: 75_000 },
    feel_better: { zone1: 65, zones2to3: 155, zones4to5: 10, strength: 60, stepsPerWeek: 75_000 },
  },
  '70-79': {
    improve_cardio: { zone1: 80, zones2to3: 155, zones4to5: 30, strength: 100, stepsPerWeek: 85_000 },
    get_stronger: { zone1: 70, zones2to3: 155, zones4to5: 25, strength: 180, stepsPerWeek: 80_000 },
    feel_better: { zone1: 70, zones2to3: 160, zones4to5: 15, strength: 70, stepsPerWeek: 80_000 },
  },
  '80-89': {
    improve_cardio: { zone1: 85, zones2to3: 160, zones4to5: 30, strength: 100, stepsPerWeek: 90_000 },
    get_stronger: { zone1: 75, zones2to3: 160, zones4to5: 25, strength: 190, stepsPerWeek: 85_000 },
    feel_better: { zone1: 75, zones2to3: 165, zones4to5: 15, strength: 70, stepsPerWeek: 85_000 },
  },
  '90+': {
    improve_cardio: { zone1: 90, zones2to3: 165, zones4to5: 30, strength: 110, stepsPerWeek: 95_000 },
    get_stronger: { zone1: 80, zones2to3: 165, zones4to5: 25, strength: 200, stepsPerWeek: 90_000 },
    feel_better: { zone1: 80, zones2to3: 170, zones4to5: 15, strength: 80, stepsPerWeek: 90_000 },
  },
};

/**
 * Get system-suggested weekly targets for (vo2Max, planId).
 * Never returns null: uses no_vo2max when vo2Max is null or bucket row missing.
 */
export function getSystemSuggestedTargets(
  vo2Max: number | null,
  planId: PlanId
): WeeklyTargets {
  const bucket: Vo2BucketKey = vo2Max === null ? 'no_vo2max' : getVo2BucketKey(vo2Max);
  const row = VO2_LOOKUP_TABLE[bucket] ?? VO2_LOOKUP_TABLE.no_vo2max;
  const targets = row[planId] ?? row[DEFAULT_PLAN_ID];
  const steps = targets.stepsPerWeek ?? STEPS_TARGET_DEFAULT;
  return { ...targets, stepsPerWeek: steps };
}
