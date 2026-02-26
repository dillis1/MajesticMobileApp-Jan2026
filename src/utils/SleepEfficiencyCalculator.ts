/**
 * Centralized Sleep Efficiency Calculation Utility
 * 
 * All services should use this function to ensure consistent sleep efficiency
 * calculations across the app (Health Stability Monitor, Majestic Age, etc.)
 */

import { DebugFlagsService } from '../services/DebugFlagsService';

export interface SleepSample {
  startDate: string | Date;
  endDate: string | Date;
  value: string | number;
}

/**
 * Compact diagnostic payload computed synchronously when the
 * 'sleep_duration_trace' debug flag is active AND the session looks suspicious
 * (naiveTotal > windowSpan * 1.25 OR naiveTotal > 14h).
 *
 * All async side-effects (rate limiting, event emission) are handled by
 * SleepTraceReporter.reportIfNeeded() in the async caller — not here.
 */
export interface SleepTracePayload {
  naiveTotalHours: number;
  unionTotalHours: number;
  windowSpanHours: number;
  sampleCount: number;
  asleepSleep: number;
  coreSleep: number;
  deepSleep: number;
  remSleep: number;
  hasAsleepSamples: boolean;
  hasStageSamples: boolean;
  stageSourceBreakdown: Record<string, { count: number; durationH: number }>;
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
  // Populated only when 'sleep_duration_trace' flag is active and session is suspicious.
  // Passed to SleepTraceReporter.reportIfNeeded() by the async caller.
  tracePayload?: SleepTracePayload | null;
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

  // Calculate time in bed as the span from earliest start to latest end.
  // Use a loop instead of Math.min/max spread to avoid argument-length limits
  // with large sample arrays.
  let windowStartMs = Infinity;
  let windowEndMs = -Infinity;
  for (const s of sortedSamples) {
    const st = new Date(s.startDate).getTime();
    const en = new Date(s.endDate).getTime();
    if (!Number.isFinite(st) || !Number.isFinite(en) || en <= st) continue;
    if (st < windowStartMs) windowStartMs = st;
    if (en > windowEndMs) windowEndMs = en;
  }
  const earliestStart = new Date(windowStartMs === Infinity ? 0 : windowStartMs);
  const latestEnd = new Date(windowEndMs === -Infinity ? 0 : windowEndMs);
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

  const roundedCoreSleep = Math.round(coreSleep * 60) / 60;
  const roundedAsleepSleep = Math.round(asleepSleep * 60) / 60;
  const roundedDeepSleep = Math.round(deepSleep * 60) / 60;
  const roundedRemSleep = Math.round(remSleep * 60) / 60;

  // ── Debug trace payload (sync, no async, no AsyncStorage) ──────────────────
  // Gate 1: flag must be explicitly enabled in Supabase for this user.
  // Gate 2: session must be suspicious (inflation indicator).
  // If both pass, compute the payload and return it for SleepTraceReporter to
  // handle asynchronously in the caller.
  const flagOn = DebugFlagsService.getFlag('sleep_duration_trace');
  const windowSpanHours = timeInBedHours;
  const naiveTotalHours = totalSleep;
  const isSuspicious = naiveTotalHours > windowSpanHours * 1.25 || naiveTotalHours > 14;

  let tracePayload: SleepTracePayload | null = null;
  if (flagOn && isSuspicious) {
    // Union of all sleep intervals (stages 1=ASLEEP, 3=CORE, 4=DEEP, 5=REM).
    // Union duration < naiveTotalHours ⟹ overlapping samples (double-counting).
    const sleepIntervals = sortedSamples
      .filter(s => { const v = normalizeSleepValue(s.value); return v === 1 || v === 3 || v === 4 || v === 5; })
      .map(s => ({ start: new Date(s.startDate).getTime(), end: new Date(s.endDate).getTime() }))
      .filter(iv => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start)
      .sort((a, b) => a.start - b.start);

    let unionMs = 0;
    let curStart = -1;
    let curEnd = -1;
    for (const iv of sleepIntervals) {
      if (curStart === -1) {
        curStart = iv.start;
        curEnd = iv.end;
      } else if (iv.start <= curEnd) {
        if (iv.end > curEnd) curEnd = iv.end;
      } else {
        unionMs += curEnd - curStart;
        curStart = iv.start;
        curEnd = iv.end;
      }
    }
    if (curStart !== -1) unionMs += curEnd - curStart;
    const unionTotalHours = unionMs / 3600000;

    // Stage × source breakdown.
    // Key format: STAGE|bundleId[|productType] — stable, sortable, compact.
    // Accumulate raw durations; round at assignment for compact payload.
    const STAGE_LABELS: Record<number, string> = {
      0: 'INBED', 1: 'ASLEEP', 2: 'AWAKE', 3: 'CORE', 4: 'DEEP', 5: 'REM',
    };
    const stageSourceBreakdown: Record<string, { count: number; durationH: number }> = {};

    for (const s of sortedSamples) {
      const v = normalizeSleepValue(s.value);
      if (v === null) continue;
      const label = STAGE_LABELS[v] ?? String(v);
      // Cast to any to access fields that HealthKitSample carries at runtime
      // but are not in the minimal SleepSample interface.
      const bundleId =
        (s as any).sourceRevision?.source?.bundleIdentifier ??
        (s as any).source?.bundleIdentifier ??
        (s as any).sourceRevision?.bundleIdentifier ??
        (s as any).sourceName ??
        'unknown';
      const productType: string = (s as any).sourceRevision?.productType ?? '';
      const key = productType ? `${label}|${bundleId}|${productType}` : `${label}|${bundleId}`;
      const durationH = (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / 3600000;
      if (!stageSourceBreakdown[key]) {
        stageSourceBreakdown[key] = { count: 0, durationH: 0 };
      }
      stageSourceBreakdown[key].count += 1;
      stageSourceBreakdown[key].durationH += durationH;
    }
    // Round accumulated durations for a compact payload
    for (const key of Object.keys(stageSourceBreakdown)) {
      stageSourceBreakdown[key].durationH = Math.round(stageSourceBreakdown[key].durationH * 100) / 100;
    }

    tracePayload = {
      naiveTotalHours: Math.round(naiveTotalHours * 100) / 100,
      unionTotalHours: Math.round(unionTotalHours * 100) / 100,
      windowSpanHours: Math.round(windowSpanHours * 100) / 100,
      sampleCount: sortedSamples.length,
      asleepSleep: roundedAsleepSleep,
      coreSleep: roundedCoreSleep,
      deepSleep: roundedDeepSleep,
      remSleep: roundedRemSleep,
      hasAsleepSamples: sortedSamples.some(s => normalizeSleepValue(s.value) === 1),
      hasStageSamples: sortedSamples.some(s => {
        const v = normalizeSleepValue(s.value);
        return v === 3 || v === 4 || v === 5;
      }),
      stageSourceBreakdown,
    };
  }

  return {
    totalSleep,
    efficiency: Math.round(efficiency * 10) / 10,
    timeInBed: Math.round(timeInBedMinutes),
    sleepOnset: formatTime(earliestStart),
    sleepWake: formatTime(latestEnd),
    coreSleep: roundedCoreSleep,
    asleepSleep: roundedAsleepSleep,
    deepSleep: roundedDeepSleep,
    remSleep: roundedRemSleep,
    awakeTime: Math.round(awakeTime * 60) / 60,
    tracePayload,
  };
}

