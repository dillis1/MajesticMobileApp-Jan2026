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
 * Prevents double-counting when multiple inferred samples overlap.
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
 * Main ingestion with gap detection and repair.
 */
export function ingestSleepSamplesWithRepair(
  samples: HealthKitSample[]
): IngestionResult {
  if (!samples || samples.length === 0) {
    return { samples: [], completeness: 'complete', repairedMinutes: 0 };
  }

  try {
    // === DEBUG: Analyze source breakdown ===
    const sourceBreakdown: Record<string, number> = {};
    const sourceDurations: Record<string, number> = {};
    samples.forEach(s => {
      const src = classifySource(s);
      sourceBreakdown[src] = (sourceBreakdown[src] || 0) + 1;
      const duration = (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / (1000 * 60);
      sourceDurations[src] = (sourceDurations[src] || 0) + duration;
    });
    console.log('[GapDebug] Source breakdown (count):', sourceBreakdown);
    console.log('[GapDebug] Source durations (min):', Object.fromEntries(
      Object.entries(sourceDurations).map(([k, v]) => [k, Math.round(v)])
    ));

    // Step 1: Select highest-priority source (e.g., APPLE_WATCH)
    const prioritySamples = selectPrioritySource(samples);
    const selectedSource = prioritySamples.length > 0 ? classifySource(prioritySamples[0]) : 'NONE';
    console.log('[GapDebug] Selected source:', selectedSource, 'samples:', prioritySamples.length);

    // === DEBUG: Time range of priority samples ===
    if (prioritySamples.length > 0) {
      const sorted = [...prioritySamples].sort(
        (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
      );
      const firstStart = new Date(sorted[0].startDate);
      const lastEnd = new Date(sorted[sorted.length - 1].endDate);
      console.log('[GapDebug] Priority time range:', firstStart.toLocaleTimeString(), '-', lastEnd.toLocaleTimeString());
      
      // Calculate total duration from priority samples (before dedup)
      let totalPriorityMin = 0;
      sorted.forEach(s => {
        totalPriorityMin += (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / (1000 * 60);
      });
      console.log('[GapDebug] Priority total duration (raw):', Math.round(totalPriorityMin), 'min');
    }

    // Step 2: Deduplicate priority samples
    const deduplicated = deduplicateSamples(prioritySamples);
    
    // === DEBUG: Calculate actual sleep duration after dedup ===
    let dedupTotalMin = 0;
    deduplicated.forEach(s => {
      const val = String(s.value).toUpperCase();
      // Only count actual sleep stages, not AWAKE or INBED
      if (val !== 'AWAKE' && val !== 'INBED' && val !== '0' && val !== '2') {
        dedupTotalMin += (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / (1000 * 60);
      }
    });
    console.log('[GapDebug] Deduplicated sleep duration (excl AWAKE/INBED):', Math.round(dedupTotalMin), 'min');

    // Step 3: Detect timeline holes in priority data
    const gapAnalysis = detectTimelineHoles(deduplicated);
    console.log('[GapDebug] Holes found:', gapAnalysis.holes.length, 'total gap:', Math.round(gapAnalysis.totalGapMinutes), 'min');
    if (gapAnalysis.holes.length > 0) {
      gapAnalysis.holes.forEach((hole, i) => {
        console.log(`[GapDebug] Hole ${i + 1}: ${new Date(hole.start).toLocaleTimeString()} - ${new Date(hole.end).toLocaleTimeString()} (${Math.round(hole.durationMin)} min)`);
      });
    }

    // === DEBUG: Check for inferred samples ===
    const inferredSamples = samples.filter(s => classifySource(s) === 'APPLE_INFERRED');
    console.log('[GapDebug] Inferred samples available:', inferredSamples.length);
    if (inferredSamples.length > 0) {
      let inferredTotalMin = 0;
      inferredSamples.forEach(s => {
        inferredTotalMin += (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / (1000 * 60);
      });
      console.log('[GapDebug] Inferred total duration:', Math.round(inferredTotalMin), 'min');
    }

    // Step 4: If holes exist, try to fill with APPLE_INFERRED
    if (gapAnalysis.holes.length > 0) {
      const { fillerSamples, totalFilledMinutes } = fillHolesWithInferred(
        gapAnalysis.holes,
        samples // Pass ALL samples to find inferred data
      );
      console.log('[GapDebug] Filler samples created:', fillerSamples.length, 'filled:', Math.round(totalFilledMinutes), 'min');

      if (fillerSamples.length > 0) {
        // Combine and re-deduplicate
        const combined = [...deduplicated, ...fillerSamples];
        const finalSamples = deduplicateSamples(combined);

        return {
          samples: finalSamples,
          completeness: 'repaired',
          repairedMinutes: totalFilledMinutes,
        };
      }

      // Holes exist but couldn't fill them
      return {
        samples: deduplicated,
        completeness: 'incomplete',
        repairedMinutes: 0,
      };
    }

    // No holes - data is complete
    return {
      samples: deduplicated,
      completeness: 'complete',
      repairedMinutes: 0,
    };
  } catch (error) {
    // Safe fallback: return empty samples (don't propagate unsafe data)
    console.warn('Sleep ingestion failed:', error);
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






