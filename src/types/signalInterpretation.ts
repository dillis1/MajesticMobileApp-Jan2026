/**
 * Signal Interpretation Types
 * 
 * Types for Oura-style per-signal interpretation system.
 * Provides contextual headlines, body text, primary drivers, and guidance.
 */

import { SignalId } from './signalHistory';

// Re-export SignalId for convenience
export type { SignalId };

// ============================================================================
// Signal-Specific Bucket Types (match existing UI)
// ============================================================================

export type ReadinessBucket = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9; // 9-tier system

export type SleepBucket = 'poor' | 'fair' | 'good' | 'excellent';

// Capitalized to match StressServiceV1_4.StressBand
export type StressBucket = 'Restored' | 'Relaxed' | 'Engaged' | 'Stressed';

export type EffortBucket = 'low' | 'light' | 'moderate' | 'high' | 'very_high';

// 'extreme' maps to UI label "Overtraining"
export type TrainingLoadBucket = 'under' | 'optimal' | 'overreaching' | 'extreme';

export type StabilityBucket = 'Stable' | 'Watchlist' | 'Variable';

export type RadarBucket = 'no_signs' | 'minor_signs' | 'major_signs';

export type FitnessBucket = 'Low' | 'Fair' | 'Good' | 'Excellent';

// ============================================================================
// Core Types
// ============================================================================

/**
 * Relative position compared to personal baseline
 */
export type RelativePosition = 'lower' | 'typical' | 'higher';

/**
 * Unified data status (mapped from signal-specific statuses)
 */
export type DataStatus = 'collecting' | 'provisional' | 'active' | 'frozen';

/**
 * Trend narrative for weekly/monthly comparisons (Sleep, Readiness only)
 * When present, UI shows this INSTEAD of the daily narrative
 */
export interface TrendNarrative {
  type: '7day' | '30day';
  direction: 'improving' | 'declining';
  thisAvg: number;       // e.g., 73
  prevAvg: number;       // e.g., 71
  changePercent: number; // e.g., 2.8
  changePoints: number;  // e.g., 2
  headline: string;      // "Your sleep is improving this week"
  body: string;          // "Your average Sleep Score..."
  guidance: string;      // "What you're doing appears to be..."
}

/**
 * Complete interpretation for a signal
 */
export interface SignalInterpretation {
  signalId: SignalId;
  score: number | null;         // NULL when dataStatus = 'collecting'
  bucket: string | null;        // NULL when dataStatus = 'collecting'
  dataStatus: DataStatus;
  relativeToBaseline?: RelativePosition; // Only shown when status = 'active'
  primaryDriver: string;        // REQUIRED - always has a value (use fallback if needed)
  secondaryDriver?: {           // Optional: detailed explanation when recovery is the primary driver
    copy: string;               // What happened (e.g., "Elevated resting heart rate...")
    why: string;                // Context (e.g., "Resting heart rate can rise when...")
    guidance: string;           // Actionable advice
  };
  deeperBreakdown?: {           // Optional: Level 2 - specific metric behind "More" toggle
    metric: string;             // e.g., "Heart rate variability was 25.8 ms — lower than your baseline of ~35 ms."
    context?: string;           // Optional context (e.g., "This suggests your nervous system may not have fully shifted into rest mode.")
  };
  headline: string;
  body: string;
  trend?: string;               // e.g., "Up 8% from your recent week"
  guidance: string;
  trendNarrative?: TrendNarrative; // If present, UI shows this INSTEAD of daily narrative
}

/**
 * Cached interpretation for frozen states
 */
export interface CachedInterpretation {
  signalId: SignalId;
  interpretation: SignalInterpretation;
  cachedAt: string; // ISO timestamp
}

// ============================================================================
// Fallback Driver Messages
// ============================================================================

export const DRIVER_FALLBACKS: Record<SignalId, string> = {
  readiness: 'Readiness drivers calculating...',
  sleep: 'Sleep analysis in progress...',
  stress: 'Stress data building...',
  physicalEffort: 'Effort baseline building...',
  trainingLoad: 'Training load data available.',
  stability: 'Stability patterns emerging...',
  symptomRadar: 'Symptom analysis in progress...',
  fitness: 'Fitness data building...',
  majesticAge: 'Analyzing health contributors...',
};

// ============================================================================
// Provisional Status Template
// ============================================================================

export const PROVISIONAL_DISCLAIMER = 
  'Results are preliminary while your personal baseline stabilizes.';

// ============================================================================
// Data Status Mappings
// ============================================================================

/**
 * Map Physical Effort status to unified DataStatus
 */
export const mapPhysicalEffortStatus = (
  status: 'building_baseline' | 'baseline_stabilizing' | 'active'
): DataStatus => {
  switch (status) {
    case 'building_baseline': return 'collecting';
    case 'baseline_stabilizing': return 'provisional';
    case 'active': return 'active';
  }
};

/**
 * Map Stability status to unified DataStatus
 */
export const mapStabilityStatus = (
  status: 'collecting_data' | 'provisional' | 'stable' | 'frozen_due_to_gap'
): DataStatus => {
  switch (status) {
    case 'collecting_data': return 'collecting';
    case 'provisional': return 'provisional';
    case 'stable': return 'active';
    case 'frozen_due_to_gap': return 'frozen';
  }
};

/**
 * Map Stress V1.4 status to unified DataStatus
 */
export const mapStressStatus = (
  status: 'active' | 'collecting' | 'frozen_due_to_gap'
): DataStatus => {
  switch (status) {
    case 'collecting': return 'collecting';
    case 'active': return 'active';
    case 'frozen_due_to_gap': return 'frozen';
  }
};

/**
 * Map Symptom Radar status to unified DataStatus
 */
export const mapRadarStatus = (
  status: 'collecting' | 'calibrating' | 'provisional' | 'active' | 'insufficient_data' | 'frozen_due_to_gap'
): DataStatus => {
  switch (status) {
    case 'collecting': return 'collecting';
    case 'calibrating': return 'provisional';
    case 'provisional': return 'provisional';
    case 'active': return 'active';
    case 'insufficient_data': return 'collecting';
    case 'frozen_due_to_gap': return 'frozen';
  }
};

/**
 * Map Fitness status to unified DataStatus
 */
export const mapFitnessStatus = (
  status: 'collecting' | 'provisional' | 'stable' | 'frozen_due_to_gap'
): DataStatus => {
  switch (status) {
    case 'collecting': return 'collecting';
    case 'provisional': return 'provisional';
    case 'stable': return 'active';
    case 'frozen_due_to_gap': return 'frozen';
  }
};

