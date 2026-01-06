/**
 * Healthspan v1.2 Data Aggregator
 * 
 * Converts raw HealthKit samples into 30-day and 180-day aggregates
 * consumed by HealthspanInputs.
 */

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
  WorkoutHRSample,
  CREDIBLE_WORKOUT_TYPES,
} from './HRZoneService';

// ============================================================================
// TYPES
// ============================================================================

export interface AggregatorResult {
  inputs: HealthspanInputs;
  basedOnDays: { age: number; pace: number };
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
  hrz1to3MinPerWeek_30d: number | null;
  hrz4to5MinPerWeek_30d: number | null;
  hrz1to3MinPerWeek_180d: number | null;
  hrz4to5MinPerWeek_180d: number | null;
  strengthMinPerWeek_30d: number | null;
  strengthMinPerWeek_180d: number | null;
  validWorkouts_30d: number;
  validWorkouts_180d: number;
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
const MIN_WORKOUT_DAYS = 7;

// Strength training workout types
const STRENGTH_WORKOUT_TYPES = [
  'HKWorkoutActivityTypeFunctionalStrengthTraining',
  'HKWorkoutActivityTypeTraditionalStrengthTraining',
  'HKWorkoutActivityTypeCoreTraining',
  'HKWorkoutActivityTypeFlexibility',
  'HKWorkoutActivityTypePilates',
  'HKWorkoutActivityTypeYoga',
];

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
 * Aggregate workout zone minutes
 */
async function aggregateWorkoutZones(age: number): Promise<WorkoutZoneData> {
  const options = createDateRange(180);

  // Get workouts
  const workouts = await promisifySamples(HealthKitService.getWorkoutSamples.bind(HealthKitService), options);

  if (workouts.length === 0) {
    return {
      hrz1to3MinPerWeek_30d: null,
      hrz4to5MinPerWeek_30d: null,
      hrz1to3MinPerWeek_180d: null,
      hrz4to5MinPerWeek_180d: null,
      strengthMinPerWeek_30d: null,
      strengthMinPerWeek_180d: null,
      validWorkouts_30d: 0,
      validWorkouts_180d: 0,
    };
  }

  // Estimate HRmax using WHOOP-faithful methodology
  // For now, use age-based prior (full implementation would collect HR samples from workouts)
  const hrMaxEstimate = estimateHRmax(age, [], null);
  const hrMax = hrMaxEstimate.hrMax;

  // Collect HR samples from workouts (simplified - would need actual HR data)
  // For now, estimate zone distribution from workout types

  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * MS_PER_DAY);
  const day180Ago = new Date(now.getTime() - 180 * MS_PER_DAY);

  let zone1to3_30d = 0;
  let zone4to5_30d = 0;
  let strength_30d = 0;
  let zone1to3_180d = 0;
  let zone4to5_180d = 0;
  let strength_180d = 0;
  let count_30d = 0;
  let count_180d = 0;

  for (const workout of workouts) {
    const startDate = new Date(workout.startDate);
    const endDate = new Date(workout.endDate);
    const durationMin = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

    if (durationMin < 5 || durationMin > 300) continue; // Filter unreasonable durations

    const workoutType = String(workout.value || '');
    const isStrength = STRENGTH_WORKOUT_TYPES.some(t => workoutType.includes(t.replace('HKWorkoutActivityType', '')));
    const isVigorous = CREDIBLE_WORKOUT_TYPES.some(t => workoutType.includes(t.replace('HKWorkoutActivityType', '')));

    // In 180d window
    if (startDate >= day180Ago) {
      count_180d++;
      if (isStrength) {
        strength_180d += durationMin;
      } else if (isVigorous) {
        // Estimate 30% in Z4-5, 70% in Z1-3 for vigorous workouts
        zone4to5_180d += durationMin * 0.3;
        zone1to3_180d += durationMin * 0.7;
      } else {
        // Low intensity - all in Z1-3
        zone1to3_180d += durationMin;
      }

      // In 30d window
      if (startDate >= day30Ago) {
        count_30d++;
        if (isStrength) {
          strength_30d += durationMin;
        } else if (isVigorous) {
          zone4to5_30d += durationMin * 0.3;
          zone1to3_30d += durationMin * 0.7;
        } else {
          zone1to3_30d += durationMin;
        }
      }
    }
  }

  // Convert to weekly average
  const weeksIn30d = 30 / 7;
  const weeksIn180d = 180 / 7;

  return {
    hrz1to3MinPerWeek_30d: count_30d >= MIN_WORKOUT_DAYS ? zone1to3_30d / weeksIn30d : null,
    hrz4to5MinPerWeek_30d: count_30d >= MIN_WORKOUT_DAYS ? zone4to5_30d / weeksIn30d : null,
    hrz1to3MinPerWeek_180d: count_180d >= MIN_WORKOUT_DAYS ? zone1to3_180d / weeksIn180d : null,
    hrz4to5MinPerWeek_180d: count_180d >= MIN_WORKOUT_DAYS ? zone4to5_180d / weeksIn180d : null,
    strengthMinPerWeek_30d: count_30d >= MIN_WORKOUT_DAYS ? strength_30d / weeksIn30d : null,
    strengthMinPerWeek_180d: count_180d >= MIN_WORKOUT_DAYS ? strength_180d / weeksIn180d : null,
    validWorkouts_30d: count_30d,
    validWorkouts_180d: count_180d,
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
    hrz1to3MinPerWeek_180d: workoutZones.hrz1to3MinPerWeek_180d ?? undefined,
    hrz4to5MinPerWeek_180d: workoutZones.hrz4to5MinPerWeek_180d ?? undefined,
    strengthMinPerWeek_180d: workoutZones.strengthMinPerWeek_180d ?? undefined,
    vo2Max_180d: vo2.vo2Max_180d ?? undefined,
    rhrBpm_180d: rhr.rhr_180d ?? undefined,
    lbmPct_180d: bodyComp.lbmPct_180d ?? undefined,

    // 30d window
    sleepHours_30d: sleepDuration.avgHours_30d ?? undefined,
    sleepConsistencyPct_30d: sleepConsistency.pct_30d ?? undefined,
    stepsPerDay_30d: steps.avgSteps_30d ?? undefined,
    hrz1to3MinPerWeek_30d: workoutZones.hrz1to3MinPerWeek_30d ?? undefined,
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
    missingWorkouts: workoutZones.validWorkouts_30d < MIN_WORKOUT_DAYS,
    sparseVo2: vo2.sampleCount_180d < 2,
    missingBodyComp: bodyComp.lbmPct_180d === null,
  };

  return {
    inputs,
    basedOnDays,
    qualityFlags,
  };
}


