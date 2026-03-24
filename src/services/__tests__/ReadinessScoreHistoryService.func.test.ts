import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReadinessScoreHistoryService } from '../ReadinessScoreHistoryService';
import type { ReadinessScoreHistoryEntry } from '../ReadinessScoreHistoryService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe('ReadinessScoreHistoryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('saveEntry + getHistory', () => {
    it('persists entries and returns them sorted oldest-first', async () => {
      const entries: ReadinessScoreHistoryEntry[] = [
        { date: '2026-02-22', score: 78 },
        { date: '2026-02-20', score: 65 },
      ];

      // saveEntry #1
      mockStorage.getItem.mockResolvedValueOnce(null);
      mockStorage.setItem.mockResolvedValueOnce(undefined);
      await ReadinessScoreHistoryService.saveEntry(entries[0]);

      // saveEntry #2
      const firstSaved = mockStorage.setItem.mock.calls[0][1] as string;
      mockStorage.getItem.mockResolvedValueOnce(firstSaved);
      mockStorage.setItem.mockResolvedValueOnce(undefined);
      await ReadinessScoreHistoryService.saveEntry(entries[1]);

      const secondSaved = mockStorage.setItem.mock.calls[1][1] as string;
      const stored = JSON.parse(secondSaved) as ReadinessScoreHistoryEntry[];
      expect(stored).toHaveLength(2);
      expect(stored[0].date).toBe('2026-02-20');
      expect(stored[1].date).toBe('2026-02-22');
    });

    it('returns empty array when AsyncStorage.getItem throws', async () => {
      mockStorage.getItem.mockRejectedValueOnce(new Error('Storage unavailable'));

      const history = await ReadinessScoreHistoryService.getHistory();
      expect(history).toEqual([]);
    });

    it('trims entries older than 365 days on save', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 400);
      const oldStr = oldDate.toISOString().split('T')[0];

      const existing: ReadinessScoreHistoryEntry[] = [
        { date: oldStr, score: 60 },
      ];

      mockStorage.getItem.mockResolvedValueOnce(JSON.stringify(existing));
      mockStorage.setItem.mockResolvedValueOnce(undefined);

      await ReadinessScoreHistoryService.saveEntry({ date: '2026-02-20', score: 80 });

      const savedJson = mockStorage.setItem.mock.calls[0][1] as string;
      const saved = JSON.parse(savedJson) as ReadinessScoreHistoryEntry[];
      expect(saved.every(e => e.date >= '2025-02-01')).toBe(true);
      expect(saved.find(e => e.date === oldStr)).toBeUndefined();
    });
  });
});
