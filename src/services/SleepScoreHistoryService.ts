/**
 * Sleep Score History Service
 * Manages storage and retrieval of historical sleep score data
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const SLEEP_HISTORY_KEY = 'majestic_sleep_score_history';
const MAX_HISTORY_DAYS = 365; // Keep 1 year of history for trend analysis

export interface SleepScoreHistoryEntry {
  date: string;      // ISO date string (YYYY-MM-DD) from sleepEndDate
  score: number;     // Final sleep score (0-100)
  duration?: number; // Optional: total sleep in minutes
  core_min?: number;  // Core sleep in minutes (from HealthKit)
  deep_min?: number;  // Deep sleep in minutes (from HealthKit)
  rem_min?: number;   // REM sleep in minutes (from HealthKit)
}

export class SleepScoreHistoryService {
  /**
   * Save a sleep score entry to history
   * Uses date as unique key (one entry per night, upsert behavior)
   */
  static async saveEntry(entry: SleepScoreHistoryEntry): Promise<void> {
    try {
      const history = await this.getHistory();

      // Remove any existing entry for the same date (upsert behavior)
      const filteredHistory = history.filter(h => h.date !== entry.date);
      filteredHistory.push(entry);

      // Remove entries older than MAX_HISTORY_DAYS
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);
      const cutoffStr = cutoffDate.toISOString().split('T')[0];

      const trimmedHistory = filteredHistory.filter(h => h.date >= cutoffStr);

      // Sort by date (oldest first for chart rendering)
      trimmedHistory.sort((a, b) => a.date.localeCompare(b.date));

      await AsyncStorage.setItem(SLEEP_HISTORY_KEY, JSON.stringify(trimmedHistory));
    } catch (error) {
      console.error('❌ Error saving sleep score history:', error);
    }
  }

  /**
   * Get all sleep score history entries (sorted oldest first)
   */
  static async getHistory(): Promise<SleepScoreHistoryEntry[]> {
    try {
      const stored = await AsyncStorage.getItem(SLEEP_HISTORY_KEY);
      if (!stored) {
        return [];
      }
      const history = JSON.parse(stored) as SleepScoreHistoryEntry[];
      // Ensure sorted by date
      return history.sort((a, b) => a.date.localeCompare(b.date));
    } catch (error) {
      console.error('❌ Error loading sleep score history:', error);
      return [];
    }
  }

  /**
   * Get sleep score history for a specific number of days
   */
  static async getHistoryForRange(days: number): Promise<SleepScoreHistoryEntry[]> {
    const history = await this.getHistory();
    
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const cutoffStr = cutoffDate.toISOString().split('T')[0];

    return history.filter(h => h.date >= cutoffStr);
  }

  /**
   * Clear all sleep score history (for testing/reset)
   */
  static async clearHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(SLEEP_HISTORY_KEY);
    } catch (error) {
      console.error('❌ Error clearing sleep score history:', error);
    }
  }
}


