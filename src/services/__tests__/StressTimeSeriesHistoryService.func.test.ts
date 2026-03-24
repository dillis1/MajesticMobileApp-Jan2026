import AsyncStorage from '@react-native-async-storage/async-storage';
import { StressTimeSeriesHistoryService } from '../StressTimeSeriesHistoryService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

const makeWindow = (windowStart: number, score: number) => ({
  windowStart,
  windowEnd: windowStart + 15 * 60 * 1000,
  stressScore: score,
  band: 'Relaxed' as const,
  hr: { mean: 68, min: 60, max: 80, samples: 10 },
  hrv: { rmssd: 42, samples: 5 },
  context: 'awake' as const,
});

describe('StressTimeSeriesHistoryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('saveWindow + getWindowsForDate', () => {
    it('saves a window and retrieves it sorted by windowStart', async () => {
      const ts = new Date('2026-02-20T10:00:00').getTime();
      const window = makeWindow(ts, 35);

      // saveWindow: day key empty, index empty
      mockStorage.getItem.mockResolvedValueOnce(null); // day key
      mockStorage.setItem.mockResolvedValueOnce(undefined); // save day
      mockStorage.getItem.mockResolvedValueOnce(null); // index
      mockStorage.setItem.mockResolvedValueOnce(undefined); // save index

      await StressTimeSeriesHistoryService.saveWindow(window);

      const dayJson = mockStorage.setItem.mock.calls[0][1] as string;

      // getWindowsForDate
      mockStorage.getItem.mockResolvedValueOnce(dayJson);
      const windows = await StressTimeSeriesHistoryService.getWindowsForDate('2026-02-20');

      expect(windows).toHaveLength(1);
      expect(windows[0].stressScore).toBe(35);
      expect(windows[0].windowStart).toBe(ts);
    });

    it('returns empty array when day storage contains corrupt JSON', async () => {
      mockStorage.getItem.mockResolvedValueOnce('not-json-at-all');

      const windows = await StressTimeSeriesHistoryService.getWindowsForDate('2026-02-20');
      expect(windows).toEqual([]);
    });

    it('upserts by windowStart — replaces existing window with same timestamp', async () => {
      const ts = new Date('2026-02-20T10:00:00').getTime();
      const existing = [makeWindow(ts, 30)];

      mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(existing)); // day key
      mockStorage.setItem.mockResolvedValueOnce(undefined); // save day
      mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(['2026-02-20'])); // index (already has date)

      await StressTimeSeriesHistoryService.saveWindow(makeWindow(ts, 50));

      const dayJson = mockStorage.setItem.mock.calls[0][1] as string;
      const saved = JSON.parse(dayJson);
      expect(saved).toHaveLength(1);
      expect(saved[0].stressScore).toBe(50);
    });
  });
});
