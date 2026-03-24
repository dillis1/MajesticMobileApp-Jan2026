import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('../../HealthKitBridge', () => ({
  __esModule: true,
  default: {
    getWorkoutSamples: jest.fn(),
    getRestingHeartRateSamples: jest.fn(),
    getDailyStepStatistics: jest.fn(),
    getStepSamples: jest.fn(),
    getVO2MaxSamples: jest.fn(),
    getDetailedSleepData: jest.fn(),
    getSleepSamples: jest.fn(),
    getWeightSamples: jest.fn(),
    getBodyFatPercentageSamples: jest.fn(),
    getLeanBodyMassSamples: jest.fn(),
    getHeartRateSamples: jest.fn(),
    getHeartRateSamplesInRange: jest.fn(),
    getActiveEnergySamples: jest.fn(),
    getWeight: jest.fn().mockResolvedValue(null),
    getHeight: jest.fn().mockResolvedValue(null),
    getBodyTemperatureSamples: jest.fn().mockResolvedValue([]),
    getRespiratoryRateSamples: jest.fn().mockResolvedValue([]),
    getHeartRateVariabilitySamples: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../HRZoneService', () => ({
  computeWorkoutZones: jest.fn().mockReturnValue({ zone1: 10, zones2to3: 15, zones4to5: 5, strength: 0 }),
  getHRmaxManualOverride: jest.fn().mockResolvedValue(null),
  loadStoredHRmax: jest.fn().mockResolvedValue(null),
  getHRmaxPrior: jest.fn().mockResolvedValue(null),
  saveHRmax: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../SleepConsistencyService', () => ({
  computeSleepConsistency: jest.fn().mockReturnValue({ pct_30d: 85, pct_180d: 80 }),
}));

import HealthKitService from '../../HealthKitBridge';
import {
  loadPlanCache,
  getPlanCacheDayKey,
  aggregatePlanStepsData,
  aggregatePlanZoneData,
  aggregateHealthspanInputs,
} from '../HealthspanAggregator';

const mockHK = HealthKitService as jest.Mocked<typeof HealthKitService>;
const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe('loadPlanCache', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns cached data when cache matches today and is valid', async () => {
    const today = getPlanCacheDayKey();
    const cached = {
      date: today,
      zoneData: {
        todayCompleted: { zone1: 10, zones2to3: 20, zones4to5: 5, strength: 15 },
        thisWeekCompleted: { zone1: 30, zones2to3: 60, zones4to5: 10, strength: 30 },
        lastWeekCompleted: { zone1: 40, zones2to3: 80, zones4to5: 15, strength: 40 },
        fourWeekAverage: { zone1: 35, zones2to3: 70, zones4to5: 12, strength: 35 },
      },
      stepsData: {
        stepsToday: 5000,
        stepsThisWeek: 35000,
        stepsLastWeek: 42000,
        stepsFourWeekAverage: 40000,
        stepsDataAvailable: true,
      },
    };
    mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(cached));
    const result = await loadPlanCache({ skipInvalidation: true });

    expect(result).not.toBeNull();
    expect(result!.zoneData.thisWeekCompleted.zone1).toBe(30);
    expect(result!.stepsData.stepsThisWeek).toBe(35000);
  });

  it('returns null when no cache exists', async () => {
    mockStorage.getItem.mockResolvedValueOnce(null);

    const result = await loadPlanCache();
    expect(result).toBeNull();
  });

  it('returns null when cache date is stale (yesterday)', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const staleKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const cached = {
      date: staleKey,
      zoneData: { todayCompleted: {}, thisWeekCompleted: {}, lastWeekCompleted: {} },
      stepsData: { stepsToday: 0, stepsThisWeek: 0, stepsLastWeek: 0 },
    };
    mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(cached));

    const result = await loadPlanCache({ skipInvalidation: true });
    expect(result).toBeNull();
  });
});

describe('aggregatePlanStepsData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
  });

  it('sums step data into today/thisWeek/lastWeek', async () => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    mockHK.getDailyStepStatistics.mockResolvedValueOnce([
      { startDate: `${todayStr}T00:00:00`, endDate: `${todayStr}T23:59:59`, value: 8500 },
    ]);

    const result = await aggregatePlanStepsData();

    expect(result.stepsDataAvailable).toBe(true);
    expect(result.stepsToday).toBeGreaterThanOrEqual(8500);
  });

  it('returns stepsDataAvailable=false when both sources empty', async () => {
    mockHK.getDailyStepStatistics.mockResolvedValueOnce([]);
    mockHK.getStepSamples.mockResolvedValueOnce([]);

    const result = await aggregatePlanStepsData();

    expect(result.stepsDataAvailable).toBe(false);
    expect(result.stepsToday).toBe(0);
    expect(result.stepsThisWeek).toBe(0);
  });

  it('falls back to getStepSamples when primary returns empty', async () => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    mockHK.getDailyStepStatistics.mockResolvedValueOnce([]);
    mockHK.getStepSamples.mockResolvedValueOnce([
      { startDate: `${todayStr}T08:00:00`, endDate: `${todayStr}T08:30:00`, value: 3000 },
      { startDate: `${todayStr}T12:00:00`, endDate: `${todayStr}T12:30:00`, value: 4000 },
    ]);

    const result = await aggregatePlanStepsData();

    expect(result.stepsDataAvailable).toBe(true);
    expect(result.stepsToday).toBeGreaterThanOrEqual(7000);
  });
});

describe('aggregatePlanZoneData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
  });

  it('aggregates zone minutes from workouts', async () => {
    const today = new Date();
    const todayStr = today.toISOString();
    const workouts = [
      {
        startDate: new Date(today.getTime() - 2 * 3600000).toISOString(),
        endDate: todayStr,
        activityName: 'Running',
        duration: 45,
        calories: 400,
        distance: 5,
      },
    ];
    mockHK.getWorkoutSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, workouts);
      return Promise.resolve(workouts);
    });
    mockHK.getRestingHeartRateSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    });
    mockHK.getHeartRateSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    });

    const result = await aggregatePlanZoneData(40);

    expect(result.todayCompleted).toBeDefined();
    expect(result.thisWeekCompleted).toBeDefined();
    expect(result.lastWeekCompleted).toBeDefined();
  });

  it('returns all zeros when HealthKit returns no workouts', async () => {
    mockHK.getWorkoutSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    });
    mockHK.getRestingHeartRateSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    });
    mockHK.getHeartRateSamples.mockImplementation((_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    });

    const result = await aggregatePlanZoneData(40);

    const tw = result.thisWeekCompleted;
    expect(tw.zone1 + tw.zones2to3 + tw.zones4to5 + tw.strength).toBe(0);
  });
});

describe('aggregateHealthspanInputs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);

    const emptyImpl = (_opts: any, cb: any) => {
      if (typeof cb === 'function') cb(null, []);
      return Promise.resolve([]);
    };
    mockHK.getWorkoutSamples.mockImplementation(emptyImpl);
    mockHK.getRestingHeartRateSamples.mockImplementation(emptyImpl);
    mockHK.getHeartRateSamples.mockImplementation(emptyImpl);
    mockHK.getDailyStepStatistics.mockResolvedValue([]);
    mockHK.getStepSamples.mockResolvedValue([]);
    mockHK.getVO2MaxSamples.mockResolvedValue([]);
    mockHK.getDetailedSleepData.mockResolvedValue(null);
    mockHK.getSleepSamples.mockImplementation(emptyImpl);
    mockHK.getWeightSamples.mockImplementation(emptyImpl);
    mockHK.getBodyFatPercentageSamples.mockImplementation(emptyImpl);
    mockHK.getLeanBodyMassSamples.mockImplementation(emptyImpl);
  });

  it('returns complete HealthspanInputs with chronoAge and sex', async () => {
    const result = await aggregateHealthspanInputs(40, 'male');

    expect(result.inputs).toBeDefined();
    expect(result.inputs.chronoAgeYears).toBe(40);
    expect(result.inputs.sex).toBe('male');
  });

  it('returns sparse inputs when all HealthKit data is empty', async () => {
    const result = await aggregateHealthspanInputs(35, 'female');

    expect(result.inputs.chronoAgeYears).toBe(35);
    expect(result.inputs.sex).toBe('female');
    expect(result.inputs.vo2Max_180d).toBeUndefined();
    expect(result.inputs.rhrBpm_180d).toBeUndefined();
  });
});
