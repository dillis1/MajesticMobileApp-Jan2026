import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', Version: '17.0' },
  NativeModules: {
    AppleHealthKit: {
      getPhysicalEffortSamples: jest.fn(),
    },
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('../HealthKitBridge', () => {
  return {
    __esModule: true,
    default: {
      getActiveCalories: jest.fn(),
      getActiveEnergySamples: jest.fn(),
      getPhysicalEffortSamples: jest.fn(),
      getStepSamples: jest.fn(),
    },
  };
});

jest.mock('../WorkoutDataFetcher', () => ({
  WorkoutDataFetcher: { fetchWorkouts: jest.fn().mockResolvedValue([]) },
}));

jest.mock('../HealthKitErrors', () => ({
  HealthKitNotInitializedError: class extends Error { constructor(m?: string) { super(m); this.name = 'HealthKitNotInitializedError'; } },
  HealthKitNoDataError: class extends Error { constructor(m?: string) { super(m); this.name = 'HealthKitNoDataError'; } },
}));

import HealthKitService from '../HealthKitBridge';
import { PhysicalEffortService } from '../PhysicalEffortService';

const mockHK = HealthKitService as jest.Mocked<typeof HealthKitService>;
const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

function makeDailyEnergySamples(days: number, valuePerDay: number) {
  const samples: { value: number; startDate: string; endDate: string }[] = [];
  for (let i = days; i >= 1; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString();
    samples.push({ value: valuePerDay, startDate: dateStr, endDate: dateStr });
  }
  return samples;
}

describe('PhysicalEffortService.calculate', () => {
  let service: PhysicalEffortService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PhysicalEffortService();
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
  });

  it('computes ~150% baseline with 30 days of 300 cal history and 450 cal today', async () => {
    mockHK.getPhysicalEffortSamples.mockResolvedValue([]);
    mockHK.getActiveCalories.mockResolvedValue(450);
    mockHK.getActiveEnergySamples.mockResolvedValue(makeDailyEnergySamples(30, 300));

    const result = await service.calculate();

    expect(result.source).toBe('activeEnergy');
    expect(result.todayValue).toBeCloseTo(450, 0);
    // Baseline is ~300 cal/day from 28-day window, so 450/300 ≈ 147-150%
    expect(result.todayPctOfBaseline).toBeGreaterThanOrEqual(130);
    expect(result.todayPctOfBaseline).toBeLessThanOrEqual(160);
    expect(['high', 'very_high']).toContain(result.band);
    expect(result.status).toBe('active');
    expect(result.dataDays).toBeGreaterThanOrEqual(28);
    expect(result.history.length).toBeGreaterThanOrEqual(30);
  });

  it('returns 0% with low band when HealthKit returns no data', async () => {
    mockHK.getPhysicalEffortSamples.mockResolvedValue([]);
    mockHK.getActiveCalories.mockResolvedValue(0);
    mockHK.getActiveEnergySamples.mockResolvedValue([]);
    mockHK.getStepSamples.mockResolvedValue([]);

    const result = await service.calculate();

    expect(result.todayValue).toBe(0);
    expect(result.todayPctOfBaseline).toBe(0);
    expect(result.band).toBe('low');
    // Today's zero-value entry still gets added to history (1 day)
    expect(result.dataDays).toBeLessThanOrEqual(1);
  });

  it('returns building_baseline status with few data-days', async () => {
    mockHK.getPhysicalEffortSamples.mockResolvedValue([]);
    mockHK.getActiveCalories.mockResolvedValue(200);
    // 5 days of historical energy + today's entry gets added = 6 dataDays
    mockHK.getActiveEnergySamples.mockResolvedValue(makeDailyEnergySamples(5, 250));

    const result = await service.calculate();

    expect(result.status).toBe('building_baseline');
    expect(result.dataDays).toBeLessThan(28);
    expect(result.todayValue).toBeCloseTo(200, 0);
    expect(result.baseline).not.toBeNull();
    expect(result.baseline!.dataDays).toBeLessThan(28);
  });
});
