/**
 * Sleep Ingestion Service
 * 
 * Implements priority-based source selection for sleep data:
 * - Prevents double-counting across sources
 * - Selects highest-fidelity device data automatically
 * - Never mixes signals from different devices
 * 
 * Source Priority (Best → Worst):
 * 1. APPLE_WATCH
 * 2. OURA_RING
 * 3. WHOOP
 * 4. GARMIN
 * 5. FITBIT
 * 6. POLAR
 * 7. APPLE_INFERRED
 * 8. THIRD_PARTY
 * 9. MANUAL
 */

import { HealthKitSample } from './HealthKitBridge';
import { DebugFlagsService } from './DebugFlagsService';

// ============================================================================
// Type Definitions
// ============================================================================

export type SourceType =
  | 'APPLE_WATCH'
  | 'OURA_RING'
  | 'WHOOP'
  | 'GARMIN'
  | 'FITBIT'
  | 'POLAR'
  | 'APPLE_INFERRED'
  | 'THIRD_PARTY'
  | 'MANUAL';

export interface BaseSample {
  start: number;      // timestamp ms
  end: number;        // timestamp ms
  source: SourceType;
  stage?: 'INBED' | 'ASLEEP' | 'AWAKE' | 'CORE' | 'DEEP' | 'REM';
  sourceName?: string;
}

// ============================================================================
// Gap Detection Types
// ============================================================================

export type SleepCompleteness = 'complete' | 'repaired' | 'incomplete';

export interface TimelineHole {
  start: number;      // timestamp ms
  end: number;        // timestamp ms
  durationMin: number;
}

export interface GapAnalysis {
  holes: TimelineHole[];
  totalGapMinutes: number;
}

export interface IngestionResult {
  samples: HealthKitSample[];
  completeness: SleepCompleteness;
  repairedMinutes: number;
  sessionWindow?: { start: number; end: number };
  referenceMinutes?: number;
  sourceBreakdown?: Partial<Record<SourceType, number>>;
}

// ============================================================================
// Constants
// ============================================================================

export const SOURCE_PRIORITY: SourceType[] = [
  'APPLE_WATCH',
  'OURA_RING',
  'WHOOP',
  'GARMIN',
  'FITBIT',
  'POLAR',
  'APPLE_INFERRED',
  'THIRD_PARTY',
  'MANUAL',
];

const THIRD_PARTY_SLEEP_APPS = ['AutoSleep', 'Pillow', 'Sleep++', 'Sleep Cycle'];

// Coverage Recovery Constants
const SANITY_TOLERANCE_MIN = 30; // Accept if within ±30 min of reference

// ============================================================================
// Source Classification
// ============================================================================

/**
 * Classify a HealthKit sample by its source
 */
export function classifySource(sample: HealthKitSample): SourceType {
  const sourceName = sample.sourceRevision?.source?.name || 
                     (sample as any).sourceName || 
                     '';
  const name = sourceName.toLowerCase();

  // Check for hardware devices (highest priority)
  if (name.includes('apple watch') || name.includes('watch')) {
    return 'APPLE_WATCH';
  }
  if (name.includes('oura')) {
    return 'OURA_RING';
  }
  if (name.includes('whoop')) {
    return 'WHOOP';
  }
  if (name.includes('garmin')) {
    return 'GARMIN';
  }
  if (name.includes('fitbit')) {
    return 'FITBIT';
  }
  if (name.includes('polar')) {
    return 'POLAR';
  }

  // Check for inferred data
  // HealthKit sometimes returns "Health" as source name for inferred data
  const isInferred = (sample as any).isInferred === true || 
                     name === 'health' ||
                     (sample.metadata?.HKWasUserEntered === false && 
                      (!sourceName || sourceName === 'Health'));
  if (isInferred) {
    return 'APPLE_INFERRED';
  }

  // Check for third-party apps
  const isThirdParty = THIRD_PARTY_SLEEP_APPS.some(app => 
    name.includes(app.toLowerCase())
  );
  if (isThirdParty) {
    return 'THIRD_PARTY';
  }

  // Check for manual entry
  const wasEnteredByUser = (sample as any).wasEnteredByUser === true ||
                           sample.metadata?.HKWasUserEntered === true;
  if (wasEnteredByUser) {
    return 'MANUAL';
  }

  // Default to third-party for unknown sources
  return 'THIRD_PARTY';
}

// ============================================================================
// Main Ingestion Function
// ============================================================================

/**
 * Select the highest-priority source and filter samples to only that source
 * This prevents double-counting and ensures we only use one source
 */
export function selectPrioritySource(samples: HealthKitSample[]): HealthKitSample[] {
  if (!samples || samples.length === 0) {
    return [];
  }

  // Classify all samples by source
  const samplesWithSource = samples.map(sample => ({
    sample,
    source: classifySource(sample),
  }));

  // Group by source
  const grouped: Record<SourceType, HealthKitSample[]> = {} as any;
  for (const source of SOURCE_PRIORITY) {
    grouped[source] = [];
  }

  samplesWithSource.forEach(({ sample, source }) => {
    if (!grouped[source]) {
      grouped[source] = [];
    }
    grouped[source].push(sample);
  });

  // Select the first non-empty group by priority
  for (const source of SOURCE_PRIORITY) {
    const sourceSamples = grouped[source];
    if (sourceSamples && sourceSamples.length > 0) {
      return sourceSamples;
    }
  }

  // Fallback: return all samples if no classification worked
  return samples;
}

// ============================================================================
// Gap Detection Functions
// ============================================================================

const GAP_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes in ms (lowered from 60 to catch smaller gaps)

/**
 * Detect timeline holes - periods with NO samples at all.
 * This indicates Watch lost connection, not just normal wake periods.
 */
export function detectTimelineHoles(samples: HealthKitSample[]): GapAnalysis {
  if (!samples || samples.length === 0) {
    return { holes: [], totalGapMinutes: 0 };
  }

  // Sort samples by start time
  const sorted = [...samples].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  const holes: TimelineHole[] = [];
  let totalGapMinutes = 0;

  // Walk through sorted samples looking for gaps
  for (let i = 0; i < sorted.length - 1; i++) {
    const currentEnd = new Date(sorted[i].endDate).getTime();
    const nextStart = new Date(sorted[i + 1].startDate).getTime();
    const gap = nextStart - currentEnd;

    if (gap > GAP_THRESHOLD_MS) {
      const durationMin = gap / (1000 * 60);
      holes.push({
        start: currentEnd,
        end: nextStart,
        durationMin,
      });
      totalGapMinutes += durationMin;
    }
  }

  return { holes, totalGapMinutes };
}

/**
 * Merge overlapping intervals into a union.
 * Prevents double-counting when multiple samples overlap.
 */
function mergeIntervals(
  intervals: Array<{ start: number; end: number }>
): Array<{ start: number; end: number }> {
  if (intervals.length === 0) return [];

  // Sort by start time
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];

    if (current.start <= last.end) {
      // Overlapping - extend the last interval
      last.end = Math.max(last.end, current.end);
    } else {
      // Non-overlapping - add as new
      merged.push(current);
    }
  }

  return merged;
}

// ============================================================================
// Coverage Recovery Functions
// ============================================================================

/**
 * Filter samples to "last night" only.
 * Prevents multi-day data from poisoning calculations.
 * "Last night" = samples with endDate in [yesterday 6 PM, today 12 PM noon]
 */
function filterToLastNight(samples: HealthKitSample[]): HealthKitSample[] {
  if (!samples || samples.length === 0) return [];

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  // Yesterday 6 PM
  const yesterdaySixPM = new Date(today);
  yesterdaySixPM.setDate(yesterdaySixPM.getDate() - 1);
  yesterdaySixPM.setHours(18, 0, 0, 0);
  
  // Today 12 PM (noon)
  const todayNoon = new Date(today);
  todayNoon.setHours(12, 0, 0, 0);

  const filtered = samples.filter(sample => {
    const endDate = new Date(sample.endDate).getTime();
    return endDate >= yesterdaySixPM.getTime() && endDate <= todayNoon.getTime();
  });

  console.log(`[Coverage] filterToLastNight: ${samples.length} → ${filtered.length} samples`);
  return filtered;
}

/**
 * Determine the sleep session window from filtered samples.
 * Returns earliest start and latest end across all samples.
 */
function determineSleepSessionWindow(
  samples: HealthKitSample[]
): { start: number; end: number } | null {
  if (!samples || samples.length === 0) return null;

  let earliestStart = Infinity;
  let latestEnd = -Infinity;

  for (const sample of samples) {
    const start = new Date(sample.startDate).getTime();
    const end = new Date(sample.endDate).getTime();
    if (start < earliestStart) earliestStart = start;
    if (end > latestEnd) latestEnd = end;
  }

  if (earliestStart === Infinity || latestEnd === -Infinity) return null;

  return { start: earliestStart, end: latestEnd };
}

/**
 * Compute coverage in minutes using UNIONED intervals.
 * STAGE-AGNOSTIC: all stages count as "time covered".
 * Uses interval union to avoid double-counting overlapping samples.
 */
function computeCoverageMinutes(samples: HealthKitSample[]): number {
  if (!samples || samples.length === 0) return 0;

  // Extract all intervals (ignore stage type)
  const intervals = samples.map(s => ({
    start: new Date(s.startDate).getTime(),
    end: new Date(s.endDate).getTime(),
  }));

  // Merge overlapping intervals
  const merged = mergeIntervals(intervals);

  // Sum durations
  let totalMinutes = 0;
  for (const interval of merged) {
    totalMinutes += (interval.end - interval.start) / (1000 * 60);
  }

  return totalMinutes;
}

/**
 * Find intervals in the session window NOT covered by the given samples.
 */
function findUncoveredIntervals(
  sessionWindow: { start: number; end: number },
  coveredSamples: HealthKitSample[]
): Array<{ start: number; end: number }> {
  if (!coveredSamples || coveredSamples.length === 0) {
    // Entire window is uncovered
    return [{ start: sessionWindow.start, end: sessionWindow.end }];
  }

  // Get merged coverage intervals
  const intervals = coveredSamples.map(s => ({
    start: new Date(s.startDate).getTime(),
    end: new Date(s.endDate).getTime(),
  }));
  const merged = mergeIntervals(intervals);

  // Find gaps
  const uncovered: Array<{ start: number; end: number }> = [];

  // Gap before first covered interval
  if (merged[0].start > sessionWindow.start) {
    uncovered.push({ start: sessionWindow.start, end: merged[0].start });
  }

  // Gaps between covered intervals
  for (let i = 0; i < merged.length - 1; i++) {
    const gapStart = merged[i].end;
    const gapEnd = merged[i + 1].start;
    if (gapEnd > gapStart) {
      uncovered.push({ start: gapStart, end: gapEnd });
    }
  }

  // Gap after last covered interval
  if (merged[merged.length - 1].end < sessionWindow.end) {
    uncovered.push({ start: merged[merged.length - 1].end, end: sessionWindow.end });
  }

  return uncovered;
}

// Known sleep stage values that calculateSleepEfficiency recognizes
const KNOWN_SLEEP_STAGES = ['INBED', 'AWAKE', 'CORE', 'ASLEEP', 'DEEP', 'REM', '0', '1', '2', '3', '4', '5'];

/**
 * Normalize a stage value for filler samples.
 * - INBED → ASLEEP (INBED doesn't count as sleep, but we're filling sleep gaps)
 * - Unknown → ASLEEP (default to generic sleep)
 */
function normalizeStageForFiller(value: string | number): string {
  const normalized = String(value).toUpperCase();
  
  // INBED doesn't count toward sleep duration in calculateSleepEfficiency
  // Convert it to ASLEEP since we're filling gaps in actual sleep
  if (normalized === 'INBED' || normalized === '0') {
    return 'ASLEEP';
  }
  
  // AWAKE should stay AWAKE (don't count as sleep)
  if (normalized === 'AWAKE' || normalized === '2') {
    return 'AWAKE';
  }
  
  // Known sleep stages pass through
  if (KNOWN_SLEEP_STAGES.includes(normalized)) {
    return normalized;
  }
  
  // Default unknown stages to ASLEEP (generic sleep)
  console.log(`[Coverage] Unknown stage '${value}' normalized to 'ASLEEP'`);
  return 'ASLEEP';
}

/**
 * Fill gaps from a specific source's samples.
 * Returns samples trimmed to fit within uncovered intervals.
 * Unknown stage values are normalized to 'ASLEEP' to ensure they count toward sleep duration.
 */
function fillGapsFromSource(
  uncoveredIntervals: Array<{ start: number; end: number }>,
  sourceSamples: HealthKitSample[]
): { fillerSamples: HealthKitSample[]; filledMinutes: number } {
  if (uncoveredIntervals.length === 0 || sourceSamples.length === 0) {
    return { fillerSamples: [], filledMinutes: 0 };
  }

  const fillerSamples: HealthKitSample[] = [];
  let filledMinutes = 0;

  for (const gap of uncoveredIntervals) {
    // Separate actual stage samples from INBED
    const actualStageSamples: Array<{ start: number; end: number; sample: HealthKitSample }> = [];
    const inBedSamples: Array<{ start: number; end: number; sample: HealthKitSample }> = [];

    for (const sample of sourceSamples) {
      const sampleStart = new Date(sample.startDate).getTime();
      const sampleEnd = new Date(sample.endDate).getTime();

      // Check if sample overlaps with gap
      if (sampleStart < gap.end && sampleEnd > gap.start) {
        const trimmedStart = Math.max(sampleStart, gap.start);
        const trimmedEnd = Math.min(sampleEnd, gap.end);
        const stage = String(sample.value).toUpperCase();
        
        if (stage === 'INBED' || stage === '0') {
          inBedSamples.push({ start: trimmedStart, end: trimmedEnd, sample });
        } else {
          actualStageSamples.push({ start: trimmedStart, end: trimmedEnd, sample });
        }
      }
    }

    // STEP 1: Create filler samples from actual stages (preserves DEEP, REM, LIGHT)
    if (actualStageSamples.length > 0) {
      // Merge intervals to avoid double-counting overlapping samples
      const mergedStageIntervals = mergeIntervals(
        actualStageSamples.map(s => ({ start: s.start, end: s.end }))
      );
      
      // For each merged interval, find the best stage sample
      for (const interval of mergedStageIntervals) {
        // Find a stage sample that overlaps with this interval
        const matchingSample = actualStageSamples.find(
          s => s.start < interval.end && s.end > interval.start
        );
        
        if (matchingSample) {
          const normalizedValue = normalizeStageForFiller(matchingSample.sample.value);
          const durationMin = (interval.end - interval.start) / (1000 * 60);
          
          console.log(`[Coverage] Filler sample: stage='${matchingSample.sample.value}' -> '${normalizedValue}', duration=${Math.round(durationMin)} min`);
          
          fillerSamples.push({
            ...matchingSample.sample,
            value: normalizedValue,
            startDate: new Date(interval.start).toISOString(),
            endDate: new Date(interval.end).toISOString(),
          });
          filledMinutes += durationMin;
        }
      }
    }

    // STEP 2: If no actual stages, use INBED as fallback
    if (actualStageSamples.length === 0 && inBedSamples.length > 0) {
      // Merge INBED samples to avoid double-counting
      const mergedInBed = mergeIntervals(inBedSamples.map(s => ({ start: s.start, end: s.end })));
      
      for (const interval of mergedInBed) {
        const original = inBedSamples[0]?.sample;
        if (original) {
          const normalizedValue = normalizeStageForFiller(original.value);
          const durationMin = (interval.end - interval.start) / (1000 * 60);
          
          console.log(`[Coverage] Filler sample: stage='${original.value}' -> '${normalizedValue}', duration=${Math.round(durationMin)} min`);
          
          fillerSamples.push({
            ...original,
            value: normalizedValue,
            startDate: new Date(interval.start).toISOString(),
            endDate: new Date(interval.end).toISOString(),
          });
          filledMinutes += durationMin;
        }
      }
    }
  }

  return { fillerSamples, filledMinutes };
}

/**
 * Group samples by source type.
 */
function groupSamplesBySource(
  samples: HealthKitSample[]
): Map<SourceType, HealthKitSample[]> {
  const grouped = new Map<SourceType, HealthKitSample[]>();

  for (const source of SOURCE_PRIORITY) {
    grouped.set(source, []);
  }

  for (const sample of samples) {
    const source = classifySource(sample);
    const list = grouped.get(source) || [];
    list.push(sample);
    grouped.set(source, list);
  }

  return grouped;
}

/**
 * Fill detected holes using APPLE_INFERRED samples.
 * Never overwrites Watch data - only fills empty gaps.
 * Merges overlapping inferred samples to prevent double-counting.
 */
export function fillHolesWithInferred(
  holes: TimelineHole[],
  allSamples: HealthKitSample[]
): { fillerSamples: HealthKitSample[]; totalFilledMinutes: number } {
  if (holes.length === 0) {
    return { fillerSamples: [], totalFilledMinutes: 0 };
  }

  // Find all APPLE_INFERRED samples
  const inferredSamples = allSamples.filter(
    sample => classifySource(sample) === 'APPLE_INFERRED'
  );

  if (inferredSamples.length === 0) {
    return { fillerSamples: [], totalFilledMinutes: 0 };
  }

  const fillerSamples: HealthKitSample[] = [];
  let totalFilledMinutes = 0;

  for (const hole of holes) {
    // Collect trimmed intervals that fall within this hole
    const trimmedIntervals: Array<{ start: number; end: number; sample: HealthKitSample }> = [];

    for (const sample of inferredSamples) {
      const sampleStart = new Date(sample.startDate).getTime();
      const sampleEnd = new Date(sample.endDate).getTime();

      // Check if sample overlaps with hole
      if (sampleStart < hole.end && sampleEnd > hole.start) {
        // Trim sample to fit within hole boundaries
        const trimmedStart = Math.max(sampleStart, hole.start);
        const trimmedEnd = Math.min(sampleEnd, hole.end);

        trimmedIntervals.push({
          start: trimmedStart,
          end: trimmedEnd,
          sample,
        });
      }
    }

    // Merge overlapping intervals to prevent double-counting
    const mergedIntervals = mergeIntervals(
      trimmedIntervals.map(i => ({ start: i.start, end: i.end }))
    );

    // Create filler samples from merged intervals
    for (const interval of mergedIntervals) {
      // Find the original sample for metadata (use first matching)
      const originalSample = trimmedIntervals.find(
        i => i.start <= interval.start && i.end >= interval.end
      )?.sample || trimmedIntervals[0]?.sample;

      if (originalSample) {
        const fillerSample: HealthKitSample = {
          ...originalSample,
          startDate: new Date(interval.start).toISOString(),
          endDate: new Date(interval.end).toISOString(),
        };
        fillerSamples.push(fillerSample);

        const filledMinutes = (interval.end - interval.start) / (1000 * 60);
        totalFilledMinutes += filledMinutes;
      }
    }
  }

  return { fillerSamples, totalFilledMinutes };
}

// ============================================================================
// Deduplication
// ============================================================================

/**
 * Deduplicate samples by removing contained intervals of the SAME stage type.
 * Different stage types (AWAKE vs CORE vs DEEP etc.) are never deduplicated against each other.
 */
export function deduplicateSamples(samples: HealthKitSample[]): HealthKitSample[] {
  if (samples.length === 0) return [];

  // Log before counts
  const beforeCounts: Record<string, number> = {};
  samples.forEach(s => {
    const stage = String(s.value).toUpperCase();
    beforeCounts[stage] = (beforeCounts[stage] || 0) + 1;
  });
  console.log('[Dedup] Before - total:', samples.length, 'by stage:', beforeCounts);

  const sorted = [...samples].sort((a, b) => 
    new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  const result: HealthKitSample[] = [];
  
  for (const sample of sorted) {
    const sampleStart = new Date(sample.startDate).getTime();
    const sampleEnd = new Date(sample.endDate).getTime();
    const sampleStage = String(sample.value).toUpperCase();
    
    // Only deduplicate against samples of the SAME stage type
    const isContained = result.some(existing => {
      const existingStage = String(existing.value).toUpperCase();
      // Different stage types are never considered duplicates
      if (sampleStage !== existingStage) return false;
      
      const existingStart = new Date(existing.startDate).getTime();
      const existingEnd = new Date(existing.endDate).getTime();
      return sampleStart >= existingStart && sampleEnd <= existingEnd;
    });

    if (!isContained) {
      result.push(sample);
    }
  }

  // Log after counts
  const afterCounts: Record<string, number> = {};
  result.forEach(s => {
    const stage = String(s.value).toUpperCase();
    afterCounts[stage] = (afterCounts[stage] || 0) + 1;
  });
  console.log('[Dedup] After - total:', result.length, 'by stage:', afterCounts);

  return result;
}

/**
 * Main ingestion with Coverage Recovery Algorithm.
 * 
 * Algorithm:
 * 0. Anchor session (filter to "last night" only)
 * 1. Determine sleep session window
 * 2. Compute reference total (all sources merged, stage-agnostic)
 * 3. Try primary source, compare coverage to reference
 * 4. If short, fill uncovered intervals from lower-priority sources
 * 5. Mark completeness based on final coverage vs reference
 */
export function ingestSleepSamplesWithRepair(
  samples: HealthKitSample[]
): IngestionResult {
  console.log('🟢 [Coverage] ingestSleepSamplesWithRepair called with', samples?.length, 'samples');

  if (!samples || samples.length === 0) {
    return { samples: [], completeness: 'complete', repairedMinutes: 0 };
  }

  // Flag-gated raw sample logging — console only, never sent to analytics_events by default.
  // Only fires when sleep_duration_trace flag is active AND naive sum looks suspicious.
  // Limits to last 48h to avoid dumping stale data.
  if (DebugFlagsService.getFlag('sleep_duration_trace')) {
    const now = Date.now();
    const cutoff48h = now - 48 * 60 * 60 * 1000;
    const recentSamples = samples.filter(s => new Date(s.endDate).getTime() >= cutoff48h);

    // Quick naive sum to decide whether to log (mirrors the isSuspicious gate in the calculator)
    let windowStartMs = Infinity;
    let windowEndMs = -Infinity;
    let naiveMs = 0;
    for (const s of recentSamples) {
      const st = new Date(s.startDate).getTime();
      const en = new Date(s.endDate).getTime();
      if (!Number.isFinite(st) || !Number.isFinite(en) || en <= st) continue;
      const v = typeof s.value === 'number' ? s.value : parseInt(String(s.value), 10);
      if (v === 1 || v === 3 || v === 4 || v === 5) naiveMs += en - st; // sleep stages only
      if (st < windowStartMs) windowStartMs = st;
      if (en > windowEndMs) windowEndMs = en;
    }
    const windowSpanH = windowStartMs === Infinity ? 0 : (windowEndMs - windowStartMs) / 3600000;
    const naiveH = naiveMs / 3600000;
    const isSuspicious = naiveH > windowSpanH * 1.25 || naiveH > 14;

    if (isSuspicious) {
      const STAGE_LABELS: Record<number, string> = {
        0: 'INBED', 1: 'ASLEEP', 2: 'AWAKE', 3: 'CORE', 4: 'DEEP', 5: 'REM',
      };
      const sampleLog = recentSamples.map(s => {
        const v = typeof s.value === 'number' ? s.value : parseInt(String(s.value), 10);
        const bundleId =
          (s as any).sourceRevision?.source?.bundleIdentifier ??
          (s as any).source?.bundleIdentifier ??
          (s as any).sourceName ??
          'unknown';
        const productType: string = (s as any).sourceRevision?.productType ?? '';
        return {
          uuid: (s as any).uuid ?? '?',
          stage: STAGE_LABELS[v] ?? String(v),
          start: s.startDate,
          end: s.endDate,
          bundleId,
          productType,
        };
      });
      console.log('[SLEEP_DURATION_TRACE] raw samples (last 48h, suspicious session)', sampleLog);
    }
  }

  try {
    // ========================================================================
    // Step 0: Anchor Session (PRE-FILTER)
    // ========================================================================
    const lastNightSamples = filterToLastNight(samples);
    if (lastNightSamples.length === 0) {
      console.log('[Coverage] No samples from last night, returning empty');
      return { samples: [], completeness: 'complete', repairedMinutes: 0 };
    }

    // ========================================================================
    // Step 1: Determine Sleep Session Window
    // ========================================================================
    const sessionWindow = determineSleepSessionWindow(lastNightSamples);
    if (!sessionWindow) {
      console.log('[Coverage] Could not determine session window');
      return { samples: [], completeness: 'incomplete', repairedMinutes: 0 };
    }
    const windowDurationMin = (sessionWindow.end - sessionWindow.start) / (1000 * 60);
    console.log(`[Coverage] Session window: ${new Date(sessionWindow.start).toLocaleTimeString()} - ${new Date(sessionWindow.end).toLocaleTimeString()} (${Math.round(windowDurationMin)} min)`);

    // ========================================================================
    // Step 2: Group samples by source and deduplicate within each
    // ========================================================================
    const groupedBySource = groupSamplesBySource(lastNightSamples);
    const deduplicatedBySource = new Map<SourceType, HealthKitSample[]>();
    
    for (const [source, sourceSamples] of groupedBySource) {
      if (sourceSamples.length > 0) {
        deduplicatedBySource.set(source, deduplicateSamples(sourceSamples));
      }
    }

    // Log source breakdown
    for (const [source, sourceSamples] of deduplicatedBySource) {
      if (sourceSamples.length > 0) {
        const coverage = computeCoverageMinutes(sourceSamples);
        console.log(`[Coverage] ${source}: ${sourceSamples.length} samples, ${Math.round(coverage)} min coverage`);
      }
    }

    // ========================================================================
    // Step 3: Compute Reference Total (all sources merged, stage-agnostic)
    // ========================================================================
    const referenceMinutes = computeCoverageMinutes(lastNightSamples);
    console.log(`[Coverage] Reference total (all sources merged): ${Math.round(referenceMinutes)} min`);

    // Early exit if reference is 0
    if (referenceMinutes === 0) {
      console.log('[Coverage] Reference is 0, returning empty');
      return { samples: [], completeness: 'incomplete', repairedMinutes: 0 };
    }

    // ========================================================================
    // Step 4: Try Primary Source
    // ========================================================================
    let finalSamples: HealthKitSample[] = [];
    let currentCoverage = 0;
    let primarySource: SourceType | null = null;
    const sourceBreakdown: Partial<Record<SourceType, number>> = {};

    // Find first source with samples
    for (const source of SOURCE_PRIORITY) {
      const sourceSamples = deduplicatedBySource.get(source);
      if (sourceSamples && sourceSamples.length > 0) {
        primarySource = source;
        finalSamples = [...sourceSamples];
        currentCoverage = computeCoverageMinutes(finalSamples);
        sourceBreakdown[source] = currentCoverage;
        console.log(`[Coverage] Primary source: ${source}, coverage: ${Math.round(currentCoverage)} min`);
        break;
      }
    }

    if (!primarySource) {
      console.log('[Coverage] No primary source found');
      return { samples: [], completeness: 'incomplete', repairedMinutes: 0 };
    }

    // ========================================================================
    // Step 5: Sanity Check
    // ========================================================================
    const shortfall = referenceMinutes - currentCoverage;
    console.log(`[Coverage] Shortfall: ${Math.round(shortfall)} min (tolerance: ${SANITY_TOLERANCE_MIN} min)`);

    if (shortfall <= SANITY_TOLERANCE_MIN) {
      // Within tolerance - accept as complete
      console.log('[Coverage] Within tolerance, marking as complete');
      return {
        samples: finalSamples,
        completeness: 'complete',
        repairedMinutes: 0,
        sessionWindow,
        referenceMinutes,
        sourceBreakdown,
      };
    }

    // ========================================================================
    // Step 6: Coverage Recovery Loop
    // ========================================================================
    console.log('[Coverage] Starting coverage recovery...');
    let totalRepairedMinutes = 0;
    const primarySourceIndex = SOURCE_PRIORITY.indexOf(primarySource);

    // Find uncovered intervals
    let uncoveredIntervals = findUncoveredIntervals(sessionWindow, finalSamples);
    console.log(`[Coverage] Uncovered intervals: ${uncoveredIntervals.length}`);
    uncoveredIntervals.forEach((interval, i) => {
      const durationMin = (interval.end - interval.start) / (1000 * 60);
      console.log(`[Coverage]   Gap ${i + 1}: ${new Date(interval.start).toLocaleTimeString()} - ${new Date(interval.end).toLocaleTimeString()} (${Math.round(durationMin)} min)`);
    });

    // Try to fill from lower-priority sources
    for (let i = primarySourceIndex + 1; i < SOURCE_PRIORITY.length; i++) {
      const source = SOURCE_PRIORITY[i];
      const sourceSamples = deduplicatedBySource.get(source);
      
      if (!sourceSamples || sourceSamples.length === 0) continue;

      console.log(`[Coverage] Trying to fill from ${source}...`);
      const { fillerSamples, filledMinutes } = fillGapsFromSource(uncoveredIntervals, sourceSamples);

      if (fillerSamples.length > 0) {
        console.log(`[Coverage] Added ${fillerSamples.length} samples (${Math.round(filledMinutes)} min) from ${source}`);
        finalSamples = [...finalSamples, ...fillerSamples];
        totalRepairedMinutes += filledMinutes;
        sourceBreakdown[source] = filledMinutes;

        // Recalculate coverage and uncovered intervals
        currentCoverage = computeCoverageMinutes(finalSamples);
        const newShortfall = referenceMinutes - currentCoverage;
        console.log(`[Coverage] New coverage: ${Math.round(currentCoverage)} min, shortfall: ${Math.round(newShortfall)} min`);

        // Check if within tolerance now
        if (newShortfall <= SANITY_TOLERANCE_MIN) {
          console.log('[Coverage] Now within tolerance, stopping recovery');
          break;
        }

        // Update uncovered intervals for next iteration
        uncoveredIntervals = findUncoveredIntervals(sessionWindow, finalSamples);
      }
    }

    // ========================================================================
    // Step 7: Final State
    // ========================================================================
    const finalShortfall = referenceMinutes - currentCoverage;
    let completeness: SleepCompleteness;

    if (totalRepairedMinutes > 0 && finalShortfall <= SANITY_TOLERANCE_MIN) {
      completeness = 'repaired';
    } else if (finalShortfall > SANITY_TOLERANCE_MIN) {
      completeness = 'incomplete';
    } else {
      completeness = 'complete';
    }

    console.log(`[Coverage] Final: completeness='${completeness}', repaired=${Math.round(totalRepairedMinutes)} min, sources=`, sourceBreakdown);

    return {
      samples: finalSamples,
      completeness,
      repairedMinutes: totalRepairedMinutes,
      sessionWindow,
      referenceMinutes,
      sourceBreakdown,
    };

  } catch (error) {
    console.warn('[Coverage] Sleep ingestion failed:', error);
    return { samples: [], completeness: 'incomplete', repairedMinutes: 0 };
  }
}

/**
 * Main ingestion function: selects priority source and deduplicates
 * (Backward-compatible wrapper)
 */
export function ingestSleepSamples(samples: HealthKitSample[]): HealthKitSample[] {
  return ingestSleepSamplesWithRepair(samples).samples;
}

/**
 * Get the selected source type from samples
 */
export function getSelectedSource(samples: HealthKitSample[]): SourceType | null {
  if (!samples || samples.length === 0) {
    return null;
  }

  const prioritySamples = selectPrioritySource(samples);
  if (prioritySamples.length === 0) {
    return null;
  }

  return classifySource(prioritySamples[0]);
}






