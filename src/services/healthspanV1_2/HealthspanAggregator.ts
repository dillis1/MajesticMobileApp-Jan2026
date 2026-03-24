/**
 * Healthspan v1.2 Data Aggregator
 *
 * Converts raw HealthKit samples into 30-day and 180-day aggregates
 * consumed by HealthspanInputs.
 */

console.log('[PlanCache] HealthspanAggregator module loaded (v2 cache)');
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HealthspanInputs, Sex } from '../../types/healthspanV1_2';
import HealthKitService, { HealthKitSample, HealthKitDateRange } from '../HealthKitBridge';
import {
  aggregateSleepConsistency,
  parseSleepAnalysis,
  SleepTimingData,
} from './SleepConsistencyService';
import {
  estimateHRmax,
  getHealthspanZoneInputs,
  getZoneForHR,
  getZoneForHRR,
  extractObservedPeak,
  loadStoredHRmax,
  saveStoredHRmax,
  getHRmaxManualOverride,
  applyDownwardEWMA,
  getHRmaxPrior,
  type StoredHRmax,
  WorkoutHRSample,
  CREDIBLE_WORKOUT_TYPES,
} from './HRZoneService';
import type { CompletedMinutes } from '../../types/plan';

// ============================================================================
// TYPES
// ============================================================================

export interface AggregatorResult {
  inputs: HealthspanInputs;
  basedOnDays: { age: number; pace: number };
  estimatedZones: boolean;  // True if HR zone data was estimated (not real HR samples)
  qualityFlags: {
    insufficientSleep?: boolean;
    missingWorkouts?: boolean;
    sparseVo2?: boolean;
    missingBodyComp?: boolean;
  };
}

interface SleepDurationData {
  avgHours_30d: number | null;
  avgHours_180d: number | null;
  validNights_30d: number;
  validNights_180d: number;
}

interface StepsData {
  avgSteps_30d: number | null;
  avgSteps_180d: number | null;
  validDays_30d: number;
  validDays_180d: number;
}

interface WorkoutZoneData {
  // Split zone fields (new)
  hrz1MinPerWeek_30d: number | null;
  hrz2to3MinPerWeek_30d: number | null;
  hrz1MinPerWeek_180d: number | null;
  hrz2to3MinPerWeek_180d: number | null;
  // Legacy combined field (for backward compat)
  hrz1to3MinPerWeek_30d: number | null;
  hrz4to5MinPerWeek_30d: number | null;
  hrz1to3MinPerWeek_180d: number | null;
  hrz4to5MinPerWeek_180d: number | null;
  strengthMinPerWeek_30d: number | null;
  strengthMinPerWeek_180d: number | null;
  validWorkouts_30d: number;
  validWorkouts_180d: number;
  estimatedZones: boolean;  // True if zones were estimated (not real HR data)
}

interface VO2Data {
  vo2Max_30d: number | null;
  vo2Max_180d: number | null;
  sampleCount_30d: number;
  sampleCount_180d: number;
}

interface RHRData {
  rhr_30d: number | null;
  rhr_180d: number | null;
  validDays_30d: number;
  validDays_180d: number;
}

interface BodyCompData {
  lbmPct_30d: number | null;
  lbmPct_180d: number | null;
}

// ============================================================================
// CONSTANTS
// ============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_SLEEP_NIGHTS = 14;
const MIN_WORKOUTS = 7;  // Minimum workouts (not days) for zone data

// AsyncStorage key for zone cache (v2: HRR support, rhrUsed/hrMaxUsed for invalidation)
const ZONE_CACHE_KEY = 'healthspan_workout_zones_v2';

// Plan cache: zones + steps for non-blocking render (invalidates when date/workout/HR changes)
const PLAN_CACHE_KEY = 'majestic_plan_zone_steps_cache_v1';

/** Age for BG aggregation (FG writes when known; BG JS entrypoint reads). */
export const PLAN_LAST_KNOWN_AGE_KEY = 'majestic_plan_last_known_age';
let lastPlanCacheKeyRef: string | null = null;
let activeRunCounter = 0;
const ZONE_CACHE_MAX_AGE_DAYS = 180;

// Invalidation metadata (Progressive Loading Plan Phase 3)
const LAST_PROCESSED_WORKOUT_KEY = 'plan_lastProcessedWorkoutEndTime';
const LAST_PROCESSED_HR_TIMESTAMP_KEY = 'plan_lastProcessedHRTimestamp';
const LAST_PROCESSED_HR_COUNT_KEY = 'plan_lastProcessedHRCount';

// Steps cache (Progressive Loading Plan Phase 4): 180 days, backfill detection
const STEPS_CACHE_KEY = 'steps_cache_180d_v1';
const STEPS_CACHE_DAYS = 180;

// Plan-specific steps cache: 30 days only (today + 4 weeks)
const STEPS_CACHE_KEY_PLAN = 'steps_cache_plan_30d_v1';
const STEPS_CACHE_DAYS_PLAN = 30;

// Strength training workout types
const STRENGTH_WORKOUT_TYPES = [
  'HKWorkoutActivityTypeFunctionalStrengthTraining',
  'HKWorkoutActivityTypeTraditionalStrengthTraining',
  'HKWorkoutActivityTypeCoreTraining',
  'HKWorkoutActivityTypeFlexibility',
  'HKWorkoutActivityTypePilates',
  'HKWorkoutActivityTypeYoga',
];

// Zone estimation ratios (fallback when HR data unavailable)
// Format: { z1Ratio: fraction of workout in Zone 1, z23Ratio: fraction in Zone 2-3 }
const ZONE_ESTIMATION_RATIOS: Record<string, { z1Ratio: number; z23Ratio: number; z45Ratio: number }> = {
  // Walking/light activity: mostly Zone 1
  'Walking': { z1Ratio: 0.80, z23Ratio: 0.15, z45Ratio: 0.05 },
  'Hiking': { z1Ratio: 0.40, z23Ratio: 0.50, z45Ratio: 0.10 },
  // Moderate cardio: mixed Zone 1-3
  'Cycling': { z1Ratio: 0.20, z23Ratio: 0.55, z45Ratio: 0.25 },
  'Swimming': { z1Ratio: 0.15, z23Ratio: 0.60, z45Ratio: 0.25 },
  'Rowing': { z1Ratio: 0.15, z23Ratio: 0.50, z45Ratio: 0.35 },
  // Running: higher intensity
  'Running': { z1Ratio: 0.10, z23Ratio: 0.50, z45Ratio: 0.40 },
  // HIIT: high Zone 4-5
  'HighIntensityIntervalTraining': { z1Ratio: 0.05, z23Ratio: 0.30, z45Ratio: 0.65 },
  'CrossTraining': { z1Ratio: 0.10, z23Ratio: 0.40, z45Ratio: 0.50 },
  'StairClimbing': { z1Ratio: 0.10, z23Ratio: 0.45, z45Ratio: 0.45 },
  // Default for unknown types
  'Other': { z1Ratio: 0.30, z23Ratio: 0.50, z45Ratio: 0.20 },
};

// Cache structure for workout zone results (v2: rhrUsed, hrMaxUsed for invalidation)
interface WorkoutZoneCache {
  [workoutId: string]: {
    z1: number;
    z23: number;
    z45: number;
    estimated: boolean;
    timestamp: number;
    rhrUsed?: number | null;
    hrMaxUsed?: number;
  };
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create a date range for the last N days
 */
function createDateRange(days: number): HealthKitDateRange {
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * MS_PER_DAY);
  return {
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  };
}

/**
 * Promisify a callback-based HealthKit method
 */
function promisifySamples(
  method: (options: HealthKitDateRange, callback: (error: string, result: HealthKitSample[]) => void) => void,
  options: HealthKitDateRange
): Promise<HealthKitSample[]> {
  return new Promise((resolve) => {
    method.call(HealthKitService, options, (error: string, result: HealthKitSample[]) => {
      if (error) {
        console.log('[HealthspanAggregator] Error:', error);
        resolve([]);
      } else {
        resolve(result || []);
      }
    });
  });
}

/**
 * Group samples by date (YYYY-MM-DD)
 */
function groupByDate<T extends { startDate: string }>(samples: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const sample of samples) {
    const date = sample.startDate.split('T')[0];
    if (!grouped.has(date)) {
      grouped.set(date, []);
    }
    grouped.get(date)!.push(sample);
  }
  return grouped;
}

/**
 * Calculate mean of an array
 */
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Filter samples to a date window
 */
function filterToWindow(samples: HealthKitSample[], days: number): HealthKitSample[] {
  const cutoff = new Date(Date.now() - days * MS_PER_DAY);
  return samples.filter(s => new Date(s.startDate) >= cutoff);
}

// ============================================================================
// DATA AGGREGATION FUNCTIONS
// ============================================================================

/**
 * Aggregate sleep duration data
 */
async function aggregateSleepDuration(): Promise<SleepDurationData> {
  const options = createDateRange(180);
  const samples = await promisifySamples(HealthKitService.getSleepSamples.bind(HealthKitService), options);

  if (samples.length === 0) {
    return {
      avgHours_30d: null,
      avgHours_180d: null,
      validNights_30d: 0,
      validNights_180d: 0,
    };
  }

  // Group by date and calculate total sleep per night
  const byDate = groupByDate(samples);
  const nightlyHours: { date: string; hours: number }[] = [];

  byDate.forEach((daySamples, date) => {
    // Sum ASLEEP, CORE, DEEP, REM stages (exclude INBED and AWAKE)
    let totalMs = 0;
    for (const sample of daySamples) {
      const value = String(sample.value).toUpperCase();
      if (['ASLEEP', 'CORE', 'DEEP', 'REM'].includes(value) ||
          ['1', '3', '4', '5'].includes(value)) {
        const start = new Date(sample.startDate).getTime();
        const end = new Date(sample.endDate).getTime();
        totalMs += end - start;
      }
    }
    const hours = totalMs / (1000 * 60 * 60);
    if (hours >= 3 && hours <= 14) { // Reasonable sleep range
      nightlyHours.push({ date, hours });
    }
  });

  // Filter to windows
  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const day180Ago = new Date(now.getTime() - 180 * MS_PER_DAY);

  const hours30d = nightlyHours
    .filter(n => new Date(n.date) >= day30Ago)
    .map(n => n.hours);
  const hours180d = nightlyHours
    .filter(n => new Date(n.date) >= day180Ago)
    .map(n => n.hours);

  return {
    avgHours_30d: hours30d.length >= MIN_SLEEP_NIGHTS ? mean(hours30d) : null,
    avgHours_180d: hours180d.length >= MIN_SLEEP_NIGHTS ? mean(hours180d) : null,
    validNights_30d: hours30d.length,
    validNights_180d: hours180d.length,
  };
}

/**
 * Aggregate sleep consistency using circular statistics
 */
async function aggregateSleepConsistencyData(): Promise<{
  pct_30d: number | null;
  pct_180d: number | null;
}> {
  const options = createDateRange(180);
  const samples = await promisifySamples(HealthKitService.getSleepSamples.bind(HealthKitService), options);

  if (samples.length === 0) {
    return { pct_30d: null, pct_180d: null };
  }

  // Parse sleep samples into timing data
  const timings = parseSleepAnalysis(samples);

  // Sort by date
  timings.sort((a, b) => a.date.localeCompare(b.date));

  // Aggregate consistency
  const result = aggregateSleepConsistency(timings);

  return {
    pct_30d: result.sleepConsistencyPct_30d,
    pct_180d: result.sleepConsistencyPct_180d,
  };
}

/** Steps cache shape: { [dateStr]: steps } */
type StepsCache = Record<string, number>;

async function loadStepsCache(): Promise<StepsCache> {
  try {
    const raw = await AsyncStorage.getItem(STEPS_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

async function saveStepsCache(cache: StepsCache): Promise<void> {
  try {
    await AsyncStorage.setItem(STEPS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

async function loadPlanStepsCache(): Promise<StepsCache> {
  try {
    const raw = await AsyncStorage.getItem(STEPS_CACHE_KEY_PLAN);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

async function savePlanStepsCache(cache: StepsCache): Promise<void> {
  try {
    await AsyncStorage.setItem(STEPS_CACHE_KEY_PLAN, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

/**
 * Get daily steps for range with backfill detection (Progressive Loading Plan Phase 4).
 * Fetches from HealthKit, compares to cache, updates cache if mismatch, returns daily totals.
 */
async function getStepsByDateWithBackfillCheck(
  startDate: Date,
  endDate: Date
): Promise<Map<string, number>> {
  const samples = await HealthKitService.getStepSamples(startDate, endDate) ?? [];
  const byDate = new Map<string, number>();
  for (const sample of samples) {
    const dateStr = sample.start || sample.startDate;
    if (!dateStr) continue;
    const dateKey = getLocalDateString(new Date(dateStr));
    const steps = sample.quantity ?? sample.value ?? 0;
    byDate.set(dateKey, (byDate.get(dateKey) || 0) + steps);
  }
  const cache = await loadStepsCache();
  let changed = false;
  byDate.forEach((steps, dateKey) => {
    const cached = cache[dateKey];
    if (cached === undefined || cached !== steps) {
      cache[dateKey] = steps;
      changed = true;
    }
  });
  if (changed) await saveStepsCache(cache);
  return byDate;
}

async function getPlanStepsByDateWithBackfillCheck(
  startDate: Date,
  endDate: Date
): Promise<Map<string, number>> {
  let samples = await HealthKitService.getDailyStepStatistics(startDate, endDate) ?? [];
  const usedPrimary = samples.length > 0;

  if (!usedPrimary) {
    const methodExists = !!(HealthKitService as any).healthKit?.getDailyStepStatistics;
    console.log('[PlanSteps] primary failed', {
      methodExists,
      reason: methodExists ? 'native error or empty result' : 'method missing',
    });
    samples = await HealthKitService.getStepSamples(startDate, endDate) ?? [];
    console.log('[PlanSteps] fallback sample count:', samples.length);
  }

  if (samples.length === 0) {
    console.warn('[PlanSteps] Both primary and fallback returned empty — skipping cache update');
    return new Map();
  }

  const byDate = new Map<string, number>();
  for (const sample of samples) {
    const dateStr = sample.start || sample.startDate;
    if (!dateStr) continue;
    const dateKey = getLocalDateString(new Date(dateStr));
    const steps =
      typeof sample.value === 'number'
        ? sample.value
        : Number(sample.value ?? sample.quantity ?? 0) || 0;
    byDate.set(dateKey, (byDate.get(dateKey) || 0) + steps);
  }

  console.log('[PlanSteps] final byDate size:', byDate.size);

  const cache = await loadPlanStepsCache();
  let changed = false;
  byDate.forEach((steps, dateKey) => {
    const cached = cache[dateKey];
    if (cached === undefined || cached !== steps) {
      cache[dateKey] = steps;
      changed = true;
    }
  });
  if (changed) await savePlanStepsCache(cache);
  return byDate;
}

/**
 * Aggregate daily steps (uses 180-day cache with backfill detection)
 */
async function aggregateSteps(): Promise<StepsData> {
  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const day180Ago = new Date(now.getTime() - 180 * MS_PER_DAY);

  const byDate = await getStepsByDateWithBackfillCheck(day180Ago, now);
  const day30Key = getLocalDateString(day30Ago);
  const day180Key = getLocalDateString(day180Ago);

  const steps30d: number[] = [];
  const steps180d: number[] = [];

  byDate.forEach((steps, date) => {
    if (date >= day180Key) steps180d.push(steps);
    if (date >= day30Key) steps30d.push(steps);
  });

  return {
    avgSteps_30d: steps30d.length >= 14 ? mean(steps30d) : null,
    avgSteps_180d: steps180d.length >= 60 ? mean(steps180d) : null,
    validDays_30d: steps30d.length,
    validDays_180d: steps180d.length,
  };
}

/**
 * Load zone cache from AsyncStorage
 */
async function loadZoneCache(): Promise<WorkoutZoneCache> {
  try {
    const cached = await AsyncStorage.getItem(ZONE_CACHE_KEY);
    if (cached) {
      return JSON.parse(cached);
    }
  } catch (error) {
    console.log('[HealthspanAggregator] Error loading zone cache:', error);
  }
  return {};
}

/**
 * Save zone cache to AsyncStorage with pruning
 */
async function saveZoneCache(cache: WorkoutZoneCache): Promise<void> {
  try {
    // Prune entries older than 180 days
    const cutoff = Date.now() - ZONE_CACHE_MAX_AGE_DAYS * MS_PER_DAY;
    const pruned: WorkoutZoneCache = {};
    for (const [id, data] of Object.entries(cache)) {
      if (data.timestamp >= cutoff) {
        pruned[id] = data;
      }
    }
    await AsyncStorage.setItem(ZONE_CACHE_KEY, JSON.stringify(pruned));
  } catch (error) {
    console.log('[HealthspanAggregator] Error saving zone cache:', error);
  }
}

/**
 * Get workout type name from HKWorkoutActivityType string
 */
function getWorkoutTypeName(workoutValue: string): string {
  // Extract type name from "HKWorkoutActivityTypeRunning" -> "Running"
  const match = workoutValue.match(/HKWorkoutActivityType(\w+)/);
  return match ? match[1] : 'Other';
}

const DIAG_PLAN_ZONES = __DEV__;

// Stage 2.2: parallel per-workout HR fetches (rollback: set to false)
const ENABLE_PARALLEL_HR = true;
const HR_CONCURRENCY = 4;

// Stage 2.3: single-window HR fetch (rollback: set to false)
const ENABLE_SINGLE_WINDOW_HR = true;

/** Run logZoneProof only in dev and limit to first workout of the day (avoids doubling HR fetches) */
const LOG_ZONE_PROOF = __DEV__ && false; // Set true only when debugging zone proofs

/** Cache-hit tolerance: HRmax within 2 bpm, RHR within 5 bpm */
const CACHE_HRMAX_TOLERANCE = 2;
const CACHE_RHR_TOLERANCE = 5;

/**
 * Log HR evidence for a workout (zone proof) - fetches HR and shows distribution.
 * Uses HRR when rhr valid, else % HRmax.
 */
async function logZoneProof(
  workout: HealthKitSample,
  hrMax: number,
  rhr: number | null
): Promise<void> {
  const startDate = new Date(workout.startDate);
  const endDate = new Date(workout.endDate);
  const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
  const workoutStartMs = startDate.getTime();
  const workoutEndMs = endDate.getTime();

  const hrSamples = await HealthKitService.getHeartRateSamplesInRange(startDate, endDate);
  if (!hrSamples || hrSamples.length < 5) {
    console.log('[PlanZoneProof] No HR data', { sampleCount: hrSamples?.length ?? 0 });
    return;
  }

  const sorted = hrSamples
    .map(s => ({
      hr: typeof s.value === 'number' ? s.value : parseFloat(String(s.value)),
      time: new Date(s.startDate).getTime()
    }))
    .filter(s => s.hr > 0 && s.hr < 250)
    .sort((a, b) => a.time - b.time);

  let z1 = 0, z23 = 0, z45 = 0, belowZ1 = 0;
  const hrValues: number[] = [];

  const getZone = (hr: number) =>
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? getZoneForHRR(hr, hrMax, rhr)
      : getZoneForHR(hr, hrMax);

  for (let i = 0; i < sorted.length; i++) {
    const sample = sorted[i];
    const nextTime = i < sorted.length - 1 ? sorted[i + 1].time : workoutEndMs;
    const durationSec = Math.min((nextTime - sample.time) / 1000, 300);
    const minutes = durationSec / 60;
    const zone = getZone(sample.hr);

    hrValues.push(sample.hr);
    if (zone === 1) z1 += minutes;
    else if (zone === 2 || zone === 3) z23 += minutes;
    else if (zone === 4 || zone === 5) z45 += minutes;
    else belowZ1 += minutes;
  }

  const z1BpmMin =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.50 * (hrMax - rhr))
      : Math.round(hrMax * 0.50);
  const z1BpmMax =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.60 * (hrMax - rhr))
      : Math.round(hrMax * 0.60);
  const z2BpmMin =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.60 * (hrMax - rhr))
      : Math.round(hrMax * 0.60);
  const z2BpmMax =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.70 * (hrMax - rhr))
      : Math.round(hrMax * 0.70);
  const z3BpmMin =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.70 * (hrMax - rhr))
      : Math.round(hrMax * 0.70);
  const z3BpmMax =
    rhr != null && rhr > 0 && hrMax - rhr > 0
      ? Math.round(rhr + 0.80 * (hrMax - rhr))
      : Math.round(hrMax * 0.80);

  const minHr = Math.min(...hrValues);
  const maxHr = Math.max(...hrValues);
  const sortedHr = [...hrValues].sort((a, b) => a - b);
  const medianHr = sortedHr[Math.floor(sortedHr.length / 2)];

  console.log('[PlanZoneProof] Zone evidence for workout', {
    type: getWorkoutTypeName(String(workout.value || '')),
    durationMin: Math.round(durationMin * 10) / 10,
    hrMax,
    hrRange: { min: minHr, max: maxHr, median: medianHr },
    hrSampleCount: sorted.length,
    zoneBoundaries: {
      z1: `${z1BpmMin}-${z1BpmMax} bpm`,
      z2: `${z2BpmMin}-${z2BpmMax} bpm`,
      z3: `${z3BpmMin}-${z3BpmMax} bpm`,
    },
    minutesPerZone: {
      belowZ1: Math.round(belowZ1 * 10) / 10,
      z1: Math.round(z1 * 10) / 10,
      z2z3: Math.round(z23 * 10) / 10,
      z4z5: Math.round(z45 * 10) / 10,
    },
    proof: `Z2-3 = 60-80% HRmax = ${z2BpmMin}-${z3BpmMax} bpm. Your HR ranged ${minHr}-${maxHr} bpm. ${z23 >= 1 ? `${Math.round(z23 * 10) / 10} min had HR in that range.` : 'No time in Z2-3.'}`,
  });
}

/**
 * Calculate zone minutes for a single workout using real HR data or estimation.
 * Uses HRR when rhr valid, else % HRmax.
 * Returns observedPeak (credible max HR) when real HR available, for HRmax persistence.
 */
async function calculateWorkoutZones(
  workout: HealthKitSample,
  hrMax: number,
  rhr: number | null,
  cache: WorkoutZoneCache,
  priorForPeak: number,
  providedHRSamples?: HealthKitSample[] | null
): Promise<{ z1: number; z23: number; z45: number; estimated: boolean; observedPeak: number | null; hrSampleCount: number }> {
  const workoutId = (workout as any).uuid || `${workout.startDate}_${workout.value}`;
  const cached = cache[workoutId];

  if (cached) {
    if (cached.estimated) return { ...cached, observedPeak: null, hrSampleCount: 0 };
    const cHrMax = cached.hrMaxUsed;
    const cRhr = cached.rhrUsed;
    if (cHrMax != null && Math.abs(hrMax - cHrMax) > CACHE_HRMAX_TOLERANCE) {
      // hrMax changed, skip cache
    } else if (rhr === null && (cRhr === null || cRhr === undefined)) {
      if (DIAG_PLAN_ZONES) console.log('[PlanZoneDiagnostic] Cache hit', { workoutId });
      return { ...cached, observedPeak: null, hrSampleCount: 0 };
    } else if (rhr != null && cRhr != null && Math.abs(rhr - cRhr) <= CACHE_RHR_TOLERANCE) {
      if (DIAG_PLAN_ZONES) console.log('[PlanZoneDiagnostic] Cache hit', { workoutId });
      return { ...cached, observedPeak: null, hrSampleCount: 0 };
    }
  }
  
  const startDate = new Date(workout.startDate);
  const endDate = new Date(workout.endDate);
  const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
  const workoutStartMs = startDate.getTime();
  const workoutEndMs = endDate.getTime();
  
  // Try to get real HR data for this workout (or use pre-sliced samples from single-window fetch)
  const hrSamples =
    providedHRSamples ??
    (await HealthKitService.getHeartRateSamplesInRange(startDate, endDate));

  if (hrSamples && hrSamples.length >= 5) {
    // Use real HR data with pointer walk algorithm
    let z1 = 0, z23 = 0, z45 = 0;
    
    // Sort samples by time
    const sorted = hrSamples
      .map(s => ({
        hr: typeof s.value === 'number' ? s.value : parseFloat(String(s.value)),
        time: new Date(s.startDate).getTime()
      }))
      .filter(s => s.hr > 0 && s.hr < 250)
      .sort((a, b) => a.time - b.time);
    
    const getZone = (hr: number) =>
      rhr != null && rhr > 0 && hrMax - rhr > 0
        ? getZoneForHRR(hr, hrMax, rhr)
        : getZoneForHR(hr, hrMax);

    // Calculate duration in each zone
    for (let i = 0; i < sorted.length; i++) {
      const sample = sorted[i];
      const nextTime = i < sorted.length - 1
        ? sorted[i + 1].time
        : endDate.getTime();
      const durationSec = Math.min((nextTime - sample.time) / 1000, 300); // Cap at 5 min

      const zone = getZone(sample.hr);
      const minutes = durationSec / 60;
      
      if (zone === 1) z1 += minutes;
      else if (zone === 2 || zone === 3) z23 += minutes;
      else if (zone === 4 || zone === 5) z45 += minutes;
    }
    
    const computedTotalMin = z1 + z23 + z45;
    if (DIAG_PLAN_ZONES && sorted.length > 0) {
      const firstMs = sorted[0].time;
      const lastMs = sorted[sorted.length - 1].time;
      const hrStartBefore = firstMs < workoutStartMs ? (workoutStartMs - firstMs) / 60000 : 0;
      const hrEndAfter = lastMs > workoutEndMs ? (lastMs - workoutEndMs) / 60000 : 0;
      console.log('[PlanZoneDiagnostic] HR zones', {
        workoutDurationMin: Math.round(durationMin * 10) / 10,
        hrSampleCount: sorted.length,
        firstSampleBeforeWorkoutMin: Math.round(hrStartBefore * 10) / 10,
        lastSampleAfterWorkoutMin: Math.round(hrEndAfter * 10) / 10,
        computedZ1Z23Z45Min: Math.round(computedTotalMin * 10) / 10,
        z1: Math.round(z1 * 10) / 10,
        z23: Math.round(z23 * 10) / 10,
        z45: Math.round(z45 * 10) / 10,
        overcount: computedTotalMin > durationMin ? Math.round((computedTotalMin - durationMin) * 10) / 10 : 0,
      });
    }
    
    const workoutSamples: WorkoutHRSample[] = sorted.map((s, i) => {
      const nextTime = i < sorted.length - 1 ? sorted[i + 1].time : workoutEndMs;
      return {
        hr: s.hr,
        durationSec: Math.min((nextTime - s.time) / 1000, 300),
      };
    });
    const observedPeak = extractObservedPeak(workoutSamples, priorForPeak);

    const result = { z1, z23, z45, estimated: false, observedPeak, hrSampleCount: sorted.length };
    cache[workoutId] = {
      ...result,
      timestamp: Date.now(),
      rhrUsed: rhr,
      hrMaxUsed: hrMax,
    };
    return result;
  }
  
  // Fallback: estimate from workout type
  const typeName = getWorkoutTypeName(String(workout.value || ''));
  const ratios = ZONE_ESTIMATION_RATIOS[typeName] || ZONE_ESTIMATION_RATIOS['Other'];

  // Guard: durationMin can be NaN if timestamps are invalid; clamp to 0 to prevent NaN propagation.
  const safeDuration = Number.isFinite(durationMin) ? durationMin : 0;
  const result = {
    z1: safeDuration * ratios.z1Ratio,
    z23: safeDuration * ratios.z23Ratio,
    z45: safeDuration * ratios.z45Ratio,
    estimated: true,
    observedPeak: null as number | null,
    hrSampleCount: 0,
  };

  if (DIAG_PLAN_ZONES) {
    console.log('[PlanZoneDiagnostic] Estimated zones', {
      type: typeName,
      durationMin: Math.round(durationMin * 10) / 10,
      z1: Math.round(result.z1 * 10) / 10,
      z23: Math.round(result.z23 * 10) / 10,
      z45: Math.round(result.z45 * 10) / 10,
    });
  }

  cache[workoutId] = { ...result, timestamp: Date.now() };
  return result;
}

/**
 * Get HRmax for zone calculations (read-only).
 * Manual override → stored → age prior. No fetch, no write.
 * Healthspan uses this; Plan uses it and may update stored via updateHRmaxFromWorkoutPeaks.
 */
async function getHRmaxForZones(age: number): Promise<number> {
  const manual = await getHRmaxManualOverride();
  if (manual != null) return manual;

  const stored = await loadStoredHRmax();
  if (stored) return stored.hrMax;

  return getHRmaxPrior(age);
}

/**
 * Update persisted HRmax from observed workout peaks (Plan only, single owner).
 * Called after processing workouts; peaks come from per-workout HR during zone calc.
 */
async function updateHRmaxFromWorkoutPeaks(
  age: number,
  observedPeaks: number[],
  peakWorkoutId: string | undefined
): Promise<void> {
  const manual = await getHRmaxManualOverride();
  if (manual != null) return; // Manual override: never auto-update

  const agePrior = getHRmaxPrior(age);
  const stored = await loadStoredHRmax();
  const prior = stored?.hrMax ?? agePrior;

  const validPeaks = observedPeaks.filter((p) => p >= 0.85 * prior && p >= 100 && p <= 250);
  if (validPeaks.length === 0) {
    if (stored) {
      const { hrMax, shouldSave } = await applyDownwardEWMA(stored.hrMax, agePrior);
      if (shouldSave) await saveStoredHRmax({ ...stored, hrMax, peakBpm: hrMax });
    }
    return;
  }

  const best = Math.max(...validPeaks);
  if (stored == null || best > stored.hrMax) {
    const data: StoredHRmax = {
      hrMax: Math.round(best),
      peakBpm: Math.round(best),
      peakDate: getLocalDateString(new Date()),
      workoutId: peakWorkoutId,
    };
    await saveStoredHRmax(data);
  } else if (stored) {
    const { hrMax, shouldSave } = await applyDownwardEWMA(stored.hrMax, agePrior);
    if (shouldSave) await saveStoredHRmax({ ...stored, hrMax, peakBpm: hrMax });
  }
}

/**
 * Aggregate workout zone minutes for Majestic Age (Healthspan).
 * Uses 28-day window, read-only HRmax (Plan owns persistence). Same HRR/zone logic.
 */
async function aggregateWorkoutZones(age: number): Promise<WorkoutZoneData> {
  const options = createDateRange(180); // HealthKit fetch 180d; we aggregate 30d/180d from it
  const day180Ago = new Date(Date.now() - 180 * MS_PER_DAY);
  const now = new Date();

  const workouts = await promisifySamples(HealthKitService.getWorkoutSamples.bind(HealthKitService), options);

  if (workouts.length === 0) {
    return {
      hrz1MinPerWeek_30d: null,
      hrz2to3MinPerWeek_30d: null,
      hrz1MinPerWeek_180d: null,
      hrz2to3MinPerWeek_180d: null,
      hrz1to3MinPerWeek_30d: null,
      hrz4to5MinPerWeek_30d: null,
      hrz1to3MinPerWeek_180d: null,
      hrz4to5MinPerWeek_180d: null,
      strengthMinPerWeek_30d: null,
      strengthMinPerWeek_180d: null,
      validWorkouts_30d: 0,
      validWorkouts_180d: 0,
      estimatedZones: true,
    };
  }

  const hrMax = await getHRmaxForZones(age); // Read-only; Plan owns persistence

  const rhrByDate = await buildRHRByDateMap(day180Ago, now);
  const cache = await loadZoneCache();

  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const seenWorkoutKey = new Set<string>();

  // Accumulators
  let z1_30d = 0, z23_30d = 0, z45_30d = 0, strength_30d = 0;
  let z1_180d = 0, z23_180d = 0, z45_180d = 0, strength_180d = 0;
  let count_30d = 0, count_180d = 0;
  let anyEstimated = false;

  for (const workout of workouts) {
    const startDate = new Date(workout.startDate);
    const endDate = new Date(workout.endDate);
    const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

    if (durationMin < 5 || durationMin > 300) continue;

    const workoutType = String(workout.value || '');
    const dedupKey = `${workout.startDate}_${workout.endDate}_${workoutType}`;
    if (seenWorkoutKey.has(dedupKey)) continue;
    seenWorkoutKey.add(dedupKey);
    const isStrength = STRENGTH_WORKOUT_TYPES.some(t => 
      workoutType.includes(t.replace('HKWorkoutActivityType', ''))
    );

    // In 180d window
    if (startDate >= day180Ago) {
      count_180d++;
      
      if (isStrength) {
        strength_180d += durationMin;
        if (startDate >= day30Ago) {
          count_30d++;
          strength_30d += durationMin;
        }
      } else {
        const rhr = getRHRForWorkout(rhrByDate, startDate);
        const zones = await calculateWorkoutZones(workout, hrMax, rhr, cache, hrMax);
        if (zones.estimated) anyEstimated = true;
        
        z1_180d += zones.z1;
        z23_180d += zones.z23;
        z45_180d += zones.z45;
        
        if (startDate >= day30Ago) {
          count_30d++;
          z1_30d += zones.z1;
          z23_30d += zones.z23;
          z45_30d += zones.z45;
        }
      }
    }
  }

  // Save updated cache
  await saveZoneCache(cache);

  // Convert to weekly average
  const weeksIn30d = 30 / 7;
  const weeksIn180d = 180 / 7;

  const hasEnough30d = count_30d >= MIN_WORKOUTS;
  const hasEnough180d = count_180d >= MIN_WORKOUTS;

  return {
    // Split zone fields
    hrz1MinPerWeek_30d: hasEnough30d ? z1_30d / weeksIn30d : null,
    hrz2to3MinPerWeek_30d: hasEnough30d ? z23_30d / weeksIn30d : null,
    hrz1MinPerWeek_180d: hasEnough180d ? z1_180d / weeksIn180d : null,
    hrz2to3MinPerWeek_180d: hasEnough180d ? z23_180d / weeksIn180d : null,
    // Legacy combined fields (sum of z1 + z23)
    hrz1to3MinPerWeek_30d: hasEnough30d ? (z1_30d + z23_30d) / weeksIn30d : null,
    hrz4to5MinPerWeek_30d: hasEnough30d ? z45_30d / weeksIn30d : null,
    hrz1to3MinPerWeek_180d: hasEnough180d ? (z1_180d + z23_180d) / weeksIn180d : null,
    hrz4to5MinPerWeek_180d: hasEnough180d ? z45_180d / weeksIn180d : null,
    strengthMinPerWeek_30d: hasEnough30d ? strength_30d / weeksIn30d : null,
    strengthMinPerWeek_180d: hasEnough180d ? strength_180d / weeksIn180d : null,
    validWorkouts_30d: count_30d,
    validWorkouts_180d: count_180d,
    estimatedZones: anyEstimated,
  };
}

/** Per-workout summary for Physical Effort tile UI — exported so downstream files can use it. */
export interface WorkoutSummary {
  id: string;
  type: string;         // HKWorkoutActivityType string
  startDate: string;    // ISO string
  endDate: string;      // ISO string
  durationMin: number;  // float — round only at display time
  isStrength: boolean;
  dateStr: string;      // YYYY-MM-DD in local time — same format as todayStr in aggregator
  // Field names match CompletedMinutes exactly.
  // Strength: { zone1:0, zones2to3:0, zones4to5:0, strength:durationMin }
  // Cardio:   { zone1:x, zones2to3:y, zones4to5:z, strength:0 }
  // Mutually exclusive — no workout contributes to both.
  minutes: { zone1: number; zones2to3: number; zones4to5: number; strength: number };
  estimated: boolean;   // true when zones were estimated, not from real HR
}

/** Map a PerWorkoutZoneResult to a WorkoutSummary for downstream consumption. */
function toWorkoutSummary(r: PerWorkoutZoneResult): WorkoutSummary {
  return {
    id: r.workoutId,
    type: r.workoutType,
    startDate: r.startDate instanceof Date ? r.startDate.toISOString() : String(r.startDate),
    endDate: r.endDate instanceof Date ? r.endDate.toISOString() : String(r.endDate),
    durationMin: r.durationMin,
    isStrength: r.isStrength,
    dateStr: r.dateStr,
    // Mutually exclusive: strength workouts get strength=durationMin, zones=0
    minutes: r.isStrength
      ? { zone1: 0, zones2to3: 0, zones4to5: 0, strength: r.durationMin }
      : { zone1: r.zoneMins.z1, zones2to3: r.zoneMins.z23, zones4to5: r.zoneMins.z45, strength: 0 },
    estimated: r.estimated,
  };
}

/** Plan zone data: today, this week, last week, 4-week average */
export interface PlanZoneData {
  todayCompleted: CompletedMinutes;
  thisWeekCompleted: CompletedMinutes;
  lastWeekCompleted: CompletedMinutes;
  fourWeekAverage: CompletedMinutes | null; // null when <7 days of data
  workouts?: WorkoutSummary[]; // optional — stripped before AsyncStorage caching; absent on cache hits
}

/** Per-workout result from worker phase (Stage 2.2); reducer aggregates these. */
interface PerWorkoutZoneResult {
  workoutId: string;
  workout: HealthKitSample;
  workoutType: string;
  startDate: Date;
  endDate: Date;
  dateStr: string;
  weekKey: string;
  durationMin: number;
  isStrength: boolean;
  strengthMinutes: number;
  zoneMins: { z1: number; z23: number; z45: number };
  estimated: boolean;
  observedPeak: number | null;
  hrSampleCount: number;
}

/** Run async worker over items with max concurrency; preserves result order. */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function runner() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => runner())
  );
  return results;
}

/** Plan steps data: today, this week, last week, 4-week average, availability */
export interface PlanStepsData {
  stepsToday: number;
  stepsThisWeek: number;
  stepsLastWeek: number;
  stepsFourWeekAverage: number | null;
  stepsDataAvailable: boolean;
}

/** Plan cache entry for non-blocking render */
interface PlanCacheEntry {
  date: string; // YYYY-MM-DD local
  zoneData: PlanZoneData;
  stepsData: PlanStepsData;
}

/** Load last-processed metadata for invalidation checks */
async function loadLastProcessedMetadata(): Promise<{
  lastProcessedWorkoutEndTime: string | null;
  lastProcessedHRTimestamp: string | null;
  lastProcessedHRCount: number | null;
}> {
  const [workout, hrTs, hrCount] = await Promise.all([
    AsyncStorage.getItem(LAST_PROCESSED_WORKOUT_KEY),
    AsyncStorage.getItem(LAST_PROCESSED_HR_TIMESTAMP_KEY),
    AsyncStorage.getItem(LAST_PROCESSED_HR_COUNT_KEY),
  ]);
  let count: number | null = null;
  if (hrCount != null) {
    const n = parseInt(hrCount, 10);
    if (!isNaN(n)) count = n;
  }
  return {
    lastProcessedWorkoutEndTime: workout || null,
    lastProcessedHRTimestamp: hrTs || null,
    lastProcessedHRCount: count,
  };
}

/** Save last-processed metadata after zone computation (workout-only; HR metadata removed to avoid 180-day fetch). */
async function saveLastProcessedMetadata(lastProcessedWorkoutEndTime: string): Promise<void> {
  await AsyncStorage.setItem(LAST_PROCESSED_WORKOUT_KEY, lastProcessedWorkoutEndTime);
}

/** Check if Plan cache should be invalidated (new workout only; HR check deferred - 180d fetch is too slow) */
async function shouldInvalidatePlanCache(): Promise<boolean> {
  const meta = await loadLastProcessedMetadata();
  if (meta.lastProcessedWorkoutEndTime == null) {
    return true;
  }
  const windowEnd = new Date();
  const windowStart = new Date(windowEnd.getTime() - 28 * MS_PER_DAY); // Plan needs 4 weeks
  const options: HealthKitDateRange = { startDate: windowStart.toISOString(), endDate: windowEnd.toISOString() };
  const workouts = await promisifySamples(HealthKitService.getWorkoutSamples.bind(HealthKitService), options);
  for (const w of workouts) {
    const end = (w as any).endDate ?? w.startDate;
    if (end && String(end) > meta.lastProcessedWorkoutEndTime) return true;
  }
  // HR backfill check skipped in critical path: 180d fetch blocks 20–30s. Metadata still saved for future cheaper impl.
  return false;
}

/** Day key for plan cache and background refresh policy (local date YYYY-MM-DD). Shared so cache and usePlan stay aligned. */
export function getPlanCacheDayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Load Plan cache if valid for today and not invalidated by workout/HR. */
export async function loadPlanCache(options?: { runId?: string; skipInvalidation?: boolean }): Promise<{ zoneData: PlanZoneData; stepsData: PlanStepsData } | null> {
  const runId = options?.runId;
  console.log('[PlanCache] loadPlanCache called');
  const key = getPlanCacheDayKey();
  try {
    const raw = await AsyncStorage.getItem(PLAN_CACHE_KEY);
    if (!raw) {
      const keyStable = key === lastPlanCacheKeyRef;
      lastPlanCacheKeyRef = key;
      console.log('[PlanZoneDiagnostic:CACHE]', runId, 'MISS', { key, keyStable });
      return null;
    }
    const entry = JSON.parse(raw) as PlanCacheEntry;
    if (entry?.date !== key || !entry.zoneData || !entry.stepsData) {
      const keyStable = key === lastPlanCacheKeyRef;
      lastPlanCacheKeyRef = key;
      console.log('[PlanZoneDiagnostic:CACHE]', runId, 'MISS', { key, keyStable });
      return null;
    }
    if (!options?.skipInvalidation) {
      console.log('[PlanCache] checking invalidation...');
      if (await shouldInvalidatePlanCache()) {
        const keyStable = key === lastPlanCacheKeyRef;
        lastPlanCacheKeyRef = key;
        console.log('[PlanZoneDiagnostic:CACHE]', runId, 'MISS', { key, keyStable });
        return null;
      }
    }
    const keyStable = key === lastPlanCacheKeyRef;
    lastPlanCacheKeyRef = key;
    console.log('[PlanZoneDiagnostic:CACHE]', runId, 'HIT', { key, keyStable });
    return entry;
  } catch (e) {
    console.log('[PlanCache] MISS: error', e);
    const keyStable = key === lastPlanCacheKeyRef;
    lastPlanCacheKeyRef = key;
    console.log('[PlanZoneDiagnostic:CACHE]', runId, 'MISS', { key, keyStable });
  }
  return null;
}

/** Save Plan cache for today. Workouts are stripped — they are never persisted to AsyncStorage. */
export async function savePlanCache(zoneData: PlanZoneData, stepsData: PlanStepsData): Promise<void> {
  try {
    const today = getPlanCacheDayKey();
    // Strip workouts before serializing: they are large and rebuilt on next live aggregation.
    const { workouts: _w, ...cacheableZoneData } = zoneData;
    const entry: PlanCacheEntry = { date: today, zoneData: cacheableZoneData, stepsData };
    await AsyncStorage.setItem(PLAN_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // ignore
  }
}

/**
 * JS entrypoint for background Plan refresh (native calls this when BG task runs).
 * Reads age from AsyncStorage, aggregates zones + steps, saves cache. No UI state.
 */
export async function runPlanAggregationBackground(): Promise<void> {
  const raw = await AsyncStorage.getItem(PLAN_LAST_KNOWN_AGE_KEY);
  const age = raw != null ? Math.max(1, Math.min(120, Number(raw))) : 35;
  const zones = await aggregatePlanZoneData(age);
  const steps = await aggregatePlanStepsData();
  await savePlanCache(zones, steps);
}

/**
 * Build RHR-by-date map from RHR samples.
 * Uses getLocalDateString for consistency. Daily mean per date.
 */
async function buildRHRByDateMap(
  windowStart: Date,
  windowEnd: Date
): Promise<Map<string, number>> {
  const options: HealthKitDateRange = {
    startDate: windowStart.toISOString(),
    endDate: windowEnd.toISOString(),
  };

  const samples = await new Promise<HealthKitSample[]>((resolve) => {
    HealthKitService.getRestingHeartRateSamples(options, (error, results) => {
      resolve(error || !results ? [] : results);
    });
  });

  const byDate = new Map<string, number[]>();
  for (const s of samples) {
    const dateKey = getLocalDateString(new Date(s.startDate));
    const val = typeof s.value === 'number' ? s.value : parseFloat(String(s.value));
    if (val >= 30 && val <= 120 && !isNaN(val)) {
      if (!byDate.has(dateKey)) byDate.set(dateKey, []);
      byDate.get(dateKey)!.push(val);
    }
  }

  const result = new Map<string, number>();
  byDate.forEach((vals, dateKey) => {
    result.set(dateKey, mean(vals));
  });
  return result;
}

/**
 * Look up RHR for a workout date: exact match, or nearest prior within 7 days.
 */
function getRHRForWorkout(rhrByDate: Map<string, number>, workoutDate: Date): number | null {
  const targetStr = getLocalDateString(workoutDate);
  if (rhrByDate.has(targetStr)) return rhrByDate.get(targetStr)!;

  let best: { date: string; rhr: number } | null = null;
  const targetTime = workoutDate.getTime();

  for (const [dateStr, rhr] of rhrByDate) {
    const d = new Date(dateStr + 'T12:00:00');
    if (d.getTime() <= targetTime) {
      const daysBack = (targetTime - d.getTime()) / MS_PER_DAY;
      if (daysBack <= 7) {
        if (!best || dateStr > best.date) best = { date: dateStr, rhr };
      }
    }
  }
  return best?.rhr ?? null;
}

/**
 * Get local date string YYYY-MM-DD (spec: "current calendar day in user's local time")
 */
function getLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Get start of week (Monday 00:00 local)
 */
function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - daysSinceMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Binary search: first index where arr[i] >= target (Stage 2.3) */
function lowerBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Binary search: first index where arr[i] > target (Stage 2.3) */
function upperBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Slice HR samples to workout window (Stage 2.3 single-window fetch) */
function getWorkoutHRSamples(
  startDate: Date,
  endDate: Date,
  hrSamples: HealthKitSample[],
  hrTimes: number[]
): HealthKitSample[] {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const startIdx = lowerBound(hrTimes, startMs);
  const endIdx = upperBound(hrTimes, endMs);
  return hrSamples.slice(startIdx, endIdx);
}

/**
 * Aggregate step data for Plan screen: today, this week, last week, 4-week average.
 * Uses 180-day cache with backfill detection (Progressive Loading Plan Phase 4).
 */
export async function aggregatePlanStepsData(): Promise<PlanStepsData> {
  const now = new Date();
  const thisWeekStart = getWeekStart(now);
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const fourWeeksAgo = new Date(now.getTime() - 28 * MS_PER_DAY);
  const todayStr = getLocalDateString(now);
  const thisWeekEnd = new Date(thisWeekStart.getTime() + 7 * MS_PER_DAY);

  // Use plan-specific 30-day cache with backfill check
  const day30Ago = new Date(now.getTime() - STEPS_CACHE_DAYS_PLAN * MS_PER_DAY);
  const byDate = await getPlanStepsByDateWithBackfillCheck(day30Ago, now);

  if (byDate.size === 0) {
    return {
      stepsToday: 0,
      stepsThisWeek: 0,
      stepsLastWeek: 0,
      stepsFourWeekAverage: null,
      stepsDataAvailable: false,
    };
  }

  let stepsToday = 0;
  let stepsThisWeek = 0;
  let stepsLastWeek = 0;
  const week2Start = new Date(lastWeekStart);
  week2Start.setDate(week2Start.getDate() - 7);
  const week3Start = new Date(lastWeekStart);
  week3Start.setDate(week3Start.getDate() - 14);
  const weeklyTotals: number[] = [0, 0, 0, 0];

  byDate.forEach((steps, dateKey) => {
    const d = new Date(dateKey + 'T12:00:00');

    if (dateKey === todayStr) stepsToday += steps;
    if (d >= thisWeekStart && d < thisWeekEnd) {
      stepsThisWeek += steps;
      weeklyTotals[0] += steps;
    } else if (d >= lastWeekStart && d < thisWeekStart) {
      stepsLastWeek += steps;
      weeklyTotals[1] += steps;
    } else if (d >= week2Start && d < lastWeekStart) {
      weeklyTotals[2] += steps;
    } else if (d >= week3Start && d < week2Start) {
      weeklyTotals[3] += steps;
    }
  });

  const validCount = weeklyTotals.filter(w => w > 0).length;
  const stepsFourWeekAverage =
    validCount >= 1
      ? Math.round(weeklyTotals.reduce((a, b) => a + b, 0) / validCount)
      : null;

  return {
    stepsToday,
    stepsThisWeek,
    stepsLastWeek,
    stepsFourWeekAverage: stepsFourWeekAverage !== null ? Math.round(stepsFourWeekAverage) : null,
    stepsDataAvailable: true,
  };
}

/**
 * Aggregate zone data for Plan screen: today, this week, last week, 4-week average.
 * Week boundaries: Monday → Sunday (local time).
 */
export async function aggregatePlanZoneData(
  chronoAgeYears: number,
  runId?: string,
  runSeq?: number
): Promise<PlanZoneData> {
  const startTime = Date.now();
  activeRunCounter++;
  console.log('[PlanZoneDiagnostic:RUN]', 'START', { runId, runSeq, activeRuns: activeRunCounter });

  const now = new Date();
  const thisWeekStart = getWeekStart(now);
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const fourWeeksAgo = new Date(now.getTime() - 28 * MS_PER_DAY);

  const options: HealthKitDateRange = {
    startDate: fourWeeksAgo.toISOString(),
    endDate: now.toISOString(),
  };

  const workouts = await promisifySamples(HealthKitService.getWorkoutSamples.bind(HealthKitService), options);
  const hrMax = await getHRmaxForZones(chronoAgeYears);
  const rhrByDate = await buildRHRByDateMap(fourWeeksAgo, now);
  const cache = await loadZoneCache();

  console.log('[PlanZoneDiagnostic:AGG]', { runId, runSeq, totalWorkouts: workouts.length, processedWorkouts: 0 });

  const zero: CompletedMinutes = { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 };
  const todayCompleted = { ...zero };
  const thisWeekCompleted = { ...zero };
  const lastWeekCompleted = { ...zero };
  const weeklyMap = new Map<string, CompletedMinutes>();

  const todayStr = getLocalDateString(now);
  const thisWeekEnd = new Date(thisWeekStart.getTime() + 7 * MS_PER_DAY);

  if (DIAG_PLAN_ZONES) {
    console.log('[PlanZoneDiagnostic] aggregatePlanZoneData', {
      todayStr,
      totalWorkouts: workouts.length,
      hrMax,
    });
  }

  const priorForPeak = hrMax;
  const observedPeaks: { peak: number; workoutId: string }[] = [];

  // Deduplicate: same workout can appear with different UUIDs (e.g. synced from Watch + iPhone)
  const seenWorkoutKey = new Set<string>();
  const isCredibleForHRmax = (t: string) =>
    CREDIBLE_WORKOUT_TYPES.some((c) => t.includes(c.replace('HKWorkoutActivityType', '')));

  /** Filtered item passed to worker (or sequential); no aggregation here. */
  type PlanWorkoutItem = {
    workout: HealthKitSample;
    startDate: Date;
    endDate: Date;
    dateStr: string;
    weekKey: string;
    durationMin: number;
    isStrength: boolean;
    workoutId: string;
    workoutType: string;
    rhr: number | null;
  };

  const workoutsToProcess: PlanWorkoutItem[] = [];
  for (const workout of workouts) {
    const startDate = new Date(workout.startDate);
    const endDate = new Date(workout.endDate);
    const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

    if (durationMin < 5 || durationMin > 300) continue;

    const workoutType = String(workout.value || '');
    const isStrength = STRENGTH_WORKOUT_TYPES.some(t =>
      workoutType.includes(t.replace('HKWorkoutActivityType', ''))
    );

    const dedupKey = `${workout.startDate}_${workout.endDate}_${workoutType}`;
    if (seenWorkoutKey.has(dedupKey)) continue;
    seenWorkoutKey.add(dedupKey);

    const dateStr = getLocalDateString(startDate);
    const weekStart = getWeekStart(startDate);
    const weekKey = getLocalDateString(weekStart);
    const workoutId = (workout as any).uuid || `${workout.startDate}_${workout.value}`;
    const rhr = getRHRForWorkout(rhrByDate, startDate);

    if (DIAG_PLAN_ZONES && dateStr === todayStr) {
      console.log('[PlanZoneDiagnostic] Today workout', {
        workoutId: String(workoutId).slice(0, 50),
        startDate: workout.startDate,
        endDate: workout.endDate,
        durationMin: Math.round(durationMin * 10) / 10,
        type: workoutType,
        isStrength,
      });
    }

    workoutsToProcess.push({
      workout,
      startDate,
      endDate,
      dateStr,
      weekKey,
      durationMin,
      isStrength,
      workoutId,
      workoutType,
      rhr,
    });
  }

  // Stage 2.3: single-window HR fetch (one query instead of N)
  let hrSamples: HealthKitSample[] = [];
  let hrTimes: number[] = [];
  if (ENABLE_SINGLE_WINDOW_HR) {
    const raw = await HealthKitService.getHeartRateSamplesInRange(fourWeeksAgo, now);
    hrSamples = raw ?? [];
    hrSamples.sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
    hrTimes = hrSamples.map((s) => new Date(s.startDate).getTime());
  }

  function buildPerWorkoutResult(
    item: PlanWorkoutItem,
    zones: { z1: number; z23: number; z45: number; estimated: boolean; observedPeak: number | null; hrSampleCount: number }
  ): PerWorkoutZoneResult {
    return {
      workoutId: item.workoutId,
      workout: item.workout,
      workoutType: item.workoutType,
      startDate: item.startDate,
      endDate: item.endDate,
      dateStr: item.dateStr,
      weekKey: item.weekKey,
      durationMin: item.durationMin,
      isStrength: item.isStrength,
      strengthMinutes: item.isStrength ? item.durationMin : 0,
      zoneMins: { z1: zones.z1, z23: zones.z23, z45: zones.z45 },
      estimated: zones.estimated,
      observedPeak: zones.observedPeak ?? null,
      hrSampleCount: zones.hrSampleCount ?? 0,
    };
  }

  let completed = 0;
  const parallelResults = (): Promise<PerWorkoutZoneResult[]> =>
    mapWithConcurrency(
      workoutsToProcess,
      HR_CONCURRENCY,
      async (item, _idx) => {
        const samples = ENABLE_SINGLE_WINDOW_HR
          ? getWorkoutHRSamples(item.startDate, item.endDate, hrSamples, hrTimes)
          : undefined;
        const zones = await calculateWorkoutZones(item.workout, hrMax, item.rhr, cache, priorForPeak, samples);
        completed++;
        console.log('[PlanZoneDiagnostic:ZONE]', {
          runId,
          runSeq,
          completed,
          workoutId: String(item.workoutId).slice(0, 50),
          hrSampleCount: zones.hrSampleCount ?? 0,
        });
        return buildPerWorkoutResult(item, zones);
      }
    );

  const sequentialFallback = async (): Promise<PerWorkoutZoneResult[]> => {
    const results: PerWorkoutZoneResult[] = [];
    for (const item of workoutsToProcess) {
      const samples = ENABLE_SINGLE_WINDOW_HR
        ? getWorkoutHRSamples(item.startDate, item.endDate, hrSamples, hrTimes)
        : undefined;
      const zones = await calculateWorkoutZones(item.workout, hrMax, item.rhr, cache, priorForPeak, samples);
      completed++;
      console.log('[PlanZoneDiagnostic:ZONE]', {
        runId,
        runSeq,
        completed,
        workoutId: String(item.workoutId).slice(0, 50),
        hrSampleCount: zones.hrSampleCount ?? 0,
      });
      results.push(buildPerWorkoutResult(item, zones));
    }
    return results;
  };

  const producePhaseStart = Date.now();
  console.log('[PlanZoneDiagnostic:PRODUCE]', {
    runId,
    runSeq,
    mode: ENABLE_PARALLEL_HR ? 'PARALLEL' : 'SEQUENTIAL',
    concurrency: ENABLE_PARALLEL_HR ? HR_CONCURRENCY : 1,
    workoutCount: workoutsToProcess.length,
  });
  const perWorkoutResults = ENABLE_PARALLEL_HR
    ? await parallelResults()
    : await sequentialFallback();
  const producePhaseMs = Date.now() - producePhaseStart;
  console.log('[PlanZoneDiagnostic:PRODUCE]', 'DONE', { runId, runSeq, producePhaseMs, resultCount: perWorkoutResults.length });

  const processedWorkouts = perWorkoutResults.length;

  // Single reducer: same aggregation logic for both parallel and sequential
  const startMs = (d: Date) => (d instanceof Date ? d : new Date(d)).getTime();
  const thisWeekStartMs = startMs(thisWeekStart);
  const thisWeekEndMs = startMs(thisWeekEnd);
  const lastWeekStartMs = startMs(lastWeekStart);
  const fourWeeksAgoMs = startMs(fourWeeksAgo);

  for (const result of perWorkoutResults) {
    const { dateStr, weekKey, durationMin, isStrength, zoneMins, estimated, observedPeak, workout, workoutType } = result;
    const startDate = result.startDate instanceof Date ? result.startDate : new Date(result.startDate);
    const t = startDate.getTime();

    if (!estimated && observedPeak != null && isCredibleForHRmax(workoutType)) {
      observedPeaks.push({ peak: observedPeak, workoutId: result.workoutId });
    }

    if (DIAG_PLAN_ZONES && dateStr === todayStr) {
      console.log('[PlanZoneDiagnostic] Today workout zones', {
        durationMin: Math.round(durationMin * 10) / 10,
        z1: Math.round(zoneMins.z1 * 10) / 10,
        z23: Math.round(zoneMins.z23 * 10) / 10,
        z45: Math.round(zoneMins.z45 * 10) / 10,
        estimated,
      });
      if (LOG_ZONE_PROOF && !estimated) {
        logZoneProof(workout, hrMax, getRHRForWorkout(rhrByDate, startDate)).catch(() => {});
      }
    }

    // Invariant: a workout contributes to either strength OR cardio zones, never both.
    // Prevents effort-minute double-counting across all derived metrics.
    if (isStrength) {
      if (dateStr === todayStr) todayCompleted.strength += durationMin;
      if (t >= thisWeekStartMs && t < thisWeekEndMs) thisWeekCompleted.strength += durationMin;
      if (t >= lastWeekStartMs && t < thisWeekStartMs) lastWeekCompleted.strength += durationMin;
    } else {
      if (dateStr === todayStr) {
        todayCompleted.zone1 += zoneMins.z1;
        todayCompleted.zones2to3 += zoneMins.z23;
        todayCompleted.zones4to5 += zoneMins.z45;
      }
      if (t >= thisWeekStartMs && t < thisWeekEndMs) {
        thisWeekCompleted.zone1 += zoneMins.z1;
        thisWeekCompleted.zones2to3 += zoneMins.z23;
        thisWeekCompleted.zones4to5 += zoneMins.z45;
      }
      if (t >= lastWeekStartMs && t < thisWeekStartMs) {
        lastWeekCompleted.zone1 += zoneMins.z1;
        lastWeekCompleted.zones2to3 += zoneMins.z23;
        lastWeekCompleted.zones4to5 += zoneMins.z45;
      }
    }

    // weeklyMap — same invariant applies (affects fourWeekAverage baseline)
    if (t >= fourWeeksAgoMs) {
      let wk = weeklyMap.get(weekKey);
      if (!wk) {
        wk = { ...zero };
        weeklyMap.set(weekKey, wk);
      }
      if (isStrength) {
        wk.strength += durationMin;
      } else {
        wk.zone1 += zoneMins.z1;
        wk.zones2to3 += zoneMins.z23;
        wk.zones4to5 += zoneMins.z45;
      }
    }
  }

  await saveZoneCache(cache);
  const peaks = observedPeaks.map((p) => p.peak);
  const best = peaks.length > 0 ? observedPeaks.reduce((a, b) => (b.peak > a.peak ? b : a)) : null;
  await updateHRmaxFromWorkoutPeaks(chronoAgeYears, peaks, best?.workoutId);

  // Save last-processed metadata for invalidation (Progressive Loading Plan Phase 3)
  const maxWorkoutEnd =
    workouts.reduce((max, w) => {
      const end = (w as any).endDate ?? w.startDate;
      return end && (!max || String(end) > max) ? String(end) : max;
    }, '') || now.toISOString();
  await saveLastProcessedMetadata(maxWorkoutEnd);

  if (DIAG_PLAN_ZONES) {
    const totalToday = todayCompleted.zone1 + todayCompleted.zones2to3 + todayCompleted.zones4to5 + todayCompleted.strength;
    console.log('[PlanZoneDiagnostic] todayCompleted summary', {
      zone1: Math.round(todayCompleted.zone1 * 10) / 10,
      zones2to3: Math.round(todayCompleted.zones2to3 * 10) / 10,
      zones4to5: Math.round(todayCompleted.zones4to5 * 10) / 10,
      strength: Math.round(todayCompleted.strength * 10) / 10,
      totalCardioMin: Math.round((todayCompleted.zone1 + todayCompleted.zones2to3 + todayCompleted.zones4to5) * 10) / 10,
      totalMin: Math.round(totalToday * 10) / 10,
    });
  }

  const weeklyTotals = Array.from(weeklyMap.values());
  const fourWeekAverage: CompletedMinutes | null =
    weeklyTotals.length >= 1
      ? {
          zone1: mean(weeklyTotals.map(w => w.zone1)),
          zones2to3: mean(weeklyTotals.map(w => w.zones2to3)),
          zones4to5: mean(weeklyTotals.map(w => w.zones4to5)),
          strength: mean(weeklyTotals.map(w => w.strength)),
        }
      : null;

  console.log('[PlanZoneDiagnostic:AGG]', 'COMPLETE', { runId, runSeq, processedWorkouts });
  activeRunCounter--;
  console.log('[PlanZoneDiagnostic:RUN]', 'END', { runId, runSeq, activeRuns: activeRunCounter, durationMs: Date.now() - startTime });

  return {
    todayCompleted,
    thisWeekCompleted,
    lastWeekCompleted,
    fourWeekAverage,
    workouts: perWorkoutResults.map(toWorkoutSummary),
  };
}

/**
 * Aggregate VO2 max data
 */
async function aggregateVO2Max(): Promise<VO2Data> {
  try {
    const samples = await HealthKitService.getVO2MaxSamples(180);

    if (!samples || samples.length === 0) {
      return {
        vo2Max_30d: null,
        vo2Max_180d: null,
        sampleCount_30d: 0,
        sampleCount_180d: 0,
      };
    }

    const now = new Date();
    const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);

    const samples30d = samples.filter(s => new Date(s.startDate) >= day30Ago);

    // Use most recent valid sample for each window
    const getLatestValid = (samples: HealthKitSample[]): number | null => {
      const sorted = [...samples].sort((a, b) =>
        new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
      );
      for (const s of sorted) {
        const val = typeof s.value === 'number' ? s.value : parseFloat(String(s.value));
        if (val >= 10 && val <= 80) {
          return val;
        }
      }
      return null;
    };

    return {
      vo2Max_30d: getLatestValid(samples30d),
      vo2Max_180d: getLatestValid(samples),
      sampleCount_30d: samples30d.length,
      sampleCount_180d: samples.length,
    };
  } catch (error) {
    console.log('[HealthspanAggregator] VO2 max error:', error);
    return {
      vo2Max_30d: null,
      vo2Max_180d: null,
      sampleCount_30d: 0,
      sampleCount_180d: 0,
    };
  }
}

/**
 * Aggregate resting heart rate
 */
async function aggregateRHR(): Promise<RHRData> {
  const options = createDateRange(180);

  return new Promise((resolve) => {
    HealthKitService.getRestingHeartRateSamples(options, (error, samples) => {
      if (error || !samples || samples.length === 0) {
        resolve({
          rhr_30d: null,
          rhr_180d: null,
          validDays_30d: 0,
          validDays_180d: 0,
        });
        return;
      }

      // Group by date and take daily average
      const byDate = groupByDate(samples);
      const dailyRhr: { date: string; rhr: number }[] = [];

      byDate.forEach((daySamples, date) => {
        const values = daySamples
          .map(s => typeof s.value === 'number' ? s.value : parseFloat(String(s.value)))
          .filter(v => v >= 30 && v <= 120);

        if (values.length > 0) {
          dailyRhr.push({ date, rhr: mean(values) });
        }
      });

      const now = new Date();
      const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
      const day30Key = day30Ago.toISOString().split('T')[0];

      const rhr30d = dailyRhr.filter(d => d.date >= day30Key).map(d => d.rhr);
      const rhr180d = dailyRhr.map(d => d.rhr);

      resolve({
        rhr_30d: rhr30d.length >= 14 ? mean(rhr30d) : null,
        rhr_180d: rhr180d.length >= 60 ? mean(rhr180d) : null,
        validDays_30d: rhr30d.length,
        validDays_180d: rhr180d.length,
      });
    });
  });
}

/**
 * Aggregate body composition (LBM%)
 */
async function aggregateBodyComp(): Promise<BodyCompData> {
  const options = createDateRange(180);

  // Try to get lean body mass first
  const lbmSamples = await new Promise<HealthKitSample[]>((resolve) => {
    HealthKitService.getLeanBodyMassSamples(options, (error, samples) => {
      resolve(error ? [] : samples);
    });
  });

  // Try to get body fat percentage as fallback
  const bfSamples = await new Promise<HealthKitSample[]>((resolve) => {
    HealthKitService.getBodyFatPercentageSamples(options, (error, samples) => {
      resolve(error ? [] : samples);
    });
  });

  // Get weight for LBM calculation
  const weight = await HealthKitService.getWeight();

  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);

  // Calculate LBM% from available data
  const calculateLbmPct = (lbmSamples: HealthKitSample[], bfSamples: HealthKitSample[], weight: number, after: Date): number | null => {
    // Option 1: Direct LBM available
    const lbm = lbmSamples
      .filter(s => new Date(s.startDate) >= after)
      .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())[0];

    if (lbm && weight > 0) {
      const lbmKg = typeof lbm.value === 'number' ? lbm.value : parseFloat(String(lbm.value));
      if (lbmKg > 0 && lbmKg <= weight) {
        return (lbmKg / weight) * 100;
      }
    }

    // Option 2: Derive from body fat percentage
    const bf = bfSamples
      .filter(s => new Date(s.startDate) >= after)
      .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())[0];

    if (bf) {
      const bfPct = typeof bf.value === 'number' ? bf.value : parseFloat(String(bf.value));
      if (bfPct >= 0 && bfPct <= 100) {
        return 100 - bfPct;
      }
    }

    return null;
  };

  return {
    lbmPct_30d: calculateLbmPct(lbmSamples, bfSamples, weight, day30Ago),
    lbmPct_180d: calculateLbmPct(lbmSamples, bfSamples, weight, new Date(now.getTime() - 180 * MS_PER_DAY)),
  };
}

// ============================================================================
// MAIN AGGREGATION FUNCTION
// ============================================================================

/**
 * Aggregate all HealthKit data into HealthspanInputs.
 */
export async function aggregateHealthspanInputs(
  chronoAgeYears: number,
  sex: Sex
): Promise<AggregatorResult> {
  console.log('[HealthspanAggregator] Starting data aggregation...');

  // Fetch all data in parallel
  const [
    sleepDuration,
    sleepConsistency,
    steps,
    workoutZones,
    vo2,
    rhr,
    bodyComp,
  ] = await Promise.all([
    aggregateSleepDuration(),
    aggregateSleepConsistencyData(),
    aggregateSteps(),
    aggregateWorkoutZones(chronoAgeYears),
    aggregateVO2Max(),
    aggregateRHR(),
    aggregateBodyComp(),
  ]);

  console.log('[HealthspanAggregator] Data aggregation complete');

  // Build inputs
  const inputs: HealthspanInputs = {
    chronoAgeYears,
    sex,

    // 180d window
    sleepHours_180d: sleepDuration.avgHours_180d ?? undefined,
    sleepConsistencyPct_180d: sleepConsistency.pct_180d ?? undefined,
    stepsPerDay_180d: steps.avgSteps_180d ?? undefined,
    // Split zone fields (new)
    hrz1MinPerWeek_180d: workoutZones.hrz1MinPerWeek_180d ?? undefined,
    hrz2to3MinPerWeek_180d: workoutZones.hrz2to3MinPerWeek_180d ?? undefined,
    // Legacy combined field (for backward compat - 0 is valid, don't use || undefined)
    hrz1to3MinPerWeek_180d: workoutZones.hrz1MinPerWeek_180d != null || workoutZones.hrz2to3MinPerWeek_180d != null
      ? (workoutZones.hrz1MinPerWeek_180d ?? 0) + (workoutZones.hrz2to3MinPerWeek_180d ?? 0)
      : workoutZones.hrz1to3MinPerWeek_180d ?? undefined,
    hrz4to5MinPerWeek_180d: workoutZones.hrz4to5MinPerWeek_180d ?? undefined,
    strengthMinPerWeek_180d: workoutZones.strengthMinPerWeek_180d ?? undefined,
    vo2Max_180d: vo2.vo2Max_180d ?? undefined,
    rhrBpm_180d: rhr.rhr_180d ?? undefined,
    lbmPct_180d: bodyComp.lbmPct_180d ?? undefined,

    // 30d window
    sleepHours_30d: sleepDuration.avgHours_30d ?? undefined,
    sleepConsistencyPct_30d: sleepConsistency.pct_30d ?? undefined,
    stepsPerDay_30d: steps.avgSteps_30d ?? undefined,
    // Split zone fields (new)
    hrz1MinPerWeek_30d: workoutZones.hrz1MinPerWeek_30d ?? undefined,
    hrz2to3MinPerWeek_30d: workoutZones.hrz2to3MinPerWeek_30d ?? undefined,
    // Legacy combined field (for backward compat)
    hrz1to3MinPerWeek_30d: workoutZones.hrz1MinPerWeek_30d != null || workoutZones.hrz2to3MinPerWeek_30d != null
      ? (workoutZones.hrz1MinPerWeek_30d ?? 0) + (workoutZones.hrz2to3MinPerWeek_30d ?? 0)
      : workoutZones.hrz1to3MinPerWeek_30d ?? undefined,
    hrz4to5MinPerWeek_30d: workoutZones.hrz4to5MinPerWeek_30d ?? undefined,
    strengthMinPerWeek_30d: workoutZones.strengthMinPerWeek_30d ?? undefined,
    vo2Max_30d: vo2.vo2Max_30d ?? undefined,
    rhrBpm_30d: rhr.rhr_30d ?? undefined,
    lbmPct_30d: bodyComp.lbmPct_30d ?? undefined,
  };

  // Calculate based-on days
  const basedOnDays = {
    age: Math.max(
      sleepDuration.validNights_180d,
      steps.validDays_180d,
      workoutZones.validWorkouts_180d,
      rhr.validDays_180d
    ),
    pace: Math.max(
      sleepDuration.validNights_30d,
      steps.validDays_30d,
      workoutZones.validWorkouts_30d,
      rhr.validDays_30d
    ),
  };

  // Quality flags
  const qualityFlags = {
    insufficientSleep: sleepDuration.validNights_30d < MIN_SLEEP_NIGHTS,
    missingWorkouts: workoutZones.validWorkouts_30d < MIN_WORKOUTS,
    sparseVo2: vo2.sampleCount_180d < 2,
    missingBodyComp: bodyComp.lbmPct_180d === null,
  };

  return {
    inputs,
    basedOnDays,
    estimatedZones: workoutZones.estimatedZones,
    qualityFlags,
  };
}


