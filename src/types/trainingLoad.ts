/**
 * Majestic Training Load (EPOC-based) Type Definitions
 * Apple Watch-optimized training load calculation system
 */

// ============================================================================
// Core Training Load Types
// ============================================================================

export interface TrainingLoadMetrics {
  acuteLoad: number;        // 7-day rolling sum of EPOC
  chronicLoad: number;      // 28-day EWMA of EPOC
  loadRatio: number;        // Acute/Chronic ratio (optimal: 0.8-1.3)
  loadFocus: LoadFocusDistribution;
  lastWorkoutEPOC: number;  // Most recent workout EPOC
  lastWorkoutDate: string;  // ISO timestamp
  totalWorkouts7d: number;  // Count of workouts in last 7 days
  totalWorkouts28d: number; // Count of workouts in last 28 days
}

export interface LoadFocusDistribution {
  lowAerobic: number;       // EPOC from %HRR 0.60-0.75
  highAerobic: number;      // EPOC from %HRR 0.75-0.90
  anaerobic: number;        // EPOC from %HRR >0.90
  // Percentages
  lowAerobicPct: number;
  highAerobicPct: number;
  anaerobicPct: number;
}

export interface LoadRatioStatus {
  ratio: number;
  status: 'under' | 'optimal' | 'overreaching' | 'extreme';
  color: string;
  message: string;
}

// ============================================================================
// Workout Data Types
// ============================================================================

export interface WorkoutData {
  id: string;
  type: WorkoutType;
  startDate: string;        // ISO timestamp
  endDate: string;          // ISO timestamp
  duration: number;         // Minutes
  heartRateSamples: HeartRateSample[];
  averageHeartRate?: number;
  maxHeartRate?: number;
  // Optional workout metrics
  distance?: number;        // Meters
  pace?: number;           // Min/km
  power?: number;          // Watts (cycling)
  elevation?: number;      // Meters gained
  temperature?: number;    // Celsius
  sRPE?: number;          // Subjective RPE (0-10)
  // Calculated fields
  epoc?: number;
  loadFocus?: LoadFocusDistribution;
}

export type WorkoutType = 
  | 'running'
  | 'cycling'
  | 'swimming'
  | 'walking'
  | 'hiking'
  | 'rowing'
  | 'elliptical'
  | 'stairClimbing'
  | 'dance'
  | 'strength'
  | 'core'
  | 'hiit'
  | 'crossfit'
  | 'mixedCardio'
  | 'basketball'
  | 'soccer'
  | 'tennis'
  | 'boxing'
  | 'yoga'
  | 'pilates'
  | 'stretching'
  | 'cooldown'
  | 'mindAndBody'
  | 'other';

export type WorkoutCategory = 
  | 'cardio' 
  | 'strength' 
  | 'mixed' 
  | 'sport'
  | 'recovery' 
  | 'excluded';

export interface WorkoutClassification {
  category: WorkoutCategory;
  anaerobicCredit: 'none' | 'minimal' | 'some' | 'partial' | 'dominant' | 'full';
  aerobicZones: number[];
  minContinuousMinutes?: number;
}

export interface HeartRateSample {
  timestamp: string;        // ISO timestamp
  value: number;           // BPM
  confidence?: number;     // 0-1 (Apple Watch quality flag)
  deltaTime?: number;      // Seconds since previous sample
}

// ============================================================================
// User Profile Types
// ============================================================================

export interface UserProfile {
  age?: number;
  sex?: 'male' | 'female';
  weight?: number;          // kg
  height?: number;          // cm
  hrMax: number;           // Observed or calculated (208 - 0.7 × age)
  hrRest: number;          // Sleep minimum or 7-day overnight min
  vo2Max?: number;         // Apple Watch Running VO₂max if available
  // Baselines for personalization
  hrMaxObserved: number;   // Highest observed HR
  hrRestBaseline: number;  // 7-day rolling minimum
  lastUpdated: string;     // ISO timestamp
}

// ============================================================================
// TRIMP Calculation Types
// ============================================================================

export interface TRIMPCalculationInput {
  heartRateSamples: HeartRateSample[];
  userProfile: UserProfile;
  workoutType: WorkoutType;
  duration: number;         // Minutes
}

export interface TRIMPCalculationResult {
  trimp: number;
  averageHRR: number;       // Average %HRR
  averageHRPct: number;     // Average %HRmax
  timeInZones: TimeInZones;
  weightedTimeInZones: WeightedTimeInZones;
  samplesProcessed: number;
  samplesFiltered: number;
  qualityScore: number;     // 0-1
}

export interface TimeInZones {
  zone1: number;            // %HRR 0.00-0.60 (minutes)
  zone2: number;            // %HRR 0.60-0.75 (minutes)
  zone3: number;            // %HRR 0.75-0.90 (minutes)
  zone4: number;            // %HRR 0.90-1.00 (minutes)
}

export interface WeightedTimeInZones {
  lowAerobic: number;       // %HRR 0.60-0.75 (weighted minutes)
  highAerobic: number;      // %HRR 0.75-0.90 (weighted minutes)
  anaerobic: number;        // %HRR >0.90 (weighted minutes)
}

// ============================================================================
// EPOC Calculation Types
// ============================================================================

export interface EPOCCalculationInput {
  trimp: number;
  trimpResult: TRIMPCalculationResult;
  workoutData: WorkoutData;
  userProfile: UserProfile;
  calibration?: CalibrationParameters;
}

export interface EPOCCalculationResult {
  epoc: number;             // Final EPOC value
  epocRaw: number;         // Before damping/caps
  loadFocus: LoadFocusDistribution;
  damping: DampingInfo;
  method: 'hr' | 'power' | 'pace' | 'srpe' | 'mets';
  confidence: number;       // 0-1
}

export interface DampingInfo {
  applied: boolean;
  reason?: 'long_easy' | 'hard_cap' | 'soft_saturation' | 'recovery';
  originalEPOC: number;
  dampingFactor: number;
}

// ============================================================================
// Fallback Calculation Types
// ============================================================================

export interface PowerBasedInput {
  power: number;            // Watts
  duration: number;         // Minutes
  ftp?: number;            // Functional Threshold Power
}

export interface PaceBasedInput {
  pace: number;             // Min/km
  duration: number;         // Minutes
  thresholdPace?: number;   // Min/km at threshold
  vo2Max?: number;
}

export interface RPEBasedInput {
  rpe: number;              // 0-10
  duration: number;         // Minutes
}

export interface METsBasedInput {
  mets: number;
  duration: number;         // Minutes
  userScalar?: number;      // Per-user calibration
}

// ============================================================================
// Rollup Calculation Types
// ============================================================================

export interface RollupCalculationInput {
  workoutHistory: WorkoutData[];
  currentDate: string;      // ISO timestamp
  previousChronicLoad?: number;
}

export interface RollupCalculationResult {
  acuteLoad: number;        // 7-day sum
  chronicLoad: number;      // 28-day EWMA
  loadRatio: number;
  loadRatioStatus: LoadRatioStatus;
  aggregatedLoadFocus: LoadFocusDistribution;
  workoutCount7d: number;
  workoutCount28d: number;
}

// ============================================================================
// Apple Watch Guardrails Types
// ============================================================================

export interface QualityFilterConfig {
  minConfidence: number;    // Minimum confidence threshold (0-1)
  medianFilterWindow: number; // Window size for median filter (seconds)
  spikeThreshold: number;   // BPM change threshold for spike detection
  spikeMinDuration: number; // Minimum duration to consider valid (seconds)
}

export interface ArtifactDetectionResult {
  cleanSamples: HeartRateSample[];
  filteredCount: number;
  spikesDetected: number;
  driftDetected: boolean;
  qualityScore: number;     // 0-1
}

export interface OHRLagCompensation {
  applied: boolean;
  compensationFactor: number; // Multiplier for affected samples
  affectedSamples: number;
}

export interface DriftCheckResult {
  driftDetected: boolean;
  driftRate: number;        // BPM per minute
  taperFactor: number;      // Reduction factor for marginal EPOC
}

// ============================================================================
// Personalization Types
// ============================================================================

export interface PersonalizationUpdate {
  hrMaxUpdate?: number;
  hrRestUpdate?: number;
  vo2MaxUpdate?: number;
  trimpExponentBias?: number;
  updateReason: string;
  confidence: number;       // 0-1
}

export interface BaselineUpdateCriteria {
  hrMaxMinDuration: number; // Seconds above current max
  hrRestMinNights: number;  // Nights of data for rest calculation
  outlierZScore: number;    // Z-score threshold for outlier filtering
}

// ============================================================================
// Calibration Types
// ============================================================================

export interface CalibrationParameters {
  a: number;                // Scaling factor
  b: number;                // Exponent (constrained to [1.15, 1.28])
  confidence: number;       // 0-1
  sessionCount: number;     // Number of paired sessions used
  lastCalibrated: string;   // ISO timestamp
  source: 'garmin' | 'manual' | 'default';
}

export interface CalibrationSession {
  date: string;             // ISO timestamp
  majesticEPOC: number;
  garminEPOC: number;
  workoutType: WorkoutType;
  duration: number;
  averageHR: number;
}

export interface CalibrationInput {
  sessions: CalibrationSession[];
  method: 'isotonic' | 'power_law';
}

export interface CalibrationResult {
  parameters: CalibrationParameters;
  error: number;            // Mean absolute error
  r2: number;              // R-squared goodness of fit
  residuals: number[];
}

// ============================================================================
// Historical Data Types
// ============================================================================

export interface TrainingLoadHistory {
  date: string;             // ISO date (YYYY-MM-DD)
  dailyEPOC: number;
  workoutCount: number;
  acuteLoad: number;
  chronicLoad: number;
  loadRatio: number;
  loadFocus: LoadFocusDistribution;
}

export interface TrainingLoadTrend {
  period: '7d' | '28d' | '90d';
  averageEPOC: number;
  averageWorkouts: number;
  averageLoadRatio: number;
  trend: 'increasing' | 'stable' | 'decreasing';
  trendStrength: number;    // 0-1
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface TrainingLoadConfig {
  // TRIMP → EPOC mapping parameters
  epocScaling: number;      // Default: 0.80
  epocExponent: number;     // Default: 1.22
  
  // Long-easy damping
  longEasyThreshold: number; // Minutes, default: 90
  longEasyHRThreshold: number; // %HRmax, default: 0.75
  longEasyDampingFactor: number; // Default: 0.50
  
  // Recovery damping (walking-intensity)
  recoveryHRThreshold: number;    // %HRmax below which activity is "recovery"
  recoveryDampingFactor: number;  // Multiplier for recovery EPOC
  recoveryMaxEPOC: number;        // Hard cap for recovery activity
  
  // EPOC caps
  hardCap: number;          // Default: 400
  softSaturationStart: number; // Default: 320
  
  // Load ratio thresholds
  loadRatioOptimalMin: number; // Default: 0.8
  loadRatioOptimalMax: number; // Default: 1.3
  loadRatioUnderThreshold: number; // Default: 0.7
  loadRatioOverreachingThreshold: number; // Default: 1.5
  
  // EWMA alpha for chronic load
  chronicLoadAlpha: number; // Default: 0.069 (2/(28+1))
  
  // Quality filtering
  qualityFilter: QualityFilterConfig;
  
  // Personalization
  baselineUpdate: BaselineUpdateCriteria;
}

// ============================================================================
// Service Response Types
// ============================================================================

export interface TrainingLoadServiceResponse {
  success: boolean;
  data?: TrainingLoadMetrics;
  error?: string;
  warnings?: string[];
}

export interface WorkoutProcessingResult {
  success: boolean;
  workout?: WorkoutData;
  epoc?: number;
  loadFocus?: LoadFocusDistribution;
  error?: string;
  warnings?: string[];
}

// ============================================================================
// Constants
// ============================================================================

export const DEFAULT_TRAINING_LOAD_CONFIG: TrainingLoadConfig = {
  epocScaling: 0.80,
  epocExponent: 1.22,
  longEasyThreshold: 90,
  longEasyHRThreshold: 0.75,
  longEasyDampingFactor: 0.50,
  recoveryHRThreshold: 0.60,
  recoveryDampingFactor: 0.10,
  recoveryMaxEPOC: 10,
  hardCap: 400,
  softSaturationStart: 320,
  loadRatioOptimalMin: 0.8,
  loadRatioOptimalMax: 1.3,
  loadRatioUnderThreshold: 0.7,
  loadRatioOverreachingThreshold: 1.5,
  chronicLoadAlpha: 0.069,
  qualityFilter: {
    minConfidence: 0.5,
    medianFilterWindow: 7,
    spikeThreshold: 30,
    spikeMinDuration: 30,
  },
  baselineUpdate: {
    hrMaxMinDuration: 10,
    hrRestMinNights: 7,
    outlierZScore: 2.5,
  },
};

export const BANISTER_WEIGHTS = {
  male: {
    coefficient: 0.64,
    exponent: 1.92,
  },
  female: {
    coefficient: 0.86,
    exponent: 1.67,
  },
};

export const FALLBACK_MAPPINGS = {
  power: {
    coefficient: 0.95,
    exponent: 1.10,
  },
  pace: {
    coefficient: 0.95,
    exponent: 1.10,
  },
  srpe: {
    coefficient: 0.65,
    exponent: 1.18,
  },
};

export const HR_ZONES = {
  zone1: { min: 0.00, max: 0.60, name: 'Recovery' },
  zone2: { min: 0.60, max: 0.75, name: 'Low Aerobic' },
  zone3: { min: 0.75, max: 0.90, name: 'High Aerobic' },
  zone4: { min: 0.90, max: 1.00, name: 'Anaerobic' },
};

export const LOAD_FOCUS_ZONES = {
  lowAerobic: { min: 0.60, max: 0.75 },
  highAerobic: { min: 0.75, max: 0.90 },
  anaerobic: { min: 0.90, max: 1.00 },
};

