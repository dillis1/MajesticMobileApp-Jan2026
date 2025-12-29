/**
 * Signal History Types
 * 
 * Types for 365-day rolling score history tracking.
 * Used for score-level baseline comparisons in interpretations.
 */

export type SignalId =
  | 'readiness'
  | 'sleep'
  | 'stress'
  | 'physicalEffort'
  | 'trainingLoad'
  | 'stability'
  | 'symptomRadar'
  | 'fitness'
  | 'majesticAge';

/**
 * Single day's score entry
 */
export interface SignalScoreEntry {
  date: string;      // ISO date (YYYY-MM-DD)
  score: number;     // Final score (varies by signal)
  bucket: string;    // Bucket at time of calculation
}

/**
 * Rolling history statistics
 */
export interface SignalHistoryStats {
  mean365d: number;    // Rolling mean
  median365d: number;  // Rolling median
  sd365d: number;      // Standard deviation
  count: number;       // Number of entries
}

/**
 * Complete signal score history
 */
export interface SignalScoreHistory {
  signalId: SignalId;
  entries: SignalScoreEntry[];  // Rolling 365 days, sorted by date DESC
  stats: SignalHistoryStats;
  lastUpdated: string;          // ISO timestamp
}

/**
 * Per-signal baseline configuration for score comparisons
 */
export interface BaselineConfig {
  minSD: number;          // Minimum SD to avoid pathological comparisons
  useRatioBased: boolean; // If true, use ratio-based comparison instead of SD
  ratioBand?: number;     // For ratio-based: deviation band (e.g., 0.15 = ±15%)
}

/**
 * Baseline configurations for all signals
 */
export const BASELINE_CONFIGS: Record<SignalId, BaselineConfig> = {
  readiness: { minSD: 5.0, useRatioBased: false },
  sleep: { minSD: 5.0, useRatioBased: false },
  stress: { minSD: 5.0, useRatioBased: false },
  physicalEffort: { minSD: 10.0, useRatioBased: false }, // % scale (50-200%)
  trainingLoad: { minSD: 0, useRatioBased: true, ratioBand: 0.15 }, // ±15% from mean ratio
  stability: { minSD: 5.0, useRatioBased: false },
  symptomRadar: { minSD: 5.0, useRatioBased: false },
  fitness: { minSD: 3.0, useRatioBased: false },
  majesticAge: { minSD: 2.0, useRatioBased: false }, // Biological age in years
};

/**
 * Storage key pattern for AsyncStorage
 */
export const getHistoryStorageKey = (signalId: SignalId): string => 
  `@signal_history_${signalId}`;

