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

/** Lookup table: bucket key → planId → WeeklyTargets. Fallback row = no_vo2max. */
const VO2_LOOKUP_TABLE: Record<Vo2BucketKey, Record<PlanId, WeeklyTargets>> = {
  no_vo2max: {
    feel_better: { zone1: 180, zones2to3: 85, zones4to5: 10, strength: 65, stepsPerWeek: 59_500 },
    improve_cardio: { zone1: 65, zones2to3: 165, zones4to5: 35, strength: 65, stepsPerWeek: 70_000 },
    get_stronger: { zone1: 65, zones2to3: 90, zones4to5: 22, strength: 135, stepsPerWeek: 52_500 },
  },
  '0-19': {
    feel_better: { zone1: 150, zones2to3: 70, zones4to5: 8, strength: 55, stepsPerWeek: 49_000 },
    improve_cardio: { zone1: 50, zones2to3: 140, zones4to5: 28, strength: 55, stepsPerWeek: 56_000 },
    get_stronger: { zone1: 55, zones2to3: 75, zones4to5: 18, strength: 110, stepsPerWeek: 42_000 },
  },
  '20-29': {
    feel_better: { zone1: 165, zones2to3: 78, zones4to5: 9, strength: 60, stepsPerWeek: 52_000 },
    improve_cardio: { zone1: 58, zones2to3: 152, zones4to5: 32, strength: 60, stepsPerWeek: 63_000 },
    get_stronger: { zone1: 60, zones2to3: 82, zones4to5: 20, strength: 122, stepsPerWeek: 47_250 },
  },
  '30-39': {
    feel_better: { zone1: 180, zones2to3: 85, zones4to5: 10, strength: 65, stepsPerWeek: 59_500 },
    improve_cardio: { zone1: 65, zones2to3: 165, zones4to5: 35, strength: 65, stepsPerWeek: 70_000 },
    get_stronger: { zone1: 65, zones2to3: 90, zones4to5: 22, strength: 135, stepsPerWeek: 52_500 },
  },
  '40-49': {
    feel_better: { zone1: 195, zones2to3: 92, zones4to5: 11, strength: 70, stepsPerWeek: 63_000 },
    improve_cardio: { zone1: 72, zones2to3: 178, zones4to5: 38, strength: 70, stepsPerWeek: 77_000 },
    get_stronger: { zone1: 70, zones2to3: 98, zones4to5: 24, strength: 148, stepsPerWeek: 56_000 },
  },
  '50-59': {
    feel_better: { zone1: 210, zones2to3: 100, zones4to5: 12, strength: 75, stepsPerWeek: 66_500 },
    improve_cardio: { zone1: 78, zones2to3: 192, zones4to5: 42, strength: 75, stepsPerWeek: 84_000 },
    get_stronger: { zone1: 75, zones2to3: 105, zones4to5: 26, strength: 162, stepsPerWeek: 59_500 },
  },
  '60-69': {
    feel_better: { zone1: 225, zones2to3: 108, zones4to5: 13, strength: 80, stepsPerWeek: 70_000 },
    improve_cardio: { zone1: 85, zones2to3: 205, zones4to5: 45, strength: 80, stepsPerWeek: 91_000 },
    get_stronger: { zone1: 80, zones2to3: 112, zones4to5: 28, strength: 175, stepsPerWeek: 63_000 },
  },
  '70-79': {
    feel_better: { zone1: 240, zones2to3: 115, zones4to5: 14, strength: 85, stepsPerWeek: 73_500 },
    improve_cardio: { zone1: 90, zones2to3: 218, zones4to5: 45, strength: 85, stepsPerWeek: 98_000 },
    get_stronger: { zone1: 85, zones2to3: 120, zones4to5: 30, strength: 180, stepsPerWeek: 66_500 },
  },
  '80-89': {
    feel_better: { zone1: 240, zones2to3: 120, zones4to5: 15, strength: 90, stepsPerWeek: 77_000 },
    improve_cardio: { zone1: 90, zones2to3: 210, zones4to5: 45, strength: 90, stepsPerWeek: 105_000 },
    get_stronger: { zone1: 90, zones2to3: 120, zones4to5: 30, strength: 180, stepsPerWeek: 70_000 },
  },
  '90+': {
    feel_better: { zone1: 240, zones2to3: 120, zones4to5: 15, strength: 90, stepsPerWeek: 80_000 },
    improve_cardio: { zone1: 90, zones2to3: 210, zones4to5: 45, strength: 90, stepsPerWeek: 112_000 },
    get_stronger: { zone1: 90, zones2to3: 120, zones4to5: 30, strength: 180, stepsPerWeek: 73_500 },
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
