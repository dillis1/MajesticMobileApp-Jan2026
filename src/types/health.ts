import { StressData } from '../services/StressService';
import { TrainingLoadMetrics } from './trainingLoad';

export interface HealthMetrics {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  stressScore: number;
  stabilityScore: number; // Health Stability Monitor score (0-100)
  heartRate: number;
  steps: number;
  calories: number;
  distance: number;
  weight: number;
  height: number;
  bloodPressureSystolic: number;
  bloodPressureDiastolic: number;
  // Readiness data types
  heartRateVariability: number;
  bodyTemperature: number;
  sleepDuration: number;
  sleepStages: any[];
  sleepDebt: number;
  activityLoad: number;
  restingHeartRate: number;
  // Sleep Analysis (HealthKit)
  coreSleep?: number;
  deepSleep?: number;
  remSleep?: number;
  awakeTime?: number;
  timeInBed?: number;
  sleepEfficiency?: number;
  // Sleep Quality
  sleepStartTime?: string;
  sleepEndTime?: string;
  awakenings?: number;
  // Advanced Sleep Sensors (Device-Dependent)
  bloodOxygen?: number;
  wristTemperature?: number;
  respirationRate?: number;
  // Training Load (EPOC-based)
  trainingLoad?: TrainingLoadMetrics;
}

export interface MetricCardProps {
  title: string;
  value: string;
  unit: string;
  icon: string;
  type?: 'circular' | 'card';
  color?: string;
  progress?: number; // For circular progress (0-100)
}

export interface HealthDataState {
  metrics: HealthMetrics | null;
  readinessComponents: ReadinessComponents | null;
  sleepScoreComponents: SleepScoreComponents | null;
  stressScoreComponents: StressScoreComponents | null;
  stabilityScoreComponents: StabilityScoreComponents | null;
  stressData: StressData | null;
  readinessData: ReadinessData | null;
  stabilityData: StabilityData | null;
  loading: boolean;
  error: string | null;
}

export interface HealthPermissions {
  permissions: {
    read: string[];
    write: string[];
  };
}

export type HealthMetricType = keyof HealthMetrics;

// Readiness calculation types
export interface ReadinessData {
  RHR_min: number;
  RHR_min_base: number;
  TTN: number;
  TTN_base: number;
  RMSSD: number;
  RMSSD_base: number;
  sleep14: number;
  sleep60_median: number;
  debt7: number;
  load7: number;
  load14: number;
  load60_avg: number;
  metYesterday: number;
  tempNight: number;
  tempBase: number;
}

export interface ReadinessComponents {
  recovery: number;
  sleepBalance: number;
  activityBalance: number;
  acuteActivity: number;
  tempPenalty: number;
  final: number;
}

// Sleep Score Types
export interface SleepScoreData {
  stages: {
    asleepCore: number;
    asleepDeep: number;
    asleepREM: number;
    inBed: number;
  };
  fragmentation: {
    awakenings: number;
    totalWakeTime: number;
  };
  timing: {
    bedtime: string;
    chronotype: string;
  };
  restoration: {
    rhrMin: number;
    sdnn: number;
    rhrBaseline: number;
    sdnnBaseline: number;
  };
  modifiers: SleepOptionalModifiers;
  durationBaseline: number;
  bedtimeHistory: string[];
}

// Sleep Stage Data
export interface SleepStageData {
  asleepCore: number;
  asleepDeep: number;
  asleepREM: number;
  inBed: number;
}

// Sleep Fragmentation Data
export interface SleepFragmentationData {
  awakenings: number;
  totalWakeTime: number;
}

// Sleep Timing Data
export interface SleepTimingData {
  bedtime: string;
  chronotype: string;
}

// Sleep Restoration Data
export interface SleepRestorationData {
  rhrMin: number;
  sdnn: number;
  rhrBaseline: number;
  sdnnBaseline: number;
}

// Sleep Optional Modifiers
export interface SleepOptionalModifiers {
  spo2?: number;
  respiration?: number;
  wristTemp?: number;
  wristTempBaseline?: number;
}

export interface SleepScoreComponents {
  duration: number;
  efficiency: number;
  restfulness: number;
  stageBalance: number;
  timing: number;
  restoration: number;
  modifiers?: number;
  final: number;
}

// Stress Score Types
export interface StressBaselines {
  rhrBase: number; // 60-day rolling median of nightly minimum HR
  sdnnBase: number; // 60-day rolling median of nightly SDNN
  tempBase?: number; // Native baseline from Health (wrist delta)
  baselineStatus: 'calculated' | 'estimated'; // Whether baselines are calculated or fallback
  lastUpdated: string; // ISO timestamp of last baseline update
}

export interface StressCurrentData {
  hrNow: number; // Current heart rate (bpm)
  sdnn5min: number; // 5-minute SDNN average (ms)
  tempNow?: number; // Current wrist temperature (°C delta)
  motionIndex: number; // Motion index 0-1
  isAwake: boolean; // Whether user is awake
  isInactive: boolean; // Whether user is inactive (≤10 steps/min & low accel variance)
  timestamp: string; // ISO timestamp
}

export interface StressRawComponents {
  hrContribution: number;
  hrvContribution: number;
  tempContribution: number;
  motionContribution: number;
  stressRaw: number; // Raw stress before EMA smoothing
}

export interface StressScoreData {
  baselines: StressBaselines;
  current: StressCurrentData;
  components: StressRawComponents;
  stressScore: number; // Final stress score (0-100)
  stressBand: StressBand;
  lastValidScore?: number; // Last valid score for suppression scenarios
  suppressionReason?: 'missing_baselines' | 'invalid_sdnn' | 'exercise_detected' | 'not_awake' | 'not_inactive';
}

export interface StressScoreComponents {
  hrContribution: number;
  hrvContribution: number;
  tempContribution: number;
  motionContribution: number;
  stressRaw: number;
  stressScore: number;
  stressBand: StressBand;
  suppressionReason?: 'missing_baselines' | 'invalid_sdnn' | 'exercise_detected' | 'not_awake' | 'not_inactive';
}

export type StressBand = 'Recovered' | 'Calm' | 'Engaged' | 'Stressed';

export interface StressBandInfo {
  band: StressBand;
  range: [number, number];
  meaning: string;
  color: string;
}

// Health Stability Monitor Types
export type StabilityBand = 'Stable' | 'Watchlist' | 'Variable';

export type StabilityStatus = 'collecting_data' | 'provisional' | 'stable' | 'frozen_due_to_gap';

export interface StabilityBandInfo {
  band: StabilityBand;
  range: [number, number];
  meaning: string;
  color: string;
}

// Night-level data for stability calculations
export interface StabilityNightData {
  date: string; // ISO date string (YYYY-MM-DD)
  hrv: number; // SDNN in ms
  rhr: number; // Resting heart rate in BPM
  sleepEfficiency: number; // Percentage (0-100)
  sleepOnset: string; // ISO time string (HH:MM:SS)
  sleepWake: string; // ISO time string (HH:MM:SS)
  timeInBed: number; // Minutes
  wristTemperature?: number; // °C delta
  isIllnessSuspect: boolean; // Flag for illness detection
  weight: number; // Weight for EWMA (0.25 for illness nights, 1.0 for normal)
}

// Rolling window statistics
export interface StabilityWindowStats {
  windowDays: number; // 30 or 90
  validNights: number; // Number of nights with sufficient data
  missingNights: number; // Number of missing nights
  
  // Robust statistics (median, MAD-derived SD)
  hrvMedian: number;
  hrvMAD: number;
  hrvSD: number; // 1.4826 * MAD
  
  rhrMedian: number;
  rhrMAD: number;
  rhrSD: number;
  
  seMedian: number;
  seMAD: number;
  seSD: number;
  
  // Sleep timing variability (STV)
  sleepTimingVariability: number; // MAD of onset & wake times in minutes
  
  // Week-to-week swing
  weeklyHrvSD: number;
  weeklyRhrSD: number;
  weekToWeekSwing: number; // Average of weekly SDs
  
  // Out-of-range metrics
  outOfRangeNights: number; // Nights with |z| > 1.5 for any metric
  multiSignalDisruptions: number; // Nights with ≥2 metrics out of range
  orr30: number; // Fraction of nights out of range
  msd30: number; // Fraction of nights with multi-signal disruptions
}

// Component instability scores (0-1)
export interface StabilityInstabilityScores {
  hrvVariability: number; // IV_HRV = clip(cv30_HRV / 0.25, 0, 1)
  rhrVariability: number; // IV_RHR = clip(rsd30_RHR / 0.10, 0, 1)
  seVariability: number; // IV_SE = clip(cv30_SE / 0.15, 0, 1)
  sleepTimingVariability: number; // IV_STV = clip(STV30 / 90, 0, 1)
  weekToWeekSwing: number; // Logistic transform of weekly mean SD
  outOfRangeNights: number; // IV_ORR = clip(ORR30 / 0.30, 0, 1)
  multiSignalDisruptions: number; // IV_MSD = clip(MSD30 / 0.15, 0, 1)
}

// Stability score components
export interface StabilityScoreComponents {
  // Individual instability scores (0-1)
  instabilityScores: StabilityInstabilityScores;
  
  // Weighted instability index
  instabilityIndex: number; // I = weighted sum of instability scores
  
  // EWMA-smoothed instability
  ewmaInstability: number; // EWMA(I, α=0.15)
  
  // Final stability score
  stabilityScore: number; // 100 * (1 - EWMA(I))
  
  // Band classification
  stabilityBand: StabilityBand;
  
  // Status and metadata
  status: StabilityStatus;
  isProvisional: boolean;
  validNights30d: number;
  validNights90d: number;
  missingNights: number;
  
  // Trend data
  trend30d: number; // 30-day trend
  trend90d: number; // 90-day trend
  
  // Calculation metadata
  lastCalculated: string; // ISO timestamp
  calculationVersion: string;
}

// Raw stability data for calculations
export interface StabilityData {
  // Night-level data arrays
  nights30d: StabilityNightData[];
  nights90d: StabilityNightData[];
  
  // Personal baselines (rolling 21d)
  personalBaselines: {
    hrvMean: number;
    hrvSD: number;
    rhrMean: number;
    rhrSD: number;
    seMean: number;
    seSD: number;
    lastUpdated: string; // ISO timestamp
  };
  
  // Window statistics
  windowStats30d: StabilityWindowStats;
  windowStats90d: StabilityWindowStats;
  
  // Flags and metadata
  hasSparseHRV: boolean; // <3 sleep samples & ≥10 total daily samples
  illnessNightsCount: number;
  totalNightsAnalyzed: number;
  
  // Data quality
  dataQuality: {
    hrvDataQuality: 'excellent' | 'good' | 'fair' | 'poor';
    sleepDataQuality: 'excellent' | 'good' | 'fair' | 'poor';
    rhrDataQuality: 'excellent' | 'good' | 'fair' | 'poor';
  };
}

// Configuration for stability calculations
export interface StabilityConfig {
  // Window sizes
  window30d: number;
  window90d: number;
  baselineWindow: number; // 21 days for personal baselines
  
  // Thresholds
  minTimeInBed: number; // 180 minutes
  illnessRhrZThreshold: number; // +2
  illnessTempThreshold: number; // +2σ
  illnessSeThreshold: number; // 0.75
  outOfRangeThreshold: number; // 1.5 z-score
  
  // Weights for instability index
  weights: {
    hrvVariability: number; // 0.22
    rhrVariability: number; // 0.18
    seVariability: number; // 0.14
    sleepTimingVariability: number; // 0.14
    weekToWeekSwing: number; // 0.10
    outOfRangeNights: number; // 0.12
    multiSignalDisruptions: number; // 0.10
  };
  
  // EWMA parameters
  ewmaAlpha: number; // 0.15
  
  // Illness night weighting
  illnessNightWeight: number; // 0.25
  
  // Band thresholds
  bandThresholds: {
    stable: [number, number]; // [80, 100]
    watchlist: [number, number]; // [60, 79]
    variable: [number, number]; // [0, 59]
  };
  
  // Gating thresholds
  gating: {
    minNightsProvisional: number; // 21
    minNightsStable: number; // 30
    maxMissingNights: number; // 10
  };
}
