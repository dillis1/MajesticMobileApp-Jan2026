import AsyncStorage from '@react-native-async-storage/async-storage';
import { SleepScoreHistoryService } from '../SleepScoreHistoryService';
import type { SleepScoreHistoryEntry } from '../SleepScoreHistoryService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe('SleepScoreHistoryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('saveEntry + getHistoryForRange', () => {
    it('persists entry and returns it within the requested range', async () => {
      const todayStr = new Date().toISOString().split('T')[0];
      const entry: SleepScoreHistoryEntry = {
        date: todayStr,
        score: 82,
        duration: 465,
        deep_min: 55,
        rem_min: 90,
      };

      // First getHistory call inside saveEntry returns empty
      mockStorage.getItem.mockResolvedValueOnce(null);
      mockStorage.setItem.mockResolvedValueOnce(undefined);

      await SleepScoreHistoryService.saveEntry(entry);

      expect(mockStorage.setItem).toHaveBeenCalledTimes(1);
      const savedJson = mockStorage.setItem.mock.calls[0][1] as string;
      const saved = JSON.parse(savedJson) as SleepScoreHistoryEntry[];
      expect(saved).toHaveLength(1);
      expect(saved[0].score).toBe(82);
      expect(saved[0].date).toBe(todayStr);

      // Now getHistoryForRange reads back the data we saved
      mockStorage.getItem.mockResolvedValueOnce(savedJson);
      const history = await SleepScoreHistoryService.getHistoryForRange(30);
      expect(history).toEqual(
        expect.arrayContaining([expect.objectContaining({ score: 82, date: todayStr })]),
      );
    });

    it('returns empty array when AsyncStorage contains corrupt JSON', async () => {
      mockStorage.getItem.mockResolvedValueOnce('{{not json}}');

      const history = await SleepScoreHistoryService.getHistoryForRange(30);
      expect(history).toEqual([]);
    });

    it('upserts by date — saving twice for same date produces one entry', async () => {
      const existing: SleepScoreHistoryEntry[] = [
        { date: '2026-02-20', score: 70 },
      ];
      mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(existing));
      mockStorage.setItem.mockResolvedValueOnce(undefined);

      await SleepScoreHistoryService.saveEntry({ date: '2026-02-20', score: 85 });

      const savedJson = mockStorage.setItem.mock.calls[0][1] as string;
      const saved = JSON.parse(savedJson) as SleepScoreHistoryEntry[];
      expect(saved).toHaveLength(1);
      expect(saved[0].score).toBe(85);
    });
  });
});
