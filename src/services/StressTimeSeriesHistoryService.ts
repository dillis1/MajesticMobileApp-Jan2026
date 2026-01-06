/**
 * Stress Time Series History Service
 * Manages storage and retrieval of 15-minute stress windows
 * Uses per-day keys with a date index for efficient multi-year storage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { StressV1_4Window } from './StressServiceV1_4';

const INDEX_KEY = 'stress_windows_index';
const WINDOW_KEY_PREFIX = 'stress_windows_';
const MAX_HISTORY_DAYS = 1825; // 5 years

/**
 * Get LOCAL date string from Unix timestamp
 * Critical: Uses device timezone, NOT UTC
 */
export const getLocalDateString = (timestamp: number): string => {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Get today's date string in local timezone
 */
export const getTodayDateString = (): string => {
  return getLocalDateString(Date.now());
};

export class StressTimeSeriesHistoryService {
  /**
   * Save a stress window to history
   * - Determines date from windowStart (local timezone)
   * - Upserts by windowStart (replaces if exists)
   * - Updates index if new date
   */
  static async saveWindow(window: StressV1_4Window): Promise<void> {
    try {
      const dateStr = getLocalDateString(window.windowStart);
      const dayKey = `${WINDOW_KEY_PREFIX}${dateStr}`;

      // Load existing windows for this day
      const existingJson = await AsyncStorage.getItem(dayKey);
      let dayWindows: StressV1_4Window[] = existingJson ? JSON.parse(existingJson) : [];

      // Upsert: find existing window with same windowStart
      const existingIndex = dayWindows.findIndex(w => w.windowStart === window.windowStart);
      if (existingIndex >= 0) {
        // Replace existing
        dayWindows[existingIndex] = window;
      } else {
        // Add new
        dayWindows.push(window);
        // Sort by windowStart
        dayWindows.sort((a, b) => a.windowStart - b.windowStart);
      }

      // Save updated day windows
      await AsyncStorage.setItem(dayKey, JSON.stringify(dayWindows));

      // Update index if this is a new date
      await this.addDateToIndex(dateStr);
    } catch (error) {
      console.error('❌ Error saving stress window:', error);
    }
  }

  /**
   * Add a date to the index if it doesn't exist
   */
  private static async addDateToIndex(dateStr: string): Promise<void> {
    try {
      const index = await this.getAvailableDates();
      
      if (!index.includes(dateStr)) {
        index.push(dateStr);
        // Sort descending (newest first)
        index.sort((a, b) => b.localeCompare(a));
        
        // Prune old dates
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);
        const cutoffStr = getLocalDateString(cutoffDate.getTime());
        
        const prunedIndex = index.filter(d => d >= cutoffStr);
        
        await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(prunedIndex));
        
        // Also remove old day keys
        const removedDates = index.filter(d => d < cutoffStr);
        for (const oldDate of removedDates) {
          await AsyncStorage.removeItem(`${WINDOW_KEY_PREFIX}${oldDate}`);
        }
      }
    } catch (error) {
      console.error('❌ Error updating stress windows index:', error);
    }
  }

  /**
   * Get all available dates (sorted descending - newest first)
   */
  static async getAvailableDates(): Promise<string[]> {
    try {
      const indexJson = await AsyncStorage.getItem(INDEX_KEY);
      if (!indexJson) {
        return [];
      }
      return JSON.parse(indexJson) as string[];
    } catch (error) {
      console.error('❌ Error loading stress windows index:', error);
      return [];
    }
  }

  /**
   * Get windows for a specific date
   */
  static async getWindowsForDate(dateStr: string): Promise<StressV1_4Window[]> {
    try {
      const dayKey = `${WINDOW_KEY_PREFIX}${dateStr}`;
      const dayJson = await AsyncStorage.getItem(dayKey);
      if (!dayJson) {
        return [];
      }
      const windows = JSON.parse(dayJson) as StressV1_4Window[];
      // Ensure sorted by windowStart
      return windows.sort((a, b) => a.windowStart - b.windowStart);
    } catch (error) {
      console.error('❌ Error loading stress windows for date:', error);
      return [];
    }
  }

  /**
   * Check if a specific date has data
   */
  static async hasDataForDate(dateStr: string): Promise<boolean> {
    const index = await this.getAvailableDates();
    return index.includes(dateStr);
  }

  /**
   * Clear all history (for testing/reset)
   */
  static async clearHistory(): Promise<void> {
    try {
      const index = await this.getAvailableDates();
      
      // Remove all day keys
      for (const dateStr of index) {
        await AsyncStorage.removeItem(`${WINDOW_KEY_PREFIX}${dateStr}`);
      }
      
      // Remove index
      await AsyncStorage.removeItem(INDEX_KEY);
    } catch (error) {
      console.error('❌ Error clearing stress windows history:', error);
    }
  }
}


