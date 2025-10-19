import { HealthMetrics, ReadinessComponents, SleepScoreComponents, StressScoreComponents, ReadinessData } from './health';

/**
 * Type guards for runtime validation
 */
export const isHealthMetrics = (obj: any): obj is HealthMetrics => {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.recovery === 'number' &&
    typeof obj.strain === 'number' &&
    typeof obj.sleep === 'number' &&
    typeof obj.readiness === 'number' &&
    typeof obj.stressScore === 'number' &&
    typeof obj.heartRate === 'number' &&
    typeof obj.steps === 'number' &&
    typeof obj.calories === 'number' &&
    typeof obj.distance === 'number' &&
    typeof obj.weight === 'number' &&
    typeof obj.height === 'number' &&
    typeof obj.bloodPressureSystolic === 'number' &&
    typeof obj.bloodPressureDiastolic === 'number' &&
    typeof obj.heartRateVariability === 'number' &&
    typeof obj.bodyTemperature === 'number' &&
    typeof obj.sleepDuration === 'number' &&
    Array.isArray(obj.sleepStages) &&
    typeof obj.sleepDebt === 'number' &&
    typeof obj.activityLoad === 'number' &&
    typeof obj.restingHeartRate === 'number'
  );
};

export const isReadinessComponents = (obj: any): obj is ReadinessComponents => {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.recovery === 'number' &&
    typeof obj.sleep === 'number' &&
    typeof obj.tempPenalty === 'number'
  );
};

export const isSleepScoreComponents = (obj: any): obj is SleepScoreComponents => {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.final === 'number' &&
    obj.stages &&
    typeof obj.stages === 'object'
  );
};

export const isStressScoreComponents = (obj: any): obj is StressScoreComponents => {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.hrContribution === 'number' &&
    typeof obj.hrvContribution === 'number' &&
    typeof obj.tempContribution === 'number' &&
    typeof obj.motionContribution === 'number' &&
    typeof obj.stressRaw === 'number' &&
    typeof obj.stressScore === 'number' &&
    typeof obj.stressBand === 'string'
  );
};

export const isReadinessData = (obj: any): obj is ReadinessData => {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.RHR_min === 'number' &&
    typeof obj.RHR_min_base === 'number' &&
    typeof obj.TTN === 'number' &&
    typeof obj.TTN_base === 'number' &&
    typeof obj.RMSSD === 'number' &&
    typeof obj.RMSSD_base === 'number' &&
    typeof obj.sleep14 === 'number' &&
    typeof obj.sleep60_median === 'number' &&
    typeof obj.debt7 === 'number' &&
    typeof obj.load7 === 'number' &&
    typeof obj.load14 === 'number' &&
    typeof obj.load60_avg === 'number' &&
    typeof obj.metYesterday === 'number' &&
    typeof obj.tempNight === 'number' &&
    typeof obj.tempBase === 'number'
  );
};

/**
 * Validation utilities
 */
export const validateMetricValue = (value: number, min: number = 0, max: number = 100): boolean => {
  return typeof value === 'number' && !isNaN(value) && value >= min && value <= max;
};

export const validateHealthMetric = (key: keyof HealthMetrics, value: any): boolean => {
  switch (key) {
    case 'recovery':
    case 'readiness':
    case 'stressScore':
      return validateMetricValue(value, 0, 100);
    case 'strain':
      return validateMetricValue(value, 0, 21);
    case 'sleep':
    case 'sleepDuration':
      return validateMetricValue(value, 0, 24);
    case 'heartRate':
    case 'restingHeartRate':
      return validateMetricValue(value, 30, 220);
    case 'steps':
    case 'calories':
    case 'distance':
      return validateMetricValue(value, 0, Infinity);
    case 'weight':
      return validateMetricValue(value, 20, 300);
    case 'height':
      return validateMetricValue(value, 100, 250);
    case 'bloodPressureSystolic':
    case 'bloodPressureDiastolic':
      return validateMetricValue(value, 50, 250);
    case 'heartRateVariability':
      return validateMetricValue(value, 0, 200);
    case 'bodyTemperature':
      return validateMetricValue(value, 35, 42);
    case 'sleepDebt':
    case 'activityLoad':
      return typeof value === 'number' && !isNaN(value) && value >= 0;
    default:
      return true;
  }
};

/**
 * Safe metric access with fallbacks
 */
export const getSafeMetricValue = <T extends keyof HealthMetrics>(
  metrics: HealthMetrics | null,
  key: T,
  fallback: HealthMetrics[T]
): HealthMetrics[T] => {
  if (!metrics || !validateHealthMetric(key, metrics[key])) {
    return fallback;
  }
  return metrics[key];
};

/**
 * Create validated health metrics object
 */
export const createValidatedHealthMetrics = (data: Partial<HealthMetrics>): HealthMetrics => {
  const defaultMetrics: HealthMetrics = {
    recovery: 0,
    strain: 0,
    sleep: 0,
    readiness: 0,
    stressScore: 0,
    heartRate: 0,
    steps: 0,
    calories: 0,
    distance: 0,
    weight: 0,
    height: 0,
    bloodPressureSystolic: 120,
    bloodPressureDiastolic: 80,
    heartRateVariability: 0,
    bodyTemperature: 0,
    sleepDuration: 0,
    sleepStages: [],
    sleepDebt: 0,
    activityLoad: 0,
    restingHeartRate: 0,
  };

  const validatedMetrics = { ...defaultMetrics };

  for (const [key, value] of Object.entries(data)) {
    if (validateHealthMetric(key as keyof HealthMetrics, value)) {
      (validatedMetrics as any)[key] = value;
    }
  }

  return validatedMetrics;
};

