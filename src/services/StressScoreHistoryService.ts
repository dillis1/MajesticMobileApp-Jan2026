/**
 * Stress Score History Service
 * Manages storage and retrieval of historical stress score data
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STRESS_HISTORY_KEY = 'majestic_stress_score_history';
const MAX_HISTORY_DAYS = 30; // Keep 30 days of history

export interface StressScoreHistoryEntry {
  timestamp: string; // ISO timestamp
  stressScore: number;
  heartRate: number;
  hrv: number;
  temperature: number;
  steps: number;
}

export class StressScoreHistoryService {
  /**
   * Save a stress score entry to history
   */
  static async saveStressScore(data: {
    stressScore: number;
    heartRate: number;
    hrv: number;
    temperature: number;
    steps: number;
  }): Promise<void> {
    try {
      const entry: StressScoreHistoryEntry = {
        timestamp: new Date().toISOString(),
        ...data,
      };

      const history = await this.getHistory();
      history.push(entry);

      // Remove entries older than MAX_HISTORY_DAYS
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);
      
      const filteredHistory = history.filter(entry => {
        const entryDate = new Date(entry.timestamp);
        return entryDate >= cutoffDate;
      });

      // Sort by timestamp (oldest first)
      filteredHistory.sort((a, b) => 
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

      await AsyncStorage.setItem(STRESS_HISTORY_KEY, JSON.stringify(filteredHistory));
      console.log(`✅ Saved stress score to history. Total entries: ${filteredHistory.length}`);
    } catch (error) {
      console.error('❌ Error saving stress score history:', error);
    }
  }

  /**
   * Get stress score history
   */
  static async getHistory(): Promise<StressScoreHistoryEntry[]> {
    try {
      const stored = await AsyncStorage.getItem(STRESS_HISTORY_KEY);
      if (!stored) {
        return [];
      }
      const history = JSON.parse(stored) as StressScoreHistoryEntry[];
      return history;
    } catch (error) {
      console.error('❌ Error loading stress score history:', error);
      return [];
    }
  }

  /**
   * Get stress score history for a specific date range
   */
  static async getHistoryForRange(
    days: number = 7
  ): Promise<StressScoreHistoryEntry[]> {
    try {
      const history = await this.getHistory();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      
      return history.filter(entry => {
        const entryDate = new Date(entry.timestamp);
        return entryDate >= cutoffDate;
      });
    } catch (error) {
      console.error('❌ Error getting stress score history for range:', error);
      return [];
    }
  }

  /**
   * Clear all history
   */
  static async clearHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STRESS_HISTORY_KEY);
      console.log('✅ Cleared stress score history');
    } catch (error) {
      console.error('❌ Error clearing stress score history:', error);
    }
  }

  /**
   * Calculate linear regression for trendline
   */
  static calculateTrendline(
    entries: StressScoreHistoryEntry[]
  ): { slope: number; intercept: number } | null {
    if (entries.length < 2) {
      return null;
    }

    // Use indices as x values (0, 1, 2, ...)
    const x = entries.map((_, i) => i);
    const y = entries.map(entry => entry.stressScore);

    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }
}

