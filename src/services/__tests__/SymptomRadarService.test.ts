jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../HealthKitBridge', () => ({
  __esModule: true,
  default: {
    getHeartRateSamples: jest.fn().mockResolvedValue([]),
    getHeartRateVariabilitySamples: jest.fn().mockResolvedValue([]),
    getDetailedSleepData: jest.fn().mockResolvedValue(null),
    getBodyTemperatureSamples: jest.fn().mockResolvedValue([]),
    getRespiratoryRateSamples: jest.fn().mockResolvedValue([]),
    getRestingHeartRateSamples: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../SymptomRadarHistoryService', () => ({
  SymptomRadarHistoryService: {
    getHistory: jest.fn().mockResolvedValue([]),
    saveEntry: jest.fn().mockResolvedValue(undefined),
    countValidNights: jest.fn().mockReturnValue(0),
    hasDataGap: jest.fn().mockReturnValue(false),
    getTodayDateString: jest.fn().mockReturnValue('2026-02-24'),
  },
}));

jest.mock('../StabilityDataFetcher', () => ({
  StabilityDataFetcher: {
    fetchStabilityData: jest.fn().mockResolvedValue({
      nights30d: [],
      status: 'collecting_data',
    }),
  },
}));

import { SymptomRadarService } from '../SymptomRadarService';
import { StabilityDataFetcher } from '../StabilityDataFetcher';
import { SymptomRadarHistoryService } from '../SymptomRadarHistoryService';

describe('SymptomRadarService.calculate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns a result with score and no_signs level when data is sparse', async () => {
    const result = await SymptomRadarService.calculate();

    expect(result).toBeDefined();
    expect(result.radarLevel).toBe('no_signs');
    expect(result.lastCalculated).toBeDefined();
    expect(result.signals).toBeDefined();
    expect(Array.isArray(result.drivers)).toBe(true);
    expect(typeof result.confidenceScore).toBe('number');
    expect(result.validNights).toBeGreaterThanOrEqual(0);
  });

  it('returns fallback result when calculate throws internally', async () => {
    // Force fetchAndProcessSignals to throw
    (StabilityDataFetcher.fetchStabilityData as jest.Mock).mockRejectedValueOnce(
      new Error('HealthKit unavailable'),
    );

    const result = await SymptomRadarService.calculate();

    expect(result.radarLevel).toBe('no_signs');
    expect(result.status).toBe('insufficient_data');
    expect(result.confidenceScore).toBe(0);
    expect(result.radarScore).toBeNull();
  });

  it('uses prefetched stability data when provided', async () => {
    const stabData = {
      nights30d: Array.from({ length: 25 }, (_, i) => ({
        date: `2026-02-${String(i + 1).padStart(2, '0')}`,
        hrMean: 62,
        hrMin: 52,
        hrvRmssd: 38,
        sleepHours: 7.5,
        tempDeviation: 0.1,
        respRate: 14,
      })),
      status: 'stable' as const,
    };
    (SymptomRadarHistoryService.countValidNights as jest.Mock).mockReturnValue(25);

    const result = await SymptomRadarService.calculate(stabData);

    expect(StabilityDataFetcher.fetchStabilityData).not.toHaveBeenCalled();
    expect(result).toBeDefined();
    expect(result.validNights).toBeGreaterThan(0);
  });
});
