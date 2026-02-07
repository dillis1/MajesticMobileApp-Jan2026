export const HEALTH_METRICS_CONFIG = {
  recovery: {
    title: 'Recovery',
    unit: '%',
    icon: '🔄',
    decimals: 0,
    type: 'circular',
    color: 'recovery',
  },
  strain: {
    title: 'Strain',
    unit: '/21',
    icon: '⚡',
    decimals: 0,
    type: 'circular',
    color: 'strain',
  },
  sleep: {
    title: 'Sleep',
    unit: 'hrs',
    icon: '😴',
    decimals: 1,
    type: 'circular',
    color: 'sleep',
  },
  readiness: {
    title: 'Readiness',
    unit: '%',
    icon: '🎯',
    decimals: 0,
    type: 'circular',
    color: 'readiness',
  },
  stressScore: {
    title: 'Stress',
    unit: '%',
    icon: '🧠',
    decimals: 0,
    type: 'circular',
    color: 'stress',
  },
  stabilityScore: {
    title: 'Stability',
    unit: '%',
    icon: '📊',
    decimals: 0,
    type: 'circular',
    color: 'stability',
  },
  fitnessScore: {
    title: 'Fitness',
    unit: '%',
    icon: '🏃',
    decimals: 0,
    type: 'circular',
    color: 'fitness',
  },
  majesticAge: {
    title: 'Majestic Age',
    unit: 'years',
    icon: '🧬',
    decimals: 1,
    type: 'circular',
    color: 'majesticAge',
  },
  heartRate: {
    title: 'Heart Rate',
    unit: 'bpm',
    icon: '❤️',
    decimals: 0,
    type: 'card',
    color: 'heart',
  },
  steps: {
    title: 'Steps',
    unit: 'steps',
    icon: '👟',
    decimals: 0,
    type: 'card',
    color: 'activity',
  },
  calories: {
    title: 'Calories',
    unit: 'kcal',
    icon: '🔥',
    decimals: 0,
    type: 'card',
    color: 'energy',
  },
} as const;

export const HEALTH_PERMISSIONS = {
  permissions: {
    read: [
      'StepCount',
      'DistanceWalkingRunning',
      'ActiveEnergyBurned',
      'HeartRate',
      'HeartRateVariability',
      'HeartRateVariabilityRMSSD',
      'HeartRateVariabilitySDNN',
      'SleepAnalysis',
      'BodyTemperature',
      'AppleSleepingWristTemperature',
      'Weight',
      'Height',
      'BloodPressureSystolic',
      'BloodPressureDiastolic',
      'RespiratoryRate',
      'OxygenSaturation',
      'RestingHeartRate',
      'WalkingHeartRateAverage',
      'Vo2Max',
      'Workout', // Required for training load calculations
      'PhysicalEffort', // iOS 17+ physical effort (exertion)
      'LeanBodyMass', // For healthspan v1.2 body composition
      'BodyFatPercentage', // For healthspan v1.2 body composition (optional)
      'DateOfBirth', // For auto-populating user profile
      'BiologicalSex', // For auto-populating user profile
    ],
    write: [],
  },
} as const;

export const HEALTH_COLORS = {
  // Apple Developer Dark Mode aesthetic
  background: '#1C1C1E', // --bg-primary
  cardBackground: 'rgba(25, 28, 35, 0.35)', // Translucent for background image visibility
  cardBorder: '#3A3A3C', // subtle separation on dark surfaces

  // Primary accent
  primary: '#0A84FF', // --accent-blue
  secondary: '#FFFFFF',

  // Status colors
  success: '#30D158', // --success
  warning: '#FFA50A', // --warning
  error: '#FF453A',   // --error

  // Metric-specific colors
  recovery: {
    high: '#30D158', // Green
    medium: '#FFA50A', // Yellow/Orange
    low: '#FF453A', // Red
  },
  strain: {
    high: '#FF453A', // Red
    medium: '#FFA50A', // Yellow/Orange
    low: '#30D158', // Green
  },
  sleep: '#0A84FF', // Blue accent for primary data
  readiness: {
    high: '#30D158', // Green
    medium: '#0A84FF', // Blue
    low: '#FFA50A', // Yellow/Orange
    poor: '#FF453A', // Red
  },
  stress: {
    recovered: '#30D158', // Green
    calm: '#0A84FF', // Blue
    engaged: '#FFA50A', // Yellow/Orange
    stressed: '#FF453A', // Red
  },
  stability: {
    stable: '#30D158', // Green
    watchlist: '#FFA50A', // Yellow/Orange
    variable: '#FF453A', // Red
  },
  fitness: {
    excellent: '#4ECDC4', // Desaturated teal for secondary visuals
    good: '#6BCF7F', // Green
    fair: '#FFD93D', // Yellow
    low: '#FF6B6B', // Red
  },
  majesticAge: {
    younger: '#4ECDC4', // Teal - younger than chronological age
    same: '#0A84FF', // Blue - same as chronological age
    older: '#FF6B6B', // Red - older than chronological age
  },
  symptomRadar: {
    no_signs: '#2C2C2E', // Same as card background - neutral
    minor_signs: '#F59E0B', // Mild amber - elevated but not alarming
    major_signs: '#DC2626', // Restrained red - significant strain
  },
  
  // Text colors
  text: {
    primary: '#FFFFFF', // --text-primary
    secondary: '#A1A1A1', // --text-secondary
    muted: '#5A5A5E', // disabled/muted
    accent: '#0A84FF',
  },
  
  // Circular progress colors
  circular: {
    background: '#3A3A3C',
    progress: '#0A84FF',
    text: '#FFFFFF',
  },
} as const;

// Card border style for frosted edge effect
export const CARD_BORDER = {
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.06)',
};

// Health Stability Monitor Configuration
export const STABILITY_CONFIG = {
  // Feature flags
  enableStabilityCalculation: false, // Set to false to disable stability score calculation
  
  // Window sizes (days)
  window30d: 30,
  window90d: 90,
  baselineWindow: 21, // Rolling 21d for personal baselines
  
  // Night filtering thresholds
  minTimeInBed: 180, // 3 hours minimum
  illnessRhrZThreshold: 2.0, // +2 z-score for RHR
  illnessTempThreshold: 2.0, // +2σ for wrist temperature
  illnessSeThreshold: 0.75, // 75% sleep efficiency threshold
  outOfRangeThreshold: 1.5, // z-score threshold for out-of-range detection
  
  // Instability score weights (must sum to 1.0)
  weights: {
    hrvVariability: 0.22,
    rhrVariability: 0.18,
    seVariability: 0.14,
    sleepTimingVariability: 0.14,
    weekToWeekSwing: 0.10,
    outOfRangeNights: 0.12,
    multiSignalDisruptions: 0.10,
  },
  
  // EWMA smoothing parameters
  ewmaAlpha: 0.15, // Smoothing factor for instability index
  
  // Illness night weighting
  illnessNightWeight: 0.25, // Weight for illness-suspect nights
  
  // Band thresholds
  bandThresholds: {
    stable: [80, 100],
    watchlist: [60, 79],
    variable: [0, 59],
  },
  
  // Gating thresholds
  gating: {
    minNightsProvisional: 21, // Minimum nights for provisional score
    minNightsStable: 30, // Minimum nights for stable score
    maxMissingNights: 10, // Maximum missing nights before freezing
  },
  
  // Variability thresholds for instability scores
  variabilityThresholds: {
    hrvMaxCV: 0.25, // "Very noisy" HRV coefficient of variation
    rhrMaxRSD: 0.10, // Maximum relative standard deviation for RHR
    seMaxCV: 0.15, // Maximum CV for sleep efficiency
    stvMaxMinutes: 90, // Maximum sleep timing variability in minutes
    orrMaxFraction: 0.30, // Maximum fraction of out-of-range nights
    msdMaxFraction: 0.15, // Maximum fraction of multi-signal disruptions
  },
  
  // Robust statistics constants
  madToSdFactor: 1.4826, // Factor to convert MAD to SD for normal distribution
  
  // Data quality thresholds
  dataQualityThresholds: {
    excellent: 0.95, // >95% data availability
    good: 0.85, // 85-95% data availability
    fair: 0.70, // 70-85% data availability
    poor: 0.70, // <70% data availability
  },
} as const;

// Stability band information
export const STABILITY_BANDS: Record<string, { range: [number, number]; meaning: string; color: string }> = {
  stable: {
    range: [80, 100],
    meaning: 'Your physiology has been steady. Keep routines consistent.',
    color: '#00FF88',
  },
  watchlist: {
    range: [60, 79],
    meaning: 'Some volatility is showing up. Focus on sleep timing and recovery.',
    color: '#FFB800',
  },
  variable: {
    range: [0, 59],
    meaning: 'Your signals are more variable than usual. This can reflect stress, travel, or disrupted routines. Aim for consistency.',
    color: '#FF3B30',
  },
} as const;

// Stability status information
export const STABILITY_STATUS_INFO = {
  collecting_data: {
    message: 'Collecting data...',
    description: 'Need at least 21 nights of data for initial assessment.',
    color: '#8E8E93',
  },
  provisional: {
    message: 'Provisional Score',
    description: 'Based on limited data. Score will stabilize with more nights.',
    color: '#FFB800',
  },
  stable: {
    message: 'Stable Score',
    description: 'Based on sufficient data for reliable assessment.',
    color: '#00FF88',
  },
  frozen_due_to_gap: {
    message: 'Score Frozen',
    description: 'Too many missing nights. Score frozen until data improves.',
    color: '#FF3B30',
  },
} as const;

// HealthKit identifiers for stability data
export const STABILITY_HEALTHKIT_IDENTIFIERS = {
  hrv: 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  rhr: 'HKQuantityTypeIdentifierRestingHeartRate',
  sleep: 'HKCategoryTypeIdentifierSleepAnalysis',
  wristTemp: 'HKQuantityTypeIdentifierAppleSleepingWristTemperature',
  bodyTemp: 'HKQuantityTypeIdentifierBodyTemperature',
  heartRate: 'HKQuantityTypeIdentifierHeartRate',
} as const;

// Fitness Signal Configuration
export const FITNESS_CONFIG = {
  // Sample requirements
  minSamplesProvisional: 2, // Minimum samples in 30d for provisional
  minSamplesStable: 4, // Minimum samples in 90d for stable
  
  // Time windows
  window30d: 30,
  window90d: 90,
  
  // Processing parameters
  ewmaAlpha: 0.25, // EWMA smoothing factor
  outlierThreshold: 2, // 2σ threshold for outlier removal
  
  // Band thresholds
  bandThresholds: {
    low: [0, 39],
    fair: [40, 59],
    good: [60, 79],
    excellent: [80, 100],
  },
  
  // Best Path projection parameters
  projectionYears: 10,
  geneticCeiling: {
    male: { base: 65, min: 45 },
    female: { base: 55, min: 35 },
  },
  
  // Population decline rate
  populationDeclineRate: 0.1, // ~1 point per decade
} as const;

// Fitness band information
export const FITNESS_BANDS: Record<string, { range: [number, number]; meaning: string; color: string }> = {
  low: {
    range: [0, 39],
    meaning: 'Build aerobic base.',
    color: '#FF6B6B',
  },
  fair: {
    range: [40, 59],
    meaning: 'Developing endurance — keep consistent.',
    color: '#FFD93D',
  },
  good: {
    range: [60, 79],
    meaning: 'Solid fitness foundation.',
    color: '#6BCF7F',
  },
  excellent: {
    range: [80, 100],
    meaning: 'Strong cardiovascular health.',
    color: '#4ECDC4',
  },
} as const;

// Fitness status information
export const FITNESS_STATUS_INFO = {
  collecting: {
    message: 'Collecting Data',
    description: 'Need at least 2 VO₂ max measurements in the last 30 days.',
    color: '#8E8E93',
  },
  provisional: {
    message: 'Provisional Score',
    description: 'Based on limited data. Score will stabilize with more measurements.',
    color: '#FFB800',
  },
  stable: {
    message: 'Stable Score',
    description: 'Based on sufficient data for reliable assessment.',
    color: '#00FF88',
  },
  frozen_due_to_gap: {
    message: 'Score Frozen',
    description: 'Too many missing measurements. Score frozen until data improves.',
    color: '#FF3B30',
  },
} as const;

// HealthKit identifiers for fitness data
export const FITNESS_HEALTHKIT_IDENTIFIERS = {
  vo2Max: 'HKQuantityTypeIdentifierVO2Max',
} as const;
