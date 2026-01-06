import AsyncStorage from '@react-native-async-storage/async-storage';

const BASELINE_HISTORY_KEY = 'majestic_readiness_baseline_history';
const MAX_HISTORY_DAYS = 30; // Keep 30 days for buffer beyond 14-day median
const MIN_DAYS_FOR_BASELINE = 3; // Minimum days needed to calculate baseline

export interface NightlyMetrics {
  date: string;        // YYYY-MM-DD
  rhr: number | null;  // Resting Heart Rate (bpm)
  rmssd: number | null; // HRV RMSSD (ms)
  ttn: number | null;  // Time to Nadir (hours)
}

export interface Baselines {
  rhr: number | null;    // 14-day median RHR (null if insufficient history)
  rmssd: number | null;  // 14-day median RMSSD (null if insufficient history)
  ttn: number | null;    // 14-day median TTN (null if insufficient history)
}

/**
 * Get local date string (YYYY-MM-DD) from a timestamp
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

/**
 * Calculate median of an array of numbers
 */
function calculateMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  
  if (sorted.length % 2 === 0) {
    // Even count: average of two middle values
    return (sorted[mid - 1] + sorted[mid]) / 2;
  } else {
    // Odd count: middle value
    return sorted[mid];
  }
}

export class ReadinessBaselineService {
  /**
   * Save nightly metrics to history (upsert behavior)
   * Replaces any existing entry for the same date
   */
  static async saveNightlyMetrics(metrics: NightlyMetrics): Promise<void> {
    try {
      const history = await this.getHistory();
      
      // Remove any existing entry for the same date (upsert behavior)
      const filteredHistory = history.filter(h => h.date !== metrics.date);
      filteredHistory.push(metrics);
      
      // Remove entries older than MAX_HISTORY_DAYS
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);
      const cutoffStr = getLocalDateString(cutoffDate.getTime());
      
      const trimmedHistory = filteredHistory.filter(h => h.date >= cutoffStr);
      
      // Sort by date (oldest first)
      trimmedHistory.sort((a, b) => a.date.localeCompare(b.date));
      
      await AsyncStorage.setItem(BASELINE_HISTORY_KEY, JSON.stringify(trimmedHistory));
    } catch (error) {
      console.error('❌ Error saving nightly metrics:', error);
    }
  }

  /**
   * Get 14-day rolling median baselines (excluding today)
   * Returns null for metrics with insufficient history (< 3 valid days)
   */
  static async getBaselines(): Promise<Baselines> {
    try {
      const history = await this.getHistory();
      const today = getTodayDateString();
      
      // Get last 14 days excluding today
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 14);
      const cutoffStr = getLocalDateString(cutoffDate.getTime());
      
      const relevantHistory = history.filter(h => 
        h.date >= cutoffStr && h.date !== today
      );
      
      // Extract non-null values for each metric
      const rhrValues = relevantHistory
        .map(h => h.rhr)
        .filter((v): v is number => v !== null);
      
      const rmssdValues = relevantHistory
        .map(h => h.rmssd)
        .filter((v): v is number => v !== null);
      
      const ttnValues = relevantHistory
        .map(h => h.ttn)
        .filter((v): v is number => v !== null);
      
      // Calculate medians (null if insufficient data)
      return {
        rhr: rhrValues.length >= MIN_DAYS_FOR_BASELINE ? calculateMedian(rhrValues) : null,
        rmssd: rmssdValues.length >= MIN_DAYS_FOR_BASELINE ? calculateMedian(rmssdValues) : null,
        ttn: ttnValues.length >= MIN_DAYS_FOR_BASELINE ? calculateMedian(ttnValues) : null,
      };
    } catch (error) {
      console.error('❌ Error getting baselines:', error);
      return { rhr: null, rmssd: null, ttn: null };
    }
  }

  /**
   * Get all nightly metrics history
   * Returns entries sorted by date (oldest first)
   */
  static async getHistory(): Promise<NightlyMetrics[]> {
    try {
      const stored = await AsyncStorage.getItem(BASELINE_HISTORY_KEY);
      if (!stored) {
        return [];
      }
      return JSON.parse(stored) as NightlyMetrics[];
    } catch (error) {
      console.error('❌ Error loading nightly metrics history:', error);
      return [];
    }
  }

  /**
   * Get today's local date string (exported for use in hooks)
   */
  static getTodayDateString(): string {
    return getTodayDateString();
  }

  /**
   * Clear all history (for testing/reset purposes)
   */
  static async clearHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(BASELINE_HISTORY_KEY);
    } catch (error) {
      console.error('❌ Error clearing nightly metrics history:', error);
    }
  }
}


