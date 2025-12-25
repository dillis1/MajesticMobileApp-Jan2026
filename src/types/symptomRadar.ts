// ============================================================================
// Symptom Radar v1.4 - Type Definitions
// ============================================================================

// ============================================================================
// Core Types
// ============================================================================

export type RadarLevel = 'no_signs' | 'minor_signs' | 'major_signs';

export type RadarStatus =
  | 'collecting' // 0-7 valid nights
  | 'calibrating' // 8-14 valid nights
  | 'provisional' // 15-21 valid nights
  | 'active' // 22+ valid nights
  | 'insufficient_data' // Today's data missing/incomplete
  | 'frozen_due_to_gap'; // Gap in recent data

export type DriverCode =
  | 'TEMP_ELEVATED'
  | 'RHR_ELEVATED'
  | 'RR_ELEVATED'
  | 'HRV_DEPRESSED'
  | 'SLEEP_DISTURBED'
  | 'INACTIVITY_HIGH';

export type SignalCode = 'TEMP' | 'RHR' | 'RR' | 'HRV' | 'SLEEP' | 'INACTIVITY';

// ============================================================================
// Signal Data Structures
// ============================================================================

export interface SignalBaseline {
  median: number;
  mad: number; // Median Absolute Deviation
  rsd: number; // Robust Standard Deviation (MAD × 1.4826)
  lastUpdated: string;
}

export interface SignalData {
  code: SignalCode;
  name: string;
  unit: string;
  weight: number; // Base weight (e.g., 0.32 for temp)
  effectiveWeight: number; // After renormalization
  available: boolean;
  value: number | null;
  baseline: number | null;
  baselineStats: SignalBaseline | null;

  // Anomaly components (null when data unavailable)
  z_lastNight: number | null;
  z3: number | null; // 3-night mean drift (null if < 3 nights history)
  zDelta: number | null; // Step-change vs 7-night (null if < 7 nights history)
  A1: number | null; // directional(z_lastNight)
  A2: number | null; // directional(z3) × 0.85 (0 if z3 null)
  A3: number | null; // directional(zΔ) × 0.70 (0 if zDelta null)
  anomaly: number; // max(A1, A2, A3)
  contribution: number; // effectiveWeight × anomaly

  driverCode: DriverCode;
  isDriver: boolean; // anomaly >= 1.5 threshold
}

// ============================================================================
// IDI Components
// ============================================================================

export interface IDIComponents {
  raw: number; // Sum of weighted anomalies
  smoothed: number; // After temporal smoothing
  yesterdayIDI: number | null;
  yesterdayValid: boolean;
}

// ============================================================================
// Main Data Structure
// ============================================================================

export interface SymptomRadarData {
  // Score & Classification
  radarScore: number | null;
  radarLevel: RadarLevel;
  status: RadarStatus;
  confidenceScore: number;

  // Signals & Drivers
  drivers: DriverCode[];
  signals: SignalData[];

  // IDI Calculation
  idi: IDIComponents;

  // Metadata
  validNights: number;
  lastCalculated: string;
  calculationVersion: string;
}

// ============================================================================
// History Entry (for persistence)
// ============================================================================

export interface SymptomRadarHistory {
  date: string; // ISO date string (YYYY-MM-DD)
  idi: number; // IDI_smoothed value for this day
  radarScore: number | null; // Final score (null if couldn't calculate)
  radarLevel: RadarLevel; // Classification
  status: RadarStatus; // Status at time of calculation
  confidenceScore: number; // Confidence at time of calculation
  validNights: number; // Running count of valid nights
}

// ============================================================================
// Display Helpers
// ============================================================================

export interface RadarInterpretation {
  title: string;
  text: string;
}

// ============================================================================
// Constants
// ============================================================================

export const SIGNAL_WEIGHTS: Record<SignalCode, number> = {
  TEMP: 0.32,
  RHR: 0.22,
  RR: 0.18,
  HRV: 0.14,
  SLEEP: 0.08,
  INACTIVITY: 0.06,
};

// Signal direction: 'higher_is_worse' or 'lower_is_worse'
export const SIGNAL_DIRECTION: Record<SignalCode, 'higher_is_worse' | 'lower_is_worse'> = {
  TEMP: 'higher_is_worse', // Elevated temperature = strain
  RHR: 'higher_is_worse', // Elevated RHR = strain
  RR: 'higher_is_worse', // Elevated respiratory rate = strain
  HRV: 'lower_is_worse', // Depressed HRV = strain
  SLEEP: 'lower_is_worse', // Reduced sleep = strain
  INACTIVITY: 'higher_is_worse', // More sedentary = strain
};

export const RADAR_THRESHOLDS = {
  NO_SIGNS_MAX: 50,
  MINOR_SIGNS_MAX: 75,
  // Above 75 = MAJOR_SIGNS
} as const;

export const STATUS_NIGHT_THRESHOLDS = {
  COLLECTING_MAX: 7,
  CALIBRATING_MAX: 14,
  PROVISIONAL_MAX: 21,
  // Above 21 = ACTIVE
} as const;

// Driver detection threshold (anomaly value)
export const DRIVER_THRESHOLD = 1.5;

// Confidence thresholds
export const CONFIDENCE_THRESHOLDS = {
  REAL_DATA: 70, // Show "REAL DATA" tag
  SUFFICIENT: 50, // Minimum for calculation
} as const;

// HRV sparse data threshold
export const HRV_SPARSE_THRESHOLD = 3; // Minimum samples in 7 days for full weight

// Gap detection
export const GAP_CONSECUTIVE_DAYS = 3; // Days of missing data to trigger frozen status

// ============================================================================
// Driver Code to Signal Code Mapping
// ============================================================================

export const DRIVER_TO_SIGNAL: Record<DriverCode, SignalCode> = {
  TEMP_ELEVATED: 'TEMP',
  RHR_ELEVATED: 'RHR',
  RR_ELEVATED: 'RR',
  HRV_DEPRESSED: 'HRV',
  SLEEP_DISTURBED: 'SLEEP',
  INACTIVITY_HIGH: 'INACTIVITY',
};

export const SIGNAL_TO_DRIVER: Record<SignalCode, DriverCode> = {
  TEMP: 'TEMP_ELEVATED',
  RHR: 'RHR_ELEVATED',
  RR: 'RR_ELEVATED',
  HRV: 'HRV_DEPRESSED',
  SLEEP: 'SLEEP_DISTURBED',
  INACTIVITY: 'INACTIVITY_HIGH',
};

// ============================================================================
// Display Metadata
// ============================================================================

export const SIGNAL_DISPLAY: Record<SignalCode, { name: string; unit: string }> = {
  TEMP: { name: 'Temperature', unit: '°C' },
  RHR: { name: 'Resting Heart Rate Min', unit: 'bpm' },
  RR: { name: 'Respiratory Rate', unit: 'breaths/min' },
  HRV: { name: 'Heart Rate Variability', unit: 'ms' },
  SLEEP: { name: 'Sleep Duration', unit: 'min' },
  INACTIVITY: { name: 'Sedentary Hours', unit: 'hrs' },
};

// ============================================================================
// Interpretation Text
// ============================================================================

export const ACTIVE_INTERPRETATIONS: Record<RadarLevel, RadarInterpretation> = {
  no_signs: {
    title: 'Symptom Radar',
    text: 'No unusual signs of strain detected today.',
  },
  minor_signs: {
    title: 'Symptom Radar',
    text: 'Some signals show increased strain compared to your baseline.',
  },
  major_signs: {
    title: 'Symptom Radar',
    text: 'Multiple signals show significant strain. Consider prioritizing recovery.',
  },
};

export const STATUS_INTERPRETATIONS: Record<Exclude<RadarStatus, 'active'>, RadarInterpretation> = {
  provisional: {
    title: 'Preliminary Signals',
    text: 'Early patterns suggest possible strain, but your baseline is still stabilizing.',
  },
  calibrating: {
    title: 'Learning Your Baseline',
    text: "We're establishing your normal patterns. A few more nights will unlock Symptom Radar.",
  },
  collecting: {
    title: 'Collecting Data',
    text: 'Symptom Radar will be available once enough sleep data is collected.',
  },
  insufficient_data: {
    title: 'Not Enough Data Today',
    text: "We couldn't evaluate strain today due to missing or incomplete data.",
  },
  frozen_due_to_gap: {
    title: 'Data Paused',
    text: 'Symptom Radar is temporarily paused due to a gap in recent data.',
  },
};

// Helper function to get interpretation
export function getInterpretation(status: RadarStatus, level: RadarLevel): RadarInterpretation {
  if (status === 'active') {
    return ACTIVE_INTERPRETATIONS[level];
  }
  return STATUS_INTERPRETATIONS[status];
}







