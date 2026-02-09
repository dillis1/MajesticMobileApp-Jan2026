/**
 * Healthspan v1.2 Data Aggregator
 * 
 * Converts raw HealthKit samples into 30-day and 180-day aggregates
 * consumed by HealthspanInputs.
 */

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
  calculateZoneMinutes,
  getHealthspanZoneInputs,
  getZoneForHR,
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

// AsyncStorage key for zone cache
const ZONE_CACHE_KEY = 'healthspan_workout_zones_v1';
const ZONE_CACHE_MAX_AGE_DAYS = 180;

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

// Cache structure for workout zone results
interface WorkoutZoneCache {
  [workoutId: string]: {
    z1: number;
    z23: number;
    z45: number;
    estimated: boolean;
    timestamp: number;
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

/**
 * Aggregate daily steps
 */
async function aggregateSteps(): Promise<StepsData> {
  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const day180Ago = new Date(now.getTime() - 180 * MS_PER_DAY);

  // Get step samples for 180 days
  const samples = await HealthKitService.getStepSamples(day180Ago, now);

  if (!samples || samples.length === 0) {
    return {
      avgSteps_30d: null,
      avgSteps_180d: null,
      validDays_30d: 0,
      validDays_180d: 0,
    };
  }

  // Group by date
  const byDate = new Map<string, number>();
  for (const sample of samples) {
    const dateStr = sample.start || sample.startDate;
    if (!dateStr) continue;
    const date = dateStr.split('T')[0];
    const steps = sample.quantity ?? sample.value ?? 0;
    byDate.set(date, (byDate.get(date) || 0) + steps);
  }

  // Filter to windows
  const day30Key = day30Ago.toISOString().split('T')[0];
  const day180Key = day180Ago.toISOString().split('T')[0];

  const steps30d: number[] = [];
  const steps180d: number[] = [];

  byDate.forEach((steps, date) => {
    if (date >= day180Key) {
      steps180d.push(steps);
    }
    if (date >= day30Key) {
      steps30d.push(steps);
    }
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

/**
 * Calculate zone minutes for a single workout using real HR data or estimation
 */
async function calculateWorkoutZones(
  workout: HealthKitSample,
  hrMax: number,
  cache: WorkoutZoneCache
): Promise<{ z1: number; z23: number; z45: number; estimated: boolean }> {
  const workoutId = (workout as any).uuid || `${workout.startDate}_${workout.value}`;
  
  // Check cache first
  if (cache[workoutId]) {
    return cache[workoutId];
  }
  
  const startDate = new Date(workout.startDate);
  const endDate = new Date(workout.endDate);
  const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
  
  // Try to get real HR data for this workout
  const hrSamples = await HealthKitService.getHeartRateSamplesInRange(startDate, endDate);
  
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
    
    // Calculate duration in each zone
    for (let i = 0; i < sorted.length; i++) {
      const sample = sorted[i];
      const nextTime = i < sorted.length - 1 
        ? sorted[i + 1].time 
        : endDate.getTime();
      const durationSec = Math.min((nextTime - sample.time) / 1000, 300); // Cap at 5 min
      
      const zone = getZoneForHR(sample.hr, hrMax);
      const minutes = durationSec / 60;
      
      if (zone === 1) z1 += minutes;
      else if (zone === 2 || zone === 3) z23 += minutes;
      else if (zone === 4 || zone === 5) z45 += minutes;
    }
    
    const result = { z1, z23, z45, estimated: false };
    cache[workoutId] = { ...result, timestamp: Date.now() };
    return result;
  }
  
  // Fallback: estimate from workout type
  const typeName = getWorkoutTypeName(String(workout.value || ''));
  const ratios = ZONE_ESTIMATION_RATIOS[typeName] || ZONE_ESTIMATION_RATIOS['Other'];
  
  const result = {
    z1: durationMin * ratios.z1Ratio,
    z23: durationMin * ratios.z23Ratio,
    z45: durationMin * ratios.z45Ratio,
    estimated: true
  };
  
  cache[workoutId] = { ...result, timestamp: Date.now() };
  return result;
}

/**
 * Aggregate workout zone minutes with real HR data and caching
 */
async function aggregateWorkoutZones(age: number): Promise<WorkoutZoneData> {
  const options = createDateRange(180);

  // Get workouts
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

  // Estimate HRmax
  const hrMaxEstimate = estimateHRmax(age, [], null);
  const hrMax = hrMaxEstimate.hrMax;

  // Load cache
  const cache = await loadZoneCache();

  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const day180Ago = new Date(now.getTime() - 180 * MS_PER_DAY);

  // Accumulators
  let z1_30d = 0, z23_30d = 0, z45_30d = 0, strength_30d = 0;
  let z1_180d = 0, z23_180d = 0, z45_180d = 0, strength_180d = 0;
  let count_30d = 0, count_180d = 0;
  let anyEstimated = false;

  // Process each workout
  for (const workout of workouts) {
    const startDate = new Date(workout.startDate);
    const endDate = new Date(workout.endDate);
    const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

    if (durationMin < 5 || durationMin > 300) continue; // Filter unreasonable durations

    const workoutType = String(workout.value || '');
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
        // Calculate zones for this workout (uses cache + real HR data)
        const zones = await calculateWorkoutZones(workout, hrMax, cache);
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

/** Plan zone data: today, this week, last week, 4-week average */
export interface PlanZoneData {
  todayCompleted: CompletedMinutes;
  thisWeekCompleted: CompletedMinutes;
  lastWeekCompleted: CompletedMinutes;
  fourWeekAverage: CompletedMinutes | null; // null when <7 days of data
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

/**
 * Aggregate zone data for Plan screen: today, this week, last week, 4-week average.
 * Week boundaries: Monday → Sunday (local time).
 */
export async function aggregatePlanZoneData(chronoAgeYears: number): Promise<PlanZoneData> {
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
  const hrMaxEstimate = estimateHRmax(chronoAgeYears, [], null);
  const hrMax = hrMaxEstimate.hrMax;
  const cache = await loadZoneCache();

  const zero: CompletedMinutes = { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 };
  const todayCompleted = { ...zero };
  const thisWeekCompleted = { ...zero };
  const lastWeekCompleted = { ...zero };
  const weeklyMap = new Map<string, CompletedMinutes>();

  const todayStr = getLocalDateString(now);
  const thisWeekEnd = new Date(thisWeekStart.getTime() + 7 * MS_PER_DAY);

  for (const workout of workouts) {
    const startDate = new Date(workout.startDate);
    const endDate = new Date(workout.endDate);
    const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

    if (durationMin < 5 || durationMin > 300) continue;

    const workoutType = String(workout.value || '');
    const isStrength = STRENGTH_WORKOUT_TYPES.some(t =>
      workoutType.includes(t.replace('HKWorkoutActivityType', ''))
    );

    const dateStr = getLocalDateString(startDate);
    const weekStart = getWeekStart(startDate);
    const weekKey = getLocalDateString(weekStart);

    const zones = await calculateWorkoutZones(workout, hrMax, cache);

    if (isStrength) {
      if (dateStr === todayStr) todayCompleted.strength += durationMin;
      if (startDate >= thisWeekStart && startDate < thisWeekEnd) thisWeekCompleted.strength += durationMin;
      if (startDate >= lastWeekStart && startDate < thisWeekStart) lastWeekCompleted.strength += durationMin;
    }

    if (dateStr === todayStr) {
      todayCompleted.zone1 += zones.z1;
      todayCompleted.zones2to3 += zones.z23;
      todayCompleted.zones4to5 += zones.z45;
    }
    if (startDate >= thisWeekStart && startDate < thisWeekEnd) {
      thisWeekCompleted.zone1 += zones.z1;
      thisWeekCompleted.zones2to3 += zones.z23;
      thisWeekCompleted.zones4to5 += zones.z45;
    }
    if (startDate >= lastWeekStart && startDate < thisWeekStart) {
      lastWeekCompleted.zone1 += zones.z1;
      lastWeekCompleted.zones2to3 += zones.z23;
      lastWeekCompleted.zones4to5 += zones.z45;
    }

    if (startDate >= fourWeeksAgo) {
      let wk = weeklyMap.get(weekKey);
      if (!wk) {
        wk = { ...zero };
        weeklyMap.set(weekKey, wk);
      }
      if (isStrength) wk.strength += durationMin;
      wk.zone1 += zones.z1;
      wk.zones2to3 += zones.z23;
      wk.zones4to5 += zones.z45;
    }
  }

  await saveZoneCache(cache);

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

  return {
    todayCompleted,
    thisWeekCompleted,
    lastWeekCompleted,
    fourWeekAverage,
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


