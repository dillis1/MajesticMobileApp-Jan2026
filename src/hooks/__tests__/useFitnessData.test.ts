import { renderHook, act } from '@testing-library/react-hooks';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../services/HealthKitBridge', () => ({
  __esModule: true,
  default: {
    initialize: jest.fn(),
    getVO2MaxSamples: jest.fn(),
  },
}));

jest.mock('../../services/FitnessService', () => ({
  FitnessService: {
    calculateFitnessScore: jest.fn(),
    getFitnessBandInfo: jest.fn().mockReturnValue({ label: 'Good', color: '#4CAF50', description: 'Good fitness' }),
  },
}));

jest.mock('../../services/AnalyticsService', () => ({
  __esModule: true,
  default: {
    trackHealthKitRaw: jest.fn(),
  },
}));

jest.mock('../../services/HealthKitErrors', () => ({
  HealthKitAuthorizationError: class extends Error {
    constructor(m?: string) { super(m); this.name = 'HealthKitAuthorizationError'; }
  },
  HealthKitNoDataError: class extends Error {
    constructor(m?: string) { super(m); this.name = 'HealthKitNoDataError'; }
  },
  HealthKitNotInitializedError: class extends Error {
    constructor(m?: string) { super(m); this.name = 'HealthKitNotInitializedError'; }
  },
}));

jest.mock('../../constants/healthConstants', () => ({
  HEALTH_PERMISSIONS: { permissions: { read: ['VO2Max'], write: [] } },
}));

import HealthKitService from '../../services/HealthKitBridge';
import { FitnessService } from '../../services/FitnessService';
import { useFitnessData } from '../useFitnessData';

const mockHK = HealthKitService as jest.Mocked<typeof HealthKitService>;
const mockFitness = FitnessService as jest.Mocked<typeof FitnessService>;

describe('useFitnessData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHK.initialize.mockResolvedValue(true);
  });

  it('populates fitnessData when HealthKit returns valid VO2 samples', async () => {
    const samples = [
      { value: 42, startDate: '2026-02-20T10:00:00Z', sourceName: 'Apple Watch' },
      { value: 43, startDate: '2026-02-18T10:00:00Z', sourceName: 'Apple Watch' },
    ];
    mockHK.getVO2MaxSamples.mockResolvedValue(samples);

    const fitnessResult = {
      components: {
        vo2MaxSmoothed: 42.5,
        fitnessScore: 72,
        fitnessBand: 'Good' as const,
        status: 'stable' as const,
        trend: null,
        percentile: 65,
        vo2MaxLatest: 43,
        sampleCount: 2,
      },
      history: samples.map(s => ({ value: s.value, timestamp: s.startDate, source: s.sourceName, testType: 'unknown' })),
    };
    mockFitness.calculateFitnessScore.mockReturnValue(fitnessResult as any);

    const { result, waitForNextUpdate } = renderHook(() => useFitnessData());

    // Trigger fetch
    await act(async () => {
      await result.current.fetchFitnessData();
    });

    expect(result.current.fitnessData).not.toBeNull();
    expect(result.current.isRealData).toBe(true);
    expect(result.current.vo2MaxValue).toBeCloseTo(42.5, 0);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('sets error when HealthKit authorization is denied', async () => {
    const { HealthKitAuthorizationError } = require('../../services/HealthKitErrors');
    mockHK.getVO2MaxSamples.mockRejectedValue(new HealthKitAuthorizationError('denied'));

    const { result } = renderHook(() => useFitnessData());

    await act(async () => {
      await result.current.fetchFitnessData();
    });

    expect(result.current.error).toContain('authorization');
    expect(result.current.fitnessData).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('treats all samples outside 15-80 range as no data', async () => {
    const invalidSamples = [
      { value: 10, startDate: '2026-02-20T10:00:00Z', sourceName: 'Watch' },
      { value: 85, startDate: '2026-02-18T10:00:00Z', sourceName: 'Watch' },
    ];
    mockHK.getVO2MaxSamples.mockResolvedValue(invalidSamples);

    const { result } = renderHook(() => useFitnessData());

    await act(async () => {
      await result.current.fetchFitnessData();
    });

    expect(result.current.error).toContain('VO');
    expect(result.current.isRealData).toBe(false);
  });
});
