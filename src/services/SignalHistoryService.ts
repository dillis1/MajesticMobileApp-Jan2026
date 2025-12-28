/**
 * Signal History Service
 * 
 * Manages 365-day rolling score history for all signals.
 * Used for score-level baseline comparisons in interpretations.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SignalId,
  SignalScoreEntry,
  SignalScoreHistory,
  SignalHistoryStats,
  BASELINE_CONFIGS,
  getHistoryStorageKey,
} from '../types/signalHistory';
import { RelativePosition, DataStatus } from '../types/signalInterpretation';

// ============================================================================
// History Storage
// ============================================================================

/**
 * Load history for a signal from storage
 */
export async function loadHistory(signalId: SignalId): Promise<SignalScoreHistory> {
  try {
    const key = getHistoryStorageKey(signalId);
    const stored = await AsyncStorage.getItem(key);
    
    if (stored) {
      return JSON.parse(stored) as SignalScoreHistory;
    }
  } catch (error) {
    console.warn(`[SignalHistory] Failed to load history for ${signalId}:`, error);
  }
  
  // Return empty history
  return createEmptyHistory(signalId);
}

/**
 * Save history for a signal to storage
 */
export async function saveHistory(signalId: SignalId, history: SignalScoreHistory): Promise<void> {
  try {
    const key = getHistoryStorageKey(signalId);
    await AsyncStorage.setItem(key, JSON.stringify(history));
  } catch (error) {
    console.error(`[SignalHistory] Failed to save history for ${signalId}:`, error);
  }
}

/**
 * Create empty history for a signal
 */
function createEmptyHistory(signalId: SignalId): SignalScoreHistory {
  return {
    signalId,
    entries: [],
    stats: {
      mean365d: 0,
      median365d: 0,
      sd365d: 0,
      count: 0,
    },
    lastUpdated: new Date().toISOString(),
  };
}

// ============================================================================
// History Updates
// ============================================================================

/**
 * Check if we should write to history (gating rules)
 */
export function shouldWriteToHistory(
  signalId: SignalId,
  dataStatus: DataStatus,
  score: number | null
): boolean {
  // Rule 1: Skip null scores
  if (score === null) return false;
  
  // Rule 2: Skip non-active statuses (except Training Load which has no status)
  if (signalId !== 'trainingLoad' && dataStatus !== 'active') {
    return false;
  }
  
  return true;
}

/**
 * Check if Training Load metrics are valid for history writing
 */
export function shouldWriteTrainingLoadToHistory(
  loadRatio: number | null | undefined
): boolean {
  if (loadRatio === null || loadRatio === undefined) return false;
  if (typeof loadRatio !== 'number') return false;
  if (!isFinite(loadRatio)) return false;
  if (loadRatio <= 0) return false;
  return true;
}

/**
 * Save a score to history (upsert-by-date semantics)
 */
export async function saveScoreToHistory(
  signalId: SignalId,
  entry: SignalScoreEntry
): Promise<void> {
  const history = await loadHistory(signalId);
  
  // Remove existing entry for same date (upsert)
  const filtered = history.entries.filter(e => e.date !== entry.date);
  
  // Add new entry
  filtered.push(entry);
  
  // Sort by date DESC
  filtered.sort((a, b) => b.date.localeCompare(a.date));
  
  // Prune entries older than 365 days
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 365);
  const cutoffStr = cutoff.toISOString().split('T')[0];
  
  history.entries = filtered.filter(e => e.date >= cutoffStr);
  
  // Recalculate stats
  history.stats = calculateStats(history.entries);
  history.lastUpdated = new Date().toISOString();
  
  // Save
  await saveHistory(signalId, history);
}

/**
 * Calculate statistics from entries
 */
function calculateStats(entries: SignalScoreEntry[]): SignalHistoryStats {
  if (entries.length === 0) {
    return { mean365d: 0, median365d: 0, sd365d: 0, count: 0 };
  }
  
  const scores = entries.map(e => e.score);
  const count = scores.length;
  
  // Mean
  const sum = scores.reduce((a, b) => a + b, 0);
  const mean365d = sum / count;
  
  // Median
  const sorted = [...scores].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median365d = sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
  
  // Standard deviation
  const squaredDiffs = scores.map(s => Math.pow(s - mean365d, 2));
  const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / count;
  const sd365d = Math.sqrt(avgSquaredDiff);
  
  return { mean365d, median365d, sd365d, count };
}

// ============================================================================
// Baseline Comparison
// ============================================================================

/**
 * Get score relative to baseline using signal-specific thresholds
 */
export function getScoreRelativeToBaseline(
  signalId: SignalId,
  currentScore: number,
  history: SignalScoreHistory
): RelativePosition {
  // Guard 1: Not enough history
  if (history.stats.count < 14) {
    return 'typical';
  }
  
  const config = BASELINE_CONFIGS[signalId];
  const mean = history.stats.mean365d;
  
  // Training Load: Use ratio-based comparison (values cluster around ~1.0)
  if (config.useRatioBased && config.ratioBand) {
    // Guard: Invalid mean would cause Infinity/NaN
    if (!mean || mean <= 0 || !isFinite(mean)) {
      return 'typical';
    }
    const deviation = Math.abs(currentScore - mean) / mean;
    if (deviation < config.ratioBand) return 'typical';
    return currentScore < mean ? 'lower' : 'higher';
  }
  
  // All other signals: Use SD-based comparison
  const sd = history.stats.sd365d;
  
  // Guard 2: Low variance - treat as typical
  if (sd < config.minSD) {
    return 'typical';
  }
  
  const threshold = 0.5 * sd;
  if (currentScore < mean - threshold) return 'lower';
  if (currentScore > mean + threshold) return 'higher';
  return 'typical';
}

/**
 * Get relative position text for body copy
 */
export function getRelativeText(position: RelativePosition): string {
  switch (position) {
    case 'lower':
      return ' and lower than your typical range';
    case 'higher':
      return ' and higher than your typical range';
    case 'typical':
    default:
      return '';
  }
}

// ============================================================================
// Score Saving Helpers (called after interpretation is computed)
// ============================================================================

/**
 * Save today's score to history (called from interpretation functions)
 */
export async function saveTodayScore(
  signalId: SignalId,
  score: number,
  bucket: string,
  dataStatus: DataStatus
): Promise<void> {
  // Gate by dataStatus (active only, except Training Load)
  if (!shouldWriteToHistory(signalId, dataStatus, score)) {
    return;
  }
  
  const today = new Date().toISOString().split('T')[0];
  
  await saveScoreToHistory(signalId, {
    date: today,
    score,
    bucket,
  });
}

/**
 * Save Training Load score (uses different gating logic)
 */
export async function saveTrainingLoadScore(
  loadRatio: number | null | undefined,
  bucket: string
): Promise<void> {
  if (!shouldWriteTrainingLoadToHistory(loadRatio)) {
    return;
  }
  
  const today = new Date().toISOString().split('T')[0];
  
  await saveScoreToHistory('trainingLoad', {
    date: today,
    score: loadRatio!,
    bucket,
  });
}

