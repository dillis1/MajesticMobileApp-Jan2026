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
      'HeartRateVariabilityRMSSD',
      'HeartRateVariabilitySDNN',
      'SleepAnalysis',
      'BodyTemperature',
      'Weight',
      'Height',
      'BloodPressureSystolic',
      'BloodPressureDiastolic',
      'RespiratoryRate',
      'OxygenSaturation',
      'RestingHeartRate',
      'WalkingHeartRateAverage',
    ],
    write: [],
  },
} as const;

export const HEALTH_COLORS = {
  // Whoop-inspired dark theme
  background: '#0A0A0A',
  cardBackground: '#1A1A1A',
  cardBorder: '#2A2A2A',
  
  // Primary colors
  primary: '#00D4FF', // Whoop cyan
  secondary: '#FFFFFF',
  
  // Status colors
  success: '#00FF88', // Bright green
  warning: '#FFB800', // Yellow
  error: '#FF3B30', // Red
  
  // Metric-specific colors
  recovery: {
    high: '#00FF88', // Green
    medium: '#FFB800', // Yellow
    low: '#FF3B30', // Red
  },
  strain: {
    high: '#FF3B30', // Red
    medium: '#FFB800', // Yellow
    low: '#00FF88', // Green
  },
  sleep: '#00D4FF', // Cyan
  readiness: {
    high: '#00FF88', // Green
    medium: '#00D4FF', // Cyan
    low: '#FFB800', // Yellow
    poor: '#FF3B30', // Red
  },
  stress: {
    recovered: '#00FF88', // Green
    calm: '#00D4FF', // Cyan
    engaged: '#FFB800', // Yellow
    stressed: '#FF3B30', // Red
  },
  
  // Text colors
  text: {
    primary: '#FFFFFF',
    secondary: '#8E8E93',
    muted: '#48484A',
    accent: '#00D4FF',
  },
  
  // Circular progress colors
  circular: {
    background: '#2A2A2A',
    progress: '#00D4FF',
    text: '#FFFFFF',
  },
} as const;
