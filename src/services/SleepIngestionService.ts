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

/**
 * Deduplicate samples by removing contained intervals
 */
export function deduplicateSamples(samples: HealthKitSample[]): HealthKitSample[] {
  if (samples.length === 0) return [];

  const sorted = [...samples].sort((a, b) => 
    new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  const result: HealthKitSample[] = [];
  
  for (const sample of sorted) {
    const sampleStart = new Date(sample.startDate).getTime();
    const sampleEnd = new Date(sample.endDate).getTime();
    
    // Check if this sample is contained within any existing sample
    const isContained = result.some(existing => {
      const existingStart = new Date(existing.startDate).getTime();
      const existingEnd = new Date(existing.endDate).getTime();
      return sampleStart >= existingStart && sampleEnd <= existingEnd;
    });

    if (!isContained) {
      result.push(sample);
    }
  }

  return result;
}

/**
 * Main ingestion function: selects priority source and deduplicates
 */
export function ingestSleepSamples(samples: HealthKitSample[]): HealthKitSample[] {
  if (!samples || samples.length === 0) {
    return [];
  }

  try {
    // Step 1: Select highest-priority source
    const prioritySamples = selectPrioritySource(samples);
    
    // Step 2: Deduplicate
    const deduplicated = deduplicateSamples(prioritySamples);
    
    return deduplicated;
  } catch (error) {
    // If ingestion fails, return original samples (fallback)
    console.warn('Sleep ingestion failed, using all samples:', error);
    return samples;
  }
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




