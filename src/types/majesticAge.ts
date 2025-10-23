// Majestic Age and Aging Score Types
// Based on the comprehensive specification for biological aging metrics

export type Sex = 'male' | 'female';

export type MajesticAgeStatus = 'collecting_data' | 'provisional' | 'stable' | 'frozen_due_to_gap';

export type PaceStatus = 'collecting_data' | 'provisional' | 'stable' | 'frozen_due_to_gap';

// Night-level data for Majestic Age calculations
export interface MajesticNightData {
  date: string; // ISO date string (YYYY-MM-DD)
  hrv: number; // SDNN in ms (nightly median in sleep)
  rhr: number; // Resting heart rate in BPM
  sleepEfficiency: number; // Percentage (0-100)
  sleepOnset: string; // ISO time string (HH:MM:SS)
  sleepWake: string; // ISO time string (HH:MM:SS)
  timeInBed: number; // Minutes
  wristTemperature?: number; // °C delta from personal baseline
  isIllnessSuspect: boolean; // Flag for illness detection
  weight: number; // Weight for EWMA (0.25 for illness nights, 1.0 for normal)
  isValid: boolean; // Whether night meets minimum criteria (≥180 min in bed)
}

// 28-day rolling baselines with EWMA
export interface MajesticBaselines {
  hrv28d: number; // Median of ≥14 nights, else carry forward
  rhr28d: number; // Median of ≥14 nights
  sleepEff28d: number; // Mean (total sleep ÷ time in bed)
  stv28d: number; // MAD-based dispersion of onset/wake → SD-equiv
  lastUpdated: string; // ISO timestamp
  isLowQuality: boolean; // Flag if <14 nights available
  ewmaAlpha: number; // 0.10 for all baselines
}

// Population norms by sex and decade
export interface PopulationNorms {
  sex: Sex;
  decade: number; // 20, 30, 40, 50, 60, 70, 80
  hrv: {
    mean: number; // ms
    std: number; // ms
  };
  rhr: {
    mean: number; // BPM
    std: number; // BPM
  };
  sleepEfficiency: {
    mean: number; // Percentage
    std: number; // Percentage
  };
  sleepTimingVariability: {
    mean: number; // Minutes
    std: number; // Minutes
  };
}

// Z-scores for BAI calculation
export interface MajesticZScores {
  zHrv: number; // Clipped to [-3, +3]
  zRhr: number; // Clipped to [-3, +3]
  zSleepEff: number; // Clipped to [-3, +3]
  zStv: number; // Clipped to [-3, +3]
}

// Biological Autonomic Index (BAI) components
export interface BAIComponents {
  zScores: MajesticZScores;
  bai: number; // BAI = −0.55·zHRV + 0.45·zRHR − 0.20·zSE − 0.20·zSTV
  lastCalculated: string; // ISO timestamp
}

// Majestic Age calculation
export interface MajesticAgeComponents {
  chronologicalAge: number; // User's actual age
  bai: number; // Biological Autonomic Index
  majesticAge: number; // ChronoAge + 3.0·BAI
  clampedAge: number; // Clamped to ChronoAge ± 8 years
  status: MajesticAgeStatus;
  validNights: number; // Number of valid nights (≥30 for stable)
  lastCalculated: string; // ISO timestamp
}

// Pace of Aging calculation (hybrid model)
export interface PaceComponents {
  baiSmoothed: number; // EWMA(BAI_daily, α=0.10)
  slope: number; // Robust slope of BAI_sm ~ time_years (SD/year)
  recent30: number; // Mean of last 30d (≥20 nights)
  longTermBaseline: number; // Mean of last ≤90d (≥60 nights)
  deltaRb: number; // Recent30 - LongTermBaseline
  pace: number | null; // Pace of aging (null if <30 nights)
  status: PaceStatus;
  validNights30d: number;
  validNights90d: number;
  lastCalculated: string; // ISO timestamp
}

// Complete Majestic Age data structure
export interface MajesticAgeData {
  // Night-level data arrays
  nights30d: MajesticNightData[];
  nights90d: MajesticNightData[];
  
  // Personal baselines (28-day rolling with EWMA)
  baselines: MajesticBaselines;
  
  // Population norms
  norms: PopulationNorms;
  
  // BAI calculation
  baiComponents: BAIComponents;
  
  // Majestic Age calculation
  majesticAgeComponents: MajesticAgeComponents;
  
  // Pace of Aging calculation
  paceComponents: PaceComponents;
  
  // Data quality flags
  flags: {
    insufficientHistory: boolean; // <30 nights
    illnessNightsDetected: boolean;
    dataGapDetected: boolean; // >30d gap
    lowQualityBaselines: boolean; // <14 nights for baselines
  };
  
  // Metadata
  lastUpdated: string; // ISO timestamp
  calculationVersion: string;
}

// Configuration for Majestic Age calculations
export interface MajesticAgeConfig {
  // Gating thresholds
  gating: {
    minNightsForAge: number; // 30 nights
    minNightsForPace: number; // 30 nights (provisional), 90 nights (stable)
    minNightsForBaseline: number; // 14 nights
    maxDataGap: number; // 30 days
  };
  
  // Night filtering
  nightFilters: {
    minTimeInBed: number; // 180 minutes
    illnessRhrZThreshold: number; // +2
    illnessTempThreshold: number; // +2σ
    illnessSeThreshold: number; // 0.75
  };
  
  // BAI weights
  baiWeights: {
    hrv: number; // -0.55
    rhr: number; // +0.45
    sleepEfficiency: number; // -0.20
    sleepTimingVariability: number; // -0.20
  };
  
  // Majestic Age parameters
  majesticAgeMultiplier: number; // 3.0
  ageClampRange: number; // ±8 years
  
  // Pace of Aging parameters
  paceWeights: {
    slope: number; // λ1 = 0.20
    deltaRb: number; // λ2 = 0.10
  };
  
  // EWMA parameters
  ewmaAlpha: number; // 0.10
  
  // Illness night weighting
  illnessNightWeight: number; // 0.25
}

// UX Copy and Tooltips
export interface MajesticAgeUX {
  // Status messages
  statusMessages: {
    collecting: string;
    provisional: string;
    stable: string;
    frozen: string;
  };
  
  // Tooltips
  tooltips: {
    majesticAge: string;
    paceOfAging: string;
    bai: string;
  };
  
  // Progress messages
  progressMessages: {
    initial: string; // <30 nights
    provisional: string; // 30-59 nights
    stable: string; // ≥90 nights
  };
}
