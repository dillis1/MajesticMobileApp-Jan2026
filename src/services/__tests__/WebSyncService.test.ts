jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  multiRemove: jest.fn(),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('../SleepScoreHistoryService', () => ({
  SleepScoreHistoryService: { getHistoryForRange: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../ReadinessScoreHistoryService', () => ({
  ReadinessScoreHistoryService: { getHistory: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../StressTimeSeriesHistoryService', () => ({
  StressTimeSeriesHistoryService: { getAvailableDates: jest.fn().mockResolvedValue([]), getWindowsForDate: jest.fn().mockResolvedValue([]) },
  getLocalDateString: jest.fn(() => '2026-02-20'),
}));
jest.mock('../SymptomRadarHistoryService', () => ({
  SymptomRadarHistoryService: { getHistory: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../MajesticAgeHistoryService', () => ({
  MajesticAgeHistoryService: { getHistory: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../PlanService', () => ({
  planService: { loadPlan: jest.fn().mockResolvedValue({ planId: 'improve_cardio', weeklyTargets: { zone1: 60, zones2to3: 140, zones4to5: 15, strength: 80, stepsPerWeek: 70000 }, lastUpdated: '2026-02-20' }) },
}));
jest.mock('../UserProfileService', () => ({
  userProfileService: { getChronologicalAge: jest.fn().mockResolvedValue(null), getProfile: jest.fn().mockResolvedValue(null) },
}));
jest.mock('../HealthKitBridge', () => ({
  __esModule: true,
  default: {},
}));
jest.mock('../healthspanV1_2/HealthspanAggregator', () => ({
  loadPlanCache: jest.fn().mockResolvedValue(null),
  aggregatePlanZoneData: jest.fn().mockResolvedValue({ thisWeekCompleted: { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 }, lastWeekCompleted: { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 } }),
  aggregatePlanStepsData: jest.fn().mockResolvedValue({ stepsThisWeek: 0, stepsLastWeek: 0 }),
  aggregateHealthspanInputs: jest.fn().mockResolvedValue({ inputs: {}, basedOnDays: {} }),
}));
jest.mock('../healthspanV1_2/HealthspanServiceV1_2', () => ({
  computePaceOfAging: jest.fn().mockReturnValue({ pace: 1.0 }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncSignals } from '../WebSyncService';

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

const TOKEN_KEY = '@majestic_web_token';
const LAST_SYNCED_KEY = '@majestic_web_last_synced';

describe('WebSyncService — syncSignals', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).fetch = jest.fn();
  });

  afterEach(() => {
    delete (global as any).fetch;
  });

  it('posts signals and returns SyncResult on success', async () => {
    mockStorage.getItem.mockImplementation(async (key: string) => {
      if (key === TOKEN_KEY) return 'test-token-123';
      if (key === LAST_SYNCED_KEY) return null;
      return null;
    });
    mockStorage.setItem.mockResolvedValue(undefined);

    const syncResult = { last_synced_at: '2026-02-20T12:00:00Z', points_written: 5, points_skipped: 0 };
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => syncResult,
    });

    const result = await syncSignals();

    expect(result.points_written).toBe(5);
    expect(result.last_synced_at).toBe('2026-02-20T12:00:00Z');
    expect(mockStorage.setItem).toHaveBeenCalledWith(LAST_SYNCED_KEY, '2026-02-20T12:00:00Z');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/mobile/signals/sync'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-token-123' }),
      }),
    );
  });

  it('throws "Not signed in" when no token is stored', async () => {
    mockStorage.getItem.mockResolvedValue(null);

    await expect(syncSignals()).rejects.toThrow('Not signed in');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('throws "Session expired" on 401 and clears auth', async () => {
    mockStorage.getItem.mockImplementation(async (key: string) => {
      if (key === TOKEN_KEY) return 'expired-token';
      return null;
    });
    mockStorage.multiRemove.mockResolvedValue(undefined);

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({}),
    });

    await expect(syncSignals()).rejects.toThrow('Session expired');
    expect(mockStorage.multiRemove).toHaveBeenCalled();
  });
});
