import AsyncStorage from '@react-native-async-storage/async-storage';

const READINESS_HISTORY_KEY = 'majestic_readiness_score_history';
const MAX_HISTORY_DAYS = 365; // Keep 1 year of history for trend analysis

export interface ReadinessScoreHistoryEntry {
  date: string; // YYYY-MM-DD format (local date)
  score: number; // Readiness score 0-100
}

/**
 * Get local date string (YYYY-MM-DD) from a timestamp
 * Uses device timezone to ensure dates match user's local perception
 */
function getLocalDateString(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Get today's local date string
 */
function getTodayDateString(): string {
  return getLocalDateString(Date.now());
}

export class ReadinessScoreHistoryService {
  /**
   * Save a readiness score entry to history
   * Uses upsert behavior - replaces any existing entry for the same date
   */
  static async saveEntry(entry: ReadinessScoreHistoryEntry): Promise<void> {
    try {
      const history = await this.getHistory();

      // Remove any existing entry for the same date (upsert behavior)
      const filteredHistory = history.filter(h => h.date !== entry.date);
      filteredHistory.push(entry);

      // Remove entries older than MAX_HISTORY_DAYS
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);
      const cutoffStr = getLocalDateString(cutoffDate.getTime());

      const trimmedHistory = filteredHistory.filter(h => h.date >= cutoffStr);

      // Sort by date (oldest first for chart rendering)
      trimmedHistory.sort((a, b) => a.date.localeCompare(b.date));

      await AsyncStorage.setItem(READINESS_HISTORY_KEY, JSON.stringify(trimmedHistory));
    } catch (error) {
      console.error('❌ Error saving readiness score history:', error);
    }
  }

  /**
   * Get all readiness score history entries
   * Returns entries sorted by date (oldest first)
   */
  static async getHistory(): Promise<ReadinessScoreHistoryEntry[]> {
    try {
      const stored = await AsyncStorage.getItem(READINESS_HISTORY_KEY);
      if (!stored) {
        return [];
      }
      const history = JSON.parse(stored) as ReadinessScoreHistoryEntry[];
      return history;
    } catch (error) {
      console.error('❌ Error loading readiness score history:', error);
      return [];
    }
  }

  /**
   * Get today's local date string (exported for use in save hooks)
   */
  static getTodayDateString(): string {
    return getTodayDateString();
  }
}


