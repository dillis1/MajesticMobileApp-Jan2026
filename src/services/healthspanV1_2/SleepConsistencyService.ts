/**
 * Healthspan v1.2 Sleep Consistency Service
 * 
 * WHOOP-faithful sleep consistency calculation using circular statistics
 * on bed/wake times.
 */

import { clamp } from './utils';

// ============================================================================
// CONSTANTS
// ============================================================================

const MINUTES_PER_DAY = 1440;

/**
 * Calibration constant: variability (minutes) at which score = 70%.
 * ~45 minutes variability = 70% consistency (tunable)
 */
const V70 = 45;

// ============================================================================
// TYPES
// ============================================================================

export interface SleepTimingData {
  date: string;
  bedtimeMinutes: number;   // Minutes from midnight (0-1439), circular
  wakeTimeMinutes: number;  // Minutes from midnight (0-1439), circular
}

export interface SleepConsistencyResult {
  sleepConsistencyPct_30d: number | null;
  sleepConsistencyPct_180d: number | null;
  validDays_30d: number;
  validDays_180d: number;
}

// ============================================================================
// CIRCULAR STATISTICS
// ============================================================================

/**
 * Circular distance between two times (handles midnight wraparound).
 * E.g., 11pm vs 1am = 2 hours, not 22 hours.
 */
export function circularDiff(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, MINUTES_PER_DAY - diff);
}

/**
 * Circular mean of time values (handles midnight wraparound).
 * Uses vector averaging in angular space.
 */
export function circularMean(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  // Convert to radians (0-1440 minutes → 0-2π)
  const radians = values.map(v => (v / MINUTES_PER_DAY) * 2 * Math.PI);

  // Average of unit vectors
  const sumSin = radians.reduce((sum, r) => sum + Math.sin(r), 0);
  const sumCos = radians.reduce((sum, r) => sum + Math.cos(r), 0);

  // Angle of resultant vector
  const meanAngle = Math.atan2(sumSin / values.length, sumCos / values.length);

  // Convert back to minutes (handle negative angles)
  let meanMinutes = (meanAngle / (2 * Math.PI)) * MINUTES_PER_DAY;
  if (meanMinutes < 0) {
    meanMinutes += MINUTES_PER_DAY;
  }

  return meanMinutes;
}

// ============================================================================
// VARIABILITY CALCULATION
// ============================================================================

/**
 * Calculate combined variability of bed/wake times using MAD (Mean Absolute Deviation).
 * Returns variability in minutes.
 */
export function calculateVariability(timings: SleepTimingData[]): number {
  if (timings.length < 2) {
    return 0;
  }

  const bedtimes = timings.map(t => t.bedtimeMinutes);
  const wakeTimes = timings.map(t => t.wakeTimeMinutes);

  // Circular means
  const meanBed = circularMean(bedtimes);
  const meanWake = circularMean(wakeTimes);

  // Mean Absolute Deviation (MAD) from circular mean
  const madBed = bedtimes.reduce((sum, b) => sum + circularDiff(b, meanBed), 0) / bedtimes.length;
  const madWake = wakeTimes.reduce((sum, w) => sum + circularDiff(w, meanWake), 0) / wakeTimes.length;

  // Combined variability (Euclidean norm)
  const V = Math.sqrt(madBed * madBed + madWake * madWake);

  return V;
}

// ============================================================================
// CONSISTENCY SCORE
// ============================================================================

/**
 * Map variability (minutes) to WHOOP-style 0-100 consistency score.
 * Uses exponential decay: At V=0: score=100, at V=V70: score=70, at V=∞: score→0
 */
export function variabilityToConsistencyPct(V: number): number {
  // Exponential decay: 100 * exp(-ln(100/70) * (V / V70))
  const k = Math.log(100 / 70); // ≈ 0.357
  const score = 100 * Math.exp(-k * (V / V70));

  return clamp(score, 0, 100);
}

/**
 * Calculate sleep consistency for the most recent 4 nights.
 * Returns null if insufficient data.
 */
export function calculate4NightConsistency(timings: SleepTimingData[]): number | null {
  // Require at least 4 nights
  if (timings.length < 4) {
    return null;
  }

  // Use most recent 4 nights
  const recent4 = timings.slice(-4);

  const V = calculateVariability(recent4);
  return variabilityToConsistencyPct(V);
}

// ============================================================================
// WINDOW AGGREGATION
// ============================================================================

/**
 * Aggregate sleep consistency for 30-day and 180-day windows.
 * Returns mean of daily 4-night rolling scores.
 */
export function aggregateSleepConsistency(
  allTimings: SleepTimingData[]  // Sorted by date, oldest first
): SleepConsistencyResult {
  const now = new Date();
  const day30Ago = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const day180Ago = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

  // Calculate daily 4-night rolling scores
  const dailyScores: { date: Date; score: number }[] = [];

  for (let i = 3; i < allTimings.length; i++) {
    const window = allTimings.slice(i - 3, i + 1); // 4 nights ending at i
    const score = calculate4NightConsistency(window);
    if (score !== null) {
      dailyScores.push({
        date: new Date(allTimings[i].date),
        score,
      });
    }
  }

  // Filter and average for each window
  const scores30d = dailyScores.filter(s => s.date >= day30Ago).map(s => s.score);
  const scores180d = dailyScores.filter(s => s.date >= day180Ago).map(s => s.score);

  return {
    // Require minimum data for meaningful average
    sleepConsistencyPct_30d: scores30d.length >= 14
      ? scores30d.reduce((a, b) => a + b, 0) / scores30d.length
      : null,
    sleepConsistencyPct_180d: scores180d.length >= 60
      ? scores180d.reduce((a, b) => a + b, 0) / scores180d.length
      : null,
    validDays_30d: scores30d.length,
    validDays_180d: scores180d.length,
  };
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Convert a Date object to minutes from midnight.
 */
export function dateToMinutesFromMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Parse sleep analysis data into SleepTimingData format.
 */
export function parseSleepAnalysis(
  sleepRecords: Array<{
    startDate: string | Date;
    endDate: string | Date;
  }>
): SleepTimingData[] {
  return sleepRecords.map(record => {
    const startDate = new Date(record.startDate);
    const endDate = new Date(record.endDate);

    return {
      date: startDate.toISOString().split('T')[0],
      bedtimeMinutes: dateToMinutesFromMidnight(startDate),
      wakeTimeMinutes: dateToMinutesFromMidnight(endDate),
    };
  });
}


