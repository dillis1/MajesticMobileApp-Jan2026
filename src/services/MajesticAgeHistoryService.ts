/**
 * Majestic Age History Service
 *
 * Stores daily { date, age_years } entries so the web sync can push
 * a historical time-series of biological age. On first sync only
 * today's value exists; history accumulates daily.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'majestic_age_years_history';
const MAX_HISTORY_DAYS = 365;

export interface MajesticAgeHistoryEntry {
  date: string;       // YYYY-MM-DD
  age_years: number;  // Biological age (unrounded float)
}

export class MajesticAgeHistoryService {
  static async saveEntry(entry: MajesticAgeHistoryEntry): Promise<void> {
    try {
      const history = await this.getHistory();
      const filtered = history.filter(h => h.date !== entry.date);
      filtered.push(entry);

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - MAX_HISTORY_DAYS);
      const cutoffStr = cutoff.toISOString().split('T')[0];
      const trimmed = filtered.filter(h => h.date >= cutoffStr);

      trimmed.sort((a, b) => a.date.localeCompare(b.date));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch (error) {
      console.error('[MajesticAgeHistory] Error saving entry:', error);
    }
  }

  static async getHistory(): Promise<MajesticAgeHistoryEntry[]> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const history = JSON.parse(stored) as MajesticAgeHistoryEntry[];
      return history.sort((a, b) => a.date.localeCompare(b.date));
    } catch (error) {
      console.error('[MajesticAgeHistory] Error loading history:', error);
      return [];
    }
  }

  static async clearHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('[MajesticAgeHistory] Error clearing history:', error);
    }
  }
}
