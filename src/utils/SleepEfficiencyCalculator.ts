/**
 * Centralized Sleep Efficiency Calculation Utility
 * 
 * All services should use this function to ensure consistent sleep efficiency
 * calculations across the app (Health Stability Monitor, Majestic Age, etc.)
 */

export interface SleepSample {
  startDate: string | Date;
  endDate: string | Date;
  value: string | number;
}

export interface SleepEfficiencyResult {
  totalSleep: number; // in hours
  efficiency: number; // percentage (0-100)
  timeInBed: number; // in minutes
  sleepOnset: string; // HH:MM:SS format
  sleepWake: string; // HH:MM:SS format
  coreSleep: number; // in hours
  asleepSleep: number; // in hours (unspecified sleep)
  deepSleep: number; // in hours
  remSleep: number; // in hours
  awakeTime: number; // in hours
}

/**
 * Normalize sleep stage value to a consistent format
 */
function normalizeSleepValue(value: number | string): number | null {
  if (typeof value === 'number') {
    return value;
  }

  const normalized = value.toString().toUpperCase();

  switch (normalized) {
    case 'INBED':
      return 0;
    case 'AWAKE':
      return 2;
    case 'CORE':
      return 3;
    case 'ASLEEP':
      return 1; // Unspecified asleep (separate from CORE)
    case 'DEEP':
      return 4;
    case 'REM':
      return 5;
    default:
      // Handle HealthKit enum values
      if (normalized.includes('INBED')) return 0;
      if (normalized.includes('AWAKE')) return 2;
      if (normalized.includes('CORE')) return 3;
      if (normalized.includes('ASLEEP')) return 1;
      if (normalized.includes('DEEP')) return 4;
      if (normalized.includes('REM')) return 5;
      return null;
  }
}

/**
 * Format time to HH:MM:SS string
 */
function formatTime(date: Date): string {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Calculate sleep efficiency from HealthKit sleep samples
 * 
 * This function:
 * 1. Calculates time in bed as the span from earliest sleep start to latest sleep end
 * 2. Aggregates all sleep stages (CORE, ASLEEP, DEEP, REM) for total sleep time
 * 3. Calculates efficiency as (total sleep / time in bed) * 100, capped at 100%
 * 
 * @param samples Array of sleep samples from HealthKit
 * @returns SleepEfficiencyResult with calculated metrics
 */
export function calculateSleepEfficiency(samples: SleepSample[]): SleepEfficiencyResult {
  // Default empty result
  const emptyResult: SleepEfficiencyResult = {
    totalSleep: 0,
    efficiency: 0,
    timeInBed: 0,
    sleepOnset: '00:00:00',
    sleepWake: '00:00:00',
    coreSleep: 0,
    asleepSleep: 0,
    deepSleep: 0,
    remSleep: 0,
    awakeTime: 0,
  };

  if (!samples || samples.length === 0) {
    return emptyResult;
  }

  // Filter valid samples
  const validSamples = samples.filter(s => s.startDate && s.endDate);
  if (validSamples.length === 0) {
    return emptyResult;
  }

  // Sort samples by start time
  const sortedSamples = validSamples.sort((a, b) => {
    const startA = new Date(a.startDate).getTime();
    const startB = new Date(b.startDate).getTime();
    return startA - startB;
  });

  // Calculate time in bed as the span from earliest start to latest end
  const startTimes = sortedSamples.map(s => new Date(s.startDate).getTime());
  const endTimes = sortedSamples.map(s => new Date(s.endDate).getTime());
  const earliestStart = new Date(Math.min(...startTimes));
  const latestEnd = new Date(Math.max(...endTimes));
  const timeInBedMinutes = (latestEnd.getTime() - earliestStart.getTime()) / (1000 * 60);
  const timeInBedHours = timeInBedMinutes / 60;

  // Aggregate sleep stages
  let coreSleep = 0;
  let asleepSleep = 0;
  let deepSleep = 0;
  let remSleep = 0;
  let awakeTime = 0;

  sortedSamples.forEach((sample: SleepSample) => {
    const start = new Date(sample.startDate);
    const end = new Date(sample.endDate);
    const duration = (end.getTime() - start.getTime()) / (1000 * 60 * 60); // Convert to hours

    const stageValue = normalizeSleepValue(sample.value);

    // Ignore unknown values
    if (stageValue === null) {
      return;
    }

    switch (stageValue) {
      case 0: // INBED
        // Don't count INBED as sleep time - timeInBed is calculated from span above
        break;
      case 1: // ASLEEP (unspecified)
        asleepSleep += duration;
        break;
      case 2: // AWAKE
        awakeTime += duration;
        break;
      case 3: // CORE
        coreSleep += duration;
        break;
      case 4: // DEEP
        deepSleep += duration;
        break;
      case 5: // REM
        remSleep += duration;
        break;
    }
  });

  // Calculate total sleep time (sum of all sleep stages)
  const totalSleep = coreSleep + asleepSleep + deepSleep + remSleep;

  // Calculate sleep efficiency: (total sleep / time in bed) * 100, capped at 100%
  const efficiency = timeInBedHours > 0 && totalSleep > 0
    ? Math.min(100, (totalSleep / timeInBedHours) * 100)
    : 0;

  return {
    totalSleep,
    efficiency: Math.round(efficiency * 10) / 10, // Round to 1 decimal place
    timeInBed: Math.round(timeInBedMinutes), // Round to nearest minute
    sleepOnset: formatTime(earliestStart),
    sleepWake: formatTime(latestEnd),
    coreSleep: Math.round(coreSleep * 60) / 60, // Round to nearest minute in hours
    asleepSleep: Math.round(asleepSleep * 60) / 60,
    deepSleep: Math.round(deepSleep * 60) / 60,
    remSleep: Math.round(remSleep * 60) / 60,
    awakeTime: Math.round(awakeTime * 60) / 60,
  };
}

