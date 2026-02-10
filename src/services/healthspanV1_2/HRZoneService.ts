/**
 * Healthspan v1.2 HR Zone Service
 *
 * WHOOP-faithful HRmax estimation and heart rate zone calculations.
 * Provides zone minutes for healthspan calculations and training load.
 * Zone classification: HRR (Heart Rate Reserve) when RHR available, % HRmax fallback.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { clamp } from './utils';

// AsyncStorage keys for HRmax persistence
const HRMAX_STORED_KEY = 'healthspan_hrmax_stored';
const HRMAX_MANUAL_OVERRIDE_KEY = 'healthspan_hrmax_manual_override';
const HRMAX_LAST_EWMA_DATE_KEY = 'healthspan_hrmax_last_ewma_date';

export interface StoredHRmax {
  hrMax: number;
  peakBpm: number;
  peakDate: string;
  workoutId?: string;
}

// ============================================================================
// TYPES
// ============================================================================

export interface HRZoneBounds {
  zone: 1 | 2 | 3 | 4 | 5;
  minPct: number;
  maxPct: number;
  name: string;
}

export interface ZoneMinutes {
  zone1: number;  // Recovery (50-60% HRmax)
  zone2: number;  // Light Aerobic (60-70%)
  zone3: number;  // Moderate Aerobic (70-80%)
  zone4: number;  // Threshold (80-90%)
  zone5: number;  // VO2max/Anaerobic (90-100%)
  total: number;
}

export interface WeeklyZoneMinutes extends ZoneMinutes {
  weekStartDate: string;
  workoutCount: number;
}

export interface HRmaxEstimate {
  hrMax: number;
  isSmoothed: boolean;
  basedOnObserved: boolean;
  confidence: 'high' | 'medium' | 'low';
}

export interface WorkoutHRSample {
  hr: number;
  durationSec: number;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Workout types considered "credible" for HRmax extraction.
 */
export const CREDIBLE_WORKOUT_TYPES = [
  'HKWorkoutActivityTypeRunning',
  'HKWorkoutActivityTypeCycling',
  'HKWorkoutActivityTypeHighIntensityIntervalTraining',
  'HKWorkoutActivityTypeRowing',
  'HKWorkoutActivityTypeStairClimbing',
];

/**
 * Heart rate zone definitions (fixed, transparent).
 */
export const HR_ZONE_DEFINITIONS: HRZoneBounds[] = [
  { zone: 1, minPct: 0.50, maxPct: 0.60, name: 'Recovery' },
  { zone: 2, minPct: 0.60, maxPct: 0.70, name: 'Light Aerobic' },
  { zone: 3, minPct: 0.70, maxPct: 0.80, name: 'Moderate Aerobic' },
  { zone: 4, minPct: 0.80, maxPct: 0.90, name: 'Threshold' },
  { zone: 5, minPct: 0.90, maxPct: 1.00, name: 'VO2max' },
];

// ============================================================================
// HRMAX ESTIMATION
// ============================================================================

/**
 * Age-based HRmax prior (anchor).
 * Formula: 208 - 0.7 × age
 */
export function getHRmaxPrior(age: number): number {
  return 208 - 0.7 * age;
}

/**
 * Extract observed peak HR from workout samples.
 * Returns P95 of credible HR samples (sustained ≥30s, HR ≥85% prior).
 */
export function extractObservedPeak(
  workoutHRSamples: WorkoutHRSample[],
  hrMaxPrior: number
): number | null {
  // Filter to credible samples: HR >= 85% of prior, sustained >= 30s
  const credibleSamples = workoutHRSamples.filter(
    s => s.hr >= 0.85 * hrMaxPrior && s.durationSec >= 30
  );

  if (credibleSamples.length < 10) {
    return null; // Insufficient data
  }

  // Return P95 of HR values using linear interpolation
  const sorted = credibleSamples.map(s => s.hr).sort((a, b) => a - b);
  const p95Position = (sorted.length - 1) * 0.95;
  const lower = Math.floor(p95Position);
  const upper = Math.ceil(p95Position);
  const fraction = p95Position - lower;

  // Linear interpolation between adjacent values
  return sorted[lower] + fraction * (sorted[upper] - sorted[lower]);
}

/**
 * Blend prior and observed HRmax (WHOOP-style).
 * 70% observed + 30% prior, clamped to prior ± reasonable range.
 */
export function blendHRmax(
  hrObservedPeak: number | null,
  hrMaxPrior: number
): number {
  if (hrObservedPeak == null) {
    return hrMaxPrior;
  }

  const blended = 0.7 * hrObservedPeak + 0.3 * hrMaxPrior;

  // Bound to prior ± reasonable range
  return clamp(blended, hrMaxPrior - 5, hrMaxPrior + 15);
}

/**
 * Temporal smoothing (monthly update).
 * EWMA with 0.9 weight on previous, 0.1 on new estimate.
 */
export function smoothHRmax(
  hrMaxPrevious: number | null,
  hrMaxEstimated: number
): number {
  // On first calculation, use estimated directly (no smoothing)
  if (hrMaxPrevious === null) {
    return hrMaxEstimated;
  }

  return 0.9 * hrMaxPrevious + 0.1 * hrMaxEstimated;
}

/**
 * Full HRmax estimation pipeline.
 */
export function estimateHRmax(
  age: number,
  workoutHRSamples: WorkoutHRSample[],
  previousHRmax: number | null = null
): HRmaxEstimate {
  const prior = getHRmaxPrior(age);
  const observed = extractObservedPeak(workoutHRSamples, prior);
  const blended = blendHRmax(observed, prior);
  const smoothed = smoothHRmax(previousHRmax, blended);

  return {
    hrMax: smoothed,
    isSmoothed: previousHRmax !== null,
    basedOnObserved: observed !== null,
    confidence: observed !== null 
      ? (workoutHRSamples.length >= 50 ? 'high' : 'medium')
      : 'low',
  };
}

// ============================================================================
// ZONE CLASSIFICATION
// ============================================================================

/**
 * Determine HR zone for a given heart rate (% of HRmax).
 * Returns null if below Zone 1 (< 50% HRmax).
 */
export function getZoneForHR(hr: number, hrMax: number): 1 | 2 | 3 | 4 | 5 | null {
  const pct = hr / hrMax;

  if (pct < 0.50) return null; // Below Z1
  if (pct < 0.60) return 1;
  if (pct < 0.70) return 2;
  if (pct < 0.80) return 3;
  if (pct < 0.90) return 4;
  return 5;
}

/**
 * Determine HR zone using Heart Rate Reserve (HRR).
 * Zone 1: 50–60% reserve, Zone 2: 60–70%, etc. Below 50% = null.
 * Aligns with Apple Health / WHOOP.
 */
export function getZoneForHRR(
  hr: number,
  hrMax: number,
  rhr: number
): 1 | 2 | 3 | 4 | 5 | null {
  if (hr <= rhr) return null;
  const hrr = hrMax - rhr;
  if (hrr <= 0) return null;

  const pctReserve = Math.min(1, Math.max(0, (hr - rhr) / hrr));

  if (pctReserve < 0.50) return null; // Below Zone 1 floor
  if (pctReserve < 0.60) return 1;
  if (pctReserve < 0.70) return 2;
  if (pctReserve < 0.80) return 3;
  if (pctReserve < 0.90) return 4;
  return 5;
}

// ============================================================================
// HRMAX PERSISTENCE
// ============================================================================

/**
 * Load stored HRmax from AsyncStorage (cumulative best ever seen).
 */
export async function loadStoredHRmax(): Promise<StoredHRmax | null> {
  try {
    const raw = await AsyncStorage.getItem(HRMAX_STORED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredHRmax;
      if (parsed.hrMax > 0 && parsed.hrMax < 250) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Save stored HRmax to AsyncStorage.
 */
export async function saveStoredHRmax(data: StoredHRmax): Promise<void> {
  try {
    await AsyncStorage.setItem(HRMAX_STORED_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('[HRZoneService] Failed to save stored HRmax:', e);
  }
}

/**
 * Get manual HRmax override (lab-measured). Null = use estimated.
 */
export async function getHRmaxManualOverride(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(HRMAX_MANUAL_OVERRIDE_KEY);
    if (raw) {
      const v = parseFloat(raw);
      if (v >= 100 && v <= 250) return v;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Apply slow downward EWMA toward age prior (throttled to once per calendar day).
 * Returns { hrMax, shouldSave }.
 */
export async function applyDownwardEWMA(
  storedHrMax: number,
  agePrior: number,
  alpha: number = 0.015
): Promise<{ hrMax: number; shouldSave: boolean }> {
  const today = new Date().toISOString().split('T')[0];
  try {
    const last = await AsyncStorage.getItem(HRMAX_LAST_EWMA_DATE_KEY);
    if (last === today) return { hrMax: storedHrMax, shouldSave: false };
  } catch {
    // proceed
  }

  const target = Math.max(agePrior, storedHrMax - 2); // Never drop more than 2 bpm per run
  const newHrMax = (1 - alpha) * storedHrMax + alpha * target;
  const rounded = Math.round(newHrMax);
  const clamped = clamp(rounded, agePrior, storedHrMax);

  try {
    await AsyncStorage.setItem(HRMAX_LAST_EWMA_DATE_KEY, today);
  } catch {
    // ignore
  }

  return {
    hrMax: clamped,
    shouldSave: Math.abs(clamped - storedHrMax) >= 0.5,
  };
}

/**
 * Get zone name for display.
 */
export function getZoneName(zone: 1 | 2 | 3 | 4 | 5): string {
  return HR_ZONE_DEFINITIONS.find(z => z.zone === zone)?.name ?? '';
}

// ============================================================================
// ZONE MINUTES CALCULATION
// ============================================================================

/**
 * Calculate zone minutes from HR samples.
 */
export function calculateZoneMinutes(
  hrSamples: { hr: number; durationSec: number }[],
  hrMax: number
): ZoneMinutes {
  const result: ZoneMinutes = {
    zone1: 0,
    zone2: 0,
    zone3: 0,
    zone4: 0,
    zone5: 0,
    total: 0,
  };

  for (const sample of hrSamples) {
    const zone = getZoneForHR(sample.hr, hrMax);
    const minutes = sample.durationSec / 60;

    if (zone !== null) {
      // Type-safe zone accumulation
      switch (zone) {
        case 1: result.zone1 += minutes; break;
        case 2: result.zone2 += minutes; break;
        case 3: result.zone3 += minutes; break;
        case 4: result.zone4 += minutes; break;
        case 5: result.zone5 += minutes; break;
      }
      result.total += minutes;
    }
  }

  return result;
}

/**
 * Aggregate zone minutes for a week of workouts.
 */
export function aggregateWeeklyZones(
  workouts: { hrSamples: { hr: number; durationSec: number }[]; date: string }[],
  hrMax: number,
  weekStartDate: Date
): WeeklyZoneMinutes {
  const weekEnd = new Date(weekStartDate);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const weekWorkouts = workouts.filter(w => {
    const d = new Date(w.date);
    return d >= weekStartDate && d < weekEnd;
  });

  const totals: ZoneMinutes = {
    zone1: 0,
    zone2: 0,
    zone3: 0,
    zone4: 0,
    zone5: 0,
    total: 0,
  };

  for (const workout of weekWorkouts) {
    const zones = calculateZoneMinutes(workout.hrSamples, hrMax);
    totals.zone1 += zones.zone1;
    totals.zone2 += zones.zone2;
    totals.zone3 += zones.zone3;
    totals.zone4 += zones.zone4;
    totals.zone5 += zones.zone5;
    totals.total += zones.total;
  }

  return {
    ...totals,
    weekStartDate: weekStartDate.toISOString(),
    workoutCount: weekWorkouts.length,
  };
}

// ============================================================================
// HEALTHSPAN ZONE MAPPING
// ============================================================================

/**
 * Map 5 zones to healthspan contributor buckets.
 * Splits Zone 1 (light activity) from Zone 2-3 (moderate aerobic) for
 * differential weighting in the combined hazard curve.
 */
export function getHealthspanZoneInputs(weekly: ZoneMinutes): {
  hrz1MinPerWeek: number;       // Zone 1 only (light activity)
  hrz2to3MinPerWeek: number;    // Zone 2-3 (moderate aerobic)
  hrz4to5MinPerWeek: number;    // Zone 4-5 (vigorous intensity)
} {
  return {
    // Zone 1: Light activity (50-60% HRmax) - secondary driver
    hrz1MinPerWeek: weekly.zone1,
    // Zone 2-3: Moderate aerobic (60-80% HRmax) - primary driver
    hrz2to3MinPerWeek: weekly.zone2 + weekly.zone3,
    // Zone 4-5: Vigorous intensity (80-100% HRmax)
    hrz4to5MinPerWeek: weekly.zone4 + weekly.zone5,
  };
}

/**
 * @deprecated Use getHealthspanZoneInputs instead.
 * Legacy function for backward compatibility.
 */
export function getHealthspanZoneInputsLegacy(weekly: ZoneMinutes): {
  hrz1to3MinPerWeek: number;
  hrz4to5MinPerWeek: number;
} {
  return {
    hrz1to3MinPerWeek: weekly.zone1 + weekly.zone2 + weekly.zone3,
    hrz4to5MinPerWeek: weekly.zone4 + weekly.zone5,
  };
}


