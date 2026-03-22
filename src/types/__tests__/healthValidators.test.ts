import {
  isHealthMetrics,
  isReadinessComponents,
  isSleepScoreComponents,
  isStressScoreComponents,
  isReadinessData,
  validateMetricValue,
  validateHealthMetric,
  getSafeMetricValue,
  createValidatedHealthMetrics,
} from '../healthValidators';

describe('healthValidators', () => {
  describe('isHealthMetrics', () => {
    const validHealthMetrics = {
      recovery: 80,
      strain: 12,
      sleep: 7.5,
      readiness: 75,
      stressScore: 50,
      heartRate: 65,
      steps: 5000,
      calories: 2000,
      distance: 3.5,
      weight: 70,
      height: 175,
      bloodPressureSystolic: 120,
      bloodPressureDiastolic: 80,
      heartRateVariability: 45,
      bodyTemperature: 36.6,
      sleepDuration: 7.5,
      sleepStages: [],
      sleepDebt: 0,
      activityLoad: 250,
      restingHeartRate: 55,
    };

    it('returns true for a valid HealthMetrics object', () => {
      expect(isHealthMetrics(validHealthMetrics)).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isHealthMetrics(null)).toBeFalsy();
      expect(isHealthMetrics(undefined)).toBeFalsy();
    });

    it('returns false for non-object', () => {
      expect(isHealthMetrics(42)).toBe(false);
      expect(isHealthMetrics('string')).toBe(false);
    });

    it('returns false when a required number field is missing', () => {
      const missing = { ...validHealthMetrics };
      delete (missing as any).recovery;
      expect(isHealthMetrics(missing)).toBe(false);
    });

    it('returns false when a required field has wrong type', () => {
      expect(isHealthMetrics({ ...validHealthMetrics, recovery: '80' })).toBe(false);
      expect(isHealthMetrics({ ...validHealthMetrics, sleepStages: 'not-array' })).toBe(false);
    });
  });

  describe('isReadinessComponents', () => {
    it('returns true for object with recovery, sleep, tempPenalty as numbers', () => {
      expect(isReadinessComponents({ recovery: 70, sleep: 65, tempPenalty: 0 })).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isReadinessComponents(null)).toBeFalsy();
      expect(isReadinessComponents(undefined)).toBeFalsy();
    });

    it('returns false when a field is not a number', () => {
      expect(isReadinessComponents({ recovery: 70, sleep: '65', tempPenalty: 0 })).toBe(false);
      expect(isReadinessComponents({ recovery: 70, sleep: 65 })).toBe(false);
    });
  });

  describe('isSleepScoreComponents', () => {
    it('returns true for object with final number and stages object', () => {
      expect(isSleepScoreComponents({ final: 82, stages: {} })).toBe(true);
      expect(isSleepScoreComponents({ final: 82, stages: { core: 90 } })).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isSleepScoreComponents(null)).toBeFalsy();
      expect(isSleepScoreComponents(undefined)).toBeFalsy();
    });

    it('returns false when final is missing or not a number', () => {
      expect(isSleepScoreComponents({ stages: {} })).toBe(false);
      expect(isSleepScoreComponents({ final: '82', stages: {} })).toBe(false);
    });

    it('returns false when stages is missing', () => {
      expect(isSleepScoreComponents({ final: 82 })).toBeFalsy();
    });

    it('returns true when stages is an array (typeof array is object)', () => {
      expect(isSleepScoreComponents({ final: 82, stages: [] })).toBe(true);
    });
  });

  describe('isStressScoreComponents', () => {
    const validStress = {
      hrContribution: 20,
      hrvContribution: 25,
      tempContribution: 10,
      motionContribution: 15,
      stressRaw: 50,
      stressScore: 55,
      stressBand: 'Calm' as const,
    };

    it('returns true for valid StressScoreComponents', () => {
      expect(isStressScoreComponents(validStress)).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isStressScoreComponents(null)).toBeFalsy();
      expect(isStressScoreComponents(undefined)).toBeFalsy();
    });

    it('returns false when a required field is missing or wrong type', () => {
      expect(isStressScoreComponents({ ...validStress, stressBand: 123 })).toBe(false);
      expect(isStressScoreComponents({ ...validStress, stressScore: '55' })).toBe(false);
    });
  });

  describe('isReadinessData', () => {
    const validReadinessData = {
      RHR_min: 52,
      RHR_min_base: 54,
      TTN: 3,
      TTN_base: 3.5,
      RMSSD: 45,
      RMSSD_base: 40,
      sleep14: 7.5,
      sleep60_median: 7.8,
      debt7: 0,
      load7: 2500,
      load14: 5000,
      load60_avg: 300,
      metYesterday: 250,
      tempNight: 36.6,
      tempBase: 36.6,
    };

    it('returns true for valid ReadinessData', () => {
      expect(isReadinessData(validReadinessData)).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isReadinessData(null)).toBeFalsy();
      expect(isReadinessData(undefined)).toBeFalsy();
    });

    it('returns false when a required field is missing', () => {
      const missing = { ...validReadinessData };
      delete (missing as any).RHR_min;
      expect(isReadinessData(missing)).toBe(false);
    });

    it('returns false when a field is not a number', () => {
      expect(isReadinessData({ ...validReadinessData, load60_avg: '300' })).toBe(false);
    });
  });

  describe('validateMetricValue', () => {
    it('returns true for number within default range [0, 100]', () => {
      expect(validateMetricValue(0)).toBe(true);
      expect(validateMetricValue(50)).toBe(true);
      expect(validateMetricValue(100)).toBe(true);
    });

    it('returns true for number within custom min/max', () => {
      expect(validateMetricValue(50, 0, 100)).toBe(true);
      expect(validateMetricValue(30, 30, 220)).toBe(true);
      expect(validateMetricValue(220, 30, 220)).toBe(true);
    });

    it('returns false for value below min', () => {
      expect(validateMetricValue(-1)).toBe(false);
      expect(validateMetricValue(20, 30, 220)).toBe(false);
    });

    it('returns false for value above max', () => {
      expect(validateMetricValue(101)).toBe(false);
      expect(validateMetricValue(250, 30, 220)).toBe(false);
    });

    it('returns false for NaN or non-number', () => {
      expect(validateMetricValue(NaN)).toBe(false);
      expect(validateMetricValue('50' as any)).toBe(false);
    });
  });

  describe('validateHealthMetric', () => {
    it('validates recovery, readiness, stressScore in [0, 100]', () => {
      expect(validateHealthMetric('recovery', 50)).toBe(true);
      expect(validateHealthMetric('recovery', -1)).toBe(false);
      expect(validateHealthMetric('readiness', 100)).toBe(true);
      expect(validateHealthMetric('stressScore', 101)).toBe(false);
    });

    it('validates strain in [0, 21]', () => {
      expect(validateHealthMetric('strain', 10)).toBe(true);
      expect(validateHealthMetric('strain', 21)).toBe(true);
      expect(validateHealthMetric('strain', 22)).toBe(false);
    });

    it('validates sleep and sleepDuration in [0, 24]', () => {
      expect(validateHealthMetric('sleep', 7.5)).toBe(true);
      expect(validateHealthMetric('sleepDuration', 25)).toBe(false);
    });

    it('validates heartRate and restingHeartRate in [30, 220]', () => {
      expect(validateHealthMetric('heartRate', 72)).toBe(true);
      expect(validateHealthMetric('restingHeartRate', 29)).toBe(false);
    });

    it('validates steps, calories, distance >= 0', () => {
      expect(validateHealthMetric('steps', 0)).toBe(true);
      expect(validateHealthMetric('calories', 2000)).toBe(true);
      expect(validateHealthMetric('distance', -1)).toBe(false);
    });

    it('validates weight in [20, 300]', () => {
      expect(validateHealthMetric('weight', 70)).toBe(true);
      expect(validateHealthMetric('weight', 19)).toBe(false);
    });

    it('validates height in [100, 250]', () => {
      expect(validateHealthMetric('height', 175)).toBe(true);
      expect(validateHealthMetric('height', 99)).toBe(false);
    });

    it('validates blood pressure in [50, 250]', () => {
      expect(validateHealthMetric('bloodPressureSystolic', 120)).toBe(true);
      expect(validateHealthMetric('bloodPressureDiastolic', 40)).toBe(false);
    });

    it('validates heartRateVariability in [0, 200]', () => {
      expect(validateHealthMetric('heartRateVariability', 50)).toBe(true);
      expect(validateHealthMetric('heartRateVariability', 201)).toBe(false);
    });

    it('validates bodyTemperature in [35, 42]', () => {
      expect(validateHealthMetric('bodyTemperature', 36.6)).toBe(true);
      expect(validateHealthMetric('bodyTemperature', 34)).toBe(false);
    });

    it('validates sleepDebt and activityLoad >= 0', () => {
      expect(validateHealthMetric('sleepDebt', 0)).toBe(true);
      expect(validateHealthMetric('activityLoad', 300)).toBe(true);
      expect(validateHealthMetric('sleepDebt', -1)).toBe(false);
    });

    it('returns true for unknown keys (default)', () => {
      expect(validateHealthMetric('stabilityScore' as any, 50)).toBe(true);
    });
  });

  describe('getSafeMetricValue', () => {
    const metrics = {
      recovery: 80,
      strain: 10,
      sleep: 7,
      readiness: 75,
      stressScore: 50,
      heartRate: 65,
      steps: 5000,
      calories: 2000,
      distance: 3,
      weight: 70,
      height: 175,
      bloodPressureSystolic: 120,
      bloodPressureDiastolic: 80,
      heartRateVariability: 45,
      bodyTemperature: 36.6,
      sleepDuration: 7,
      sleepStages: [],
      sleepDebt: 0,
      activityLoad: 250,
      restingHeartRate: 55,
    };

    it('returns metric value when metrics is valid and value passes validation', () => {
      expect(getSafeMetricValue(metrics, 'recovery', 0)).toBe(80);
      expect(getSafeMetricValue(metrics, 'steps', 0)).toBe(5000);
    });

    it('returns fallback when metrics is null', () => {
      expect(getSafeMetricValue(null, 'recovery', 0)).toBe(0);
    });

    it('returns fallback when value fails validation', () => {
      const bad = { ...metrics, recovery: -10 };
      expect(getSafeMetricValue(bad, 'recovery', 0)).toBe(0);
    });
  });

  describe('createValidatedHealthMetrics', () => {
    it('returns default metrics when data is empty', () => {
      const result = createValidatedHealthMetrics({});
      expect(result.recovery).toBe(0);
      expect(result.strain).toBe(0);
      expect(result.bloodPressureSystolic).toBe(120);
      expect(result.bloodPressureDiastolic).toBe(80);
      expect(result.sleepStages).toEqual([]);
    });

    it('merges valid partial data over defaults', () => {
      const result = createValidatedHealthMetrics({
        recovery: 85,
        readiness: 80,
        steps: 6000,
      });
      expect(result.recovery).toBe(85);
      expect(result.readiness).toBe(80);
      expect(result.steps).toBe(6000);
      expect(result.strain).toBe(0);
    });

    it('ignores invalid values and keeps defaults', () => {
      const result = createValidatedHealthMetrics({
        recovery: 150,
        strain: 10,
        heartRate: 72,
      });
      expect(result.recovery).toBe(0);
      expect(result.strain).toBe(10);
      expect(result.heartRate).toBe(72);
    });
  });
});
