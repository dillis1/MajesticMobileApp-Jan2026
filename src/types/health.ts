import { StressData } from '../services/StressService';
import { TrainingLoadMetrics } from './trainingLoad';
import { SymptomRadarData } from './symptomRadar';

export interface HealthMetrics {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  stressScore: number;
  stabilityScore?: number;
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
  asleepSleep?: number;
  deepSleep?: number;
  remSleep?: number;
  awakeTime?: number;
  timeInBed?: number;
  sleepEfficiency?: number;
  // Sleep Quality
  sleepStartTime?: string;
  sleepEndTime?: string;
  sleepStartDate?: string;
  sleepEndDate?: string;
  awakenings?: number;
  // Sleep Source Information
  sleepSourceType?: 'APPLE_WATCH' | 'OURA_RING' | 'WHOOP' | 'GARMIN' | 'FITBIT' | 'POLAR' | 'APPLE_INFERRED' | 'THIRD_PARTY' | 'MANUAL' | null;
  // Sleep Data Completeness (Gap Repair Status)
  sleepCompleteness?: 'complete' | 'repaired' | 'incomplete';
  sleepRepairedMinutes?: number;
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
  stressData: StressData | null;
  readinessData: ReadinessData | null;
  symptomRadarData: SymptomRadarData | null;
  detailedSleepData?: {
    coreSleep: number;
    asleepSleep: number;
    deepSleep: number;
    remSleep: number;
    awakeTime: number;
    timeInBed: number;
    sleepEfficiency: number;
    sleepStartTime: string;
    sleepEndTime: string;
    sleepStartDate: string;
    sleepEndDate: string;
    awakenings: number;
    rawSamples?: any[];
    sleepCompleteness?: 'complete' | 'repaired' | 'incomplete';
    repairedMinutes?: number;
    sourceType?: string;
  };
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

// Fitness Score Types
export type FitnessBand = 'Low' | 'Fair' | 'Good' | 'Excellent';
export type FitnessStatus = 'collecting' | 'provisional' | 'stable' | 'frozen_due_to_gap';

export interface VO2MaxSample {
  value: number;
  timestamp: string;
  source: string;
  testType: 'predicted' | 'lab';
}

export interface FitnessComponents {
  vo2MaxRaw: number;
  vo2MaxSmoothed: number;
  acsmPercentile: number;
  fitnessScore: number;
  fitnessBand: FitnessBand;
  status: FitnessStatus;
  validSamples30d: number;
  validSamples90d: number;
  lastCalculated: string;
}

export interface FitnessData {
  vo2MaxSamples: VO2MaxSample[];
  components: FitnessComponents;
  projection: FitnessProjection;
  functionalBenchmark: FunctionalBenchmark;
  flags: {
    insufficientSamples: boolean;
    invalidSourcesRemoved: boolean;
    outliersRemoved: boolean;
    frozenGaps: boolean;
  };
  lastUpdated: string;
  calculationVersion: string;
}

export interface FitnessProjection {
  currentAge: number;
  currentVO2Max: number;
  bestPath: {
    age: number[];
    vo2Max: number[];
  };
  populationAverage: {
    age: number[];
    vo2Max: number[];
  };
  bandTransitions: Array<{
    age: number;
    fromBand: FitnessBand;
    toBand: FitnessBand;
  }>;
}

export interface FunctionalBenchmark {
  vo2Max: number;
  age: number;
  sex: 'male' | 'female';
  percentile: number;
  band: FitnessBand;
  equivalentActivity: string;
}

export interface ACSMPercentileData {
  age: number;
  sex: 'male' | 'female';
  percentiles: {
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  };
}

export interface FitnessBandInfo {
  band: FitnessBand;
  range: [number, number];
  meaning: string;
  color: string;
}

// Health Stability Monitor Types
export interface StabilityNightData {
  date: string;
  hrv: number;
  rhr: number;
  sleepEfficiency: number;
  sleepOnset: string;
  sleepWake: string;
  timeInBed: number;
  wristTemperature?: number;
  respiratoryRate?: number;
  sedentaryHours?: number;
  sedentaryHourly?: number[];  // Array[16] for hours 6-22, 1=sedentary, 0=active
  isIllnessSuspect: boolean;
  weight: number;
}

export interface StabilityConfig {
  enableStabilityCalculation?: boolean; // Feature flag to disable stability calculation
  window30d: number;
  window90d: number;
  baselineWindow: number;
  minTimeInBed: number;
  illnessRhrZThreshold: number;
  illnessTempThreshold: number;
  illnessSeThreshold: number;
  outOfRangeThreshold: number;
  weights: {
    hrvVariability: number;
    rhrVariability: number;
    seVariability: number;
    sleepTimingVariability: number;
    weekToWeekSwing: number;
    outOfRangeNights: number;
    multiSignalDisruptions: number;
  };
  ewmaAlpha: number;
  illnessNightWeight: number;
  bandThresholds: {
    stable: [number, number];
    watchlist: [number, number];
    variable: [number, number];
  };
  gating: {
    minNightsProvisional: number;
    minNightsStable: number;
    maxMissingNights: number;
  };
  variabilityThresholds: {
    hrvMaxCV: number;
    rhrMaxRSD: number;
    seMaxCV: number;
    stvMaxMinutes: number;
    orrMaxFraction: number;
  };
}

export interface StabilityWindowStats {
  mean: number;
  median: number;
  sd: number;
  mad: number;
  rsd: number;
  cv: number;
  validNights: number;
  missingNights: number;
}

export interface StabilityData {
  nights30d: StabilityNightData[];
  nights90d: StabilityNightData[];
  personalBaselines: {
    hrv: { mean: number; sd: number; mad: number };
    rhr: { mean: number; sd: number; mad: number };
    sleepEfficiency: { mean: number; sd: number; mad: number };
    wristTemperature?: { mean: number; sd: number; mad: number };
    respiratoryRate?: { mean: number; sd: number; mad: number };
    sedentaryHours?: { mean: number; sd: number; mad: number };
  };
  dataQuality: {
    dataAvailability: number;
    hrvAvailability: number;
    sleepAvailability: number;
    sparseHRV: boolean;
  };
}

// Stability Score Components (output of HealthStabilityService.calculateStabilityScore)
export type StabilityBand = 'Stable' | 'Watchlist' | 'Variable';
export type StabilityStatus = 'collecting_data' | 'provisional' | 'stable' | 'frozen_due_to_gap';

export interface StabilityInstabilityScores {
  hrvVariability: number;
  rhrVariability: number;
  seVariability: number;
  sleepTimingVariability: number;
  weekToWeekSwing: number;
  outOfRangeNights: number;
  multiSignalDisruptions: number;
}

export interface StabilityScoreComponents {
  instabilityScores: StabilityInstabilityScores;
  instabilityIndex: number;
  ewmaInstability: number;
  stabilityScore: number;
  stabilityBand: StabilityBand;
  status: StabilityStatus;
  isProvisional: boolean;
  validNights30d: number;
  validNights90d: number;
  missingNights: number;
  trend30d: number;
  trend90d: number;
  lastCalculated: string;
  calculationVersion: string;
  // Optional: raw data attached by UI components for display
  data?: StabilityData & {
    windowStats30d?: StabilityWindowStats;
    windowStats90d?: StabilityWindowStats;
  };
}
