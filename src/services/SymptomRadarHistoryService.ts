/**
 * Symptom Radar History Service
 * Manages storage and retrieval of historical symptom radar data
 * Used for temporal smoothing (yesterday's IDI) and gap detection
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SymptomRadarHistory,
  RadarLevel,
  RadarStatus,
} from '../types/symptomRadar';

const RADAR_HISTORY_KEY = 'majestic_symptom_radar_history';
const MAX_HISTORY_DAYS = 60; // Keep 60 days of history for baseline calculations

export class SymptomRadarHistoryService {
  /**
   * Save a radar entry to history
   */
  static async saveEntry(entry: SymptomRadarHistory): Promise<void> {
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

      // Sort by date (newest first for easy access to yesterday)
      trimmedHistory.sort((a, b) => b.date.localeCompare(a.date));

      await AsyncStorage.setItem(RADAR_HISTORY_KEY, JSON.stringify(trimmedHistory));
    } catch (error) {
      console.error('❌ Error saving symptom radar history:', error);
    }
  }

  /**
   * Get all history entries (sorted newest-first)
   */
  static async getHistory(): Promise<SymptomRadarHistory[]> {
    try {
      const stored = await AsyncStorage.getItem(RADAR_HISTORY_KEY);
      if (!stored) {
        return [];
      }
      const history = JSON.parse(stored) as SymptomRadarHistory[];
      // Ensure sorted newest-first
      history.sort((a, b) => b.date.localeCompare(a.date));
      return history;
    } catch (error) {
      console.error('❌ Error loading symptom radar history:', error);
      return [];
    }
  }

  /**
   * Get yesterday's entry (if exists)
   */
  static async getYesterdayEntry(): Promise<SymptomRadarHistory | null> {
    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];

      const history = await this.getHistory();
      return history.find(h => h.date === yesterdayStr) ?? null;
    } catch (error) {
      console.error('❌ Error getting yesterday entry:', error);
      return null;
    }
  }

  /**
   * Get entry for a specific date
   */
  static async getEntryForDate(date: string): Promise<SymptomRadarHistory | null> {
    try {
      const history = await this.getHistory();
      return history.find(h => h.date === date) ?? null;
    } catch (error) {
      console.error('❌ Error getting entry for date:', error);
      return null;
    }
  }

  /**
   * Get history entries for a specific range (in days)
   */
  static async getEntriesForRange(days: number): Promise<SymptomRadarHistory[]> {
    try {
      const history = await this.getHistory();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      const cutoffStr = cutoffDate.toISOString().split('T')[0];

      return history.filter(h => h.date >= cutoffStr);
    } catch (error) {
      console.error('❌ Error getting history for range:', error);
      return [];
    }
  }

  /**
   * Count valid nights in history
   * A night is "valid" if we successfully calculated (any status except failures)
   */
  static countValidNights(history: SymptomRadarHistory[]): number {
    return history.filter(
      h => h.status !== 'insufficient_data' && h.status !== 'frozen_due_to_gap'
    ).length;
  }

  /**
   * Check if there's a data gap in recent history
   * Returns true if 3+ consecutive days are missing/insufficient
   */
  static hasDataGap(history: SymptomRadarHistory[]): boolean {
    // No gap possible if we have fewer than 3 days of history
    // This prevents first-run from being frozen
    if (history.length < 3) return false;

    const CONSECUTIVE_MISSING_THRESHOLD = 3;
    let consecutiveMissing = 0;

    // Check last 7 days for gaps (starting from YESTERDAY, not today)
    const today = new Date();
    for (let i = 1; i <= 7; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(checkDate.getDate() - i);
      const dateStr = checkDate.toISOString().split('T')[0];

      const entry = history.find(h => h.date === dateStr);
      // Count as missing: no entry, insufficient_data, OR frozen_due_to_gap
      if (
        !entry ||
        entry.status === 'insufficient_data' ||
        entry.status === 'frozen_due_to_gap'
      ) {
        consecutiveMissing++;
        if (consecutiveMissing >= CONSECUTIVE_MISSING_THRESHOLD) {
          return true;
        }
      } else {
        consecutiveMissing = 0; // Reset on valid day
      }
    }
    return false;
  }

  /**
   * Check if yesterday had a successful calculation
   */
  static isYesterdayValid(yesterdayEntry: SymptomRadarHistory | null): boolean {
    if (!yesterdayEntry) return false;
    return (
      yesterdayEntry.status !== 'frozen_due_to_gap' &&
      yesterdayEntry.status !== 'insufficient_data'
    );
  }

  /**
   * Get today's date string (YYYY-MM-DD)
   */
  static getTodayDateString(): string {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * Clear all history
   */
  static async clearHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(RADAR_HISTORY_KEY);
    } catch (error) {
      console.error('❌ Error clearing symptom radar history:', error);
    }
  }

  /**
   * Get the most recent valid score for display purposes
   */
  static async getMostRecentValidEntry(): Promise<SymptomRadarHistory | null> {
    try {
      const history = await this.getHistory();
      return (
        history.find(
          h =>
            h.status !== 'insufficient_data' &&
            h.status !== 'frozen_due_to_gap' &&
            h.radarScore !== null
        ) ?? null
      );
    } catch (error) {
      console.error('❌ Error getting most recent valid entry:', error);
      return null;
    }
  }
}











