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

// ============================================================================
// Trend Comparisons
// ============================================================================

/**
 * Today vs previous 7 days average (Sleep, Readiness, Stress)
 * NOTE: Compares today to PREVIOUS 7 days (excludes today from average)
 * entries[0] = today, entries[1..7] = previous 7 days
 */
export function getTrendVsRecentWeek(
  todayScore: number | null,
  history: SignalScoreHistory
): string | null {
  console.log(`[Trend] getTrendVsRecentWeek: signal=${history.signalId}, todayScore=${todayScore}, historyCount=${history.entries.length}`);
  
  // Guard: null score
  if (todayScore === null) {
    console.log('[Trend] Skipping: todayScore is null');
    return null;
  }
  
  // Guard: need at least 4 days (today + 3 previous)
  if (history.entries.length < 4) {
    console.log(`[Trend] Skipping: need 4+ days, have ${history.entries.length}`);
    return null;
  }
  
  // Previous 7 days (EXCLUDING today) - entries[1] through entries[7]
  const prevWeekEntries = history.entries.slice(1, 8);
  if (prevWeekEntries.length < 3) {
    console.log(`[Trend] Skipping: need 3+ prev entries, have ${prevWeekEntries.length}`);
    return null;
  }
  
  const avg = prevWeekEntries.reduce((sum, e) => sum + e.score, 0) / prevWeekEntries.length;
  
  // Guard: division by zero
  if (avg === 0) {
    console.log('[Trend] Skipping: average is 0');
    return null;
  }
  
  const pctChange = ((todayScore - avg) / avg) * 100;
  console.log(`[Trend] todayScore=${todayScore}, avg=${avg.toFixed(1)}, pctChange=${pctChange.toFixed(1)}%`);
  
  if (pctChange >= 5) return `Up ${Math.round(pctChange)}% from your recent week`;
  if (pctChange <= -5) return `Down ${Math.abs(Math.round(pctChange))}% from your recent week`;
  return 'Similar to your recent week';
}

/**
 * 7-day avg vs previous 7-day avg (Physical Effort, Training Load)
 * entries[0..6] = this week, entries[7..13] = last week
 * @param showPercent - true for Physical Effort (%), false for Training Load (ratio)
 */
export function getTrendWeekOverWeek(
  history: SignalScoreHistory,
  showPercent: boolean = true
): string | null {
  console.log(`[Trend] getTrendWeekOverWeek: signal=${history.signalId}, historyCount=${history.entries.length}, showPercent=${showPercent}`);
  
  // Guard: need at least 10 days (7 this week + 3 minimum for last week)
  if (history.entries.length < 10) {
    console.log(`[Trend] Skipping: need 10+ days, have ${history.entries.length}`);
    return null;
  }
  
  const thisWeek = history.entries.slice(0, 7);
  const lastWeek = history.entries.slice(7, 14);
  
  if (lastWeek.length < 3) {
    console.log(`[Trend] Skipping: need 3+ last week entries, have ${lastWeek.length}`);
    return null;
  }
  
  const thisAvg = thisWeek.reduce((sum, e) => sum + e.score, 0) / thisWeek.length;
  const lastAvg = lastWeek.reduce((sum, e) => sum + e.score, 0) / lastWeek.length;
  
  // Guard: division by zero
  if (lastAvg === 0) {
    console.log('[Trend] Skipping: lastAvg is 0');
    return null;
  }
  
  const pctChange = ((thisAvg - lastAvg) / lastAvg) * 100;
  console.log(`[Trend] thisAvg=${thisAvg.toFixed(1)}, lastAvg=${lastAvg.toFixed(1)}, pctChange=${pctChange.toFixed(1)}%`);
  
  if (showPercent) {
    // Physical Effort: show percentage
    if (pctChange >= 5) return `Up ${Math.round(pctChange)}% from last week`;
    if (pctChange <= -5) return `Down ${Math.abs(Math.round(pctChange))}% from last week`;
    return 'Similar to last week';
  } else {
    // Training Load: no percentage (ratio scale)
    if (pctChange >= 10) return 'Higher than last week';
    if (pctChange <= -10) return 'Lower than last week';
    return 'Similar to last week';
  }
}

/**
 * 7-day avg vs 30-day avg (Fitness)
 */
export function getTrendWeekVsMonth(
  history: SignalScoreHistory
): string | null {
  console.log(`[Trend] getTrendWeekVsMonth: signal=${history.signalId}, historyCount=${history.entries.length}`);
  
  // Guard: need at least 14 days
  if (history.entries.length < 14) {
    console.log(`[Trend] Skipping: need 14+ days, have ${history.entries.length}`);
    return null;
  }
  
  const weekEntries = history.entries.slice(0, 7);
  const monthEntries = history.entries.slice(0, Math.min(30, history.entries.length));
  
  const weekAvg = weekEntries.reduce((sum, e) => sum + e.score, 0) / weekEntries.length;
  const monthAvg = monthEntries.reduce((sum, e) => sum + e.score, 0) / monthEntries.length;
  
  if (monthAvg === 0) {
    console.log('[Trend] Skipping: monthAvg is 0');
    return null;
  }
  
  const pctChange = ((weekAvg - monthAvg) / monthAvg) * 100;
  console.log(`[Trend] weekAvg=${weekAvg.toFixed(1)}, monthAvg=${monthAvg.toFixed(1)}, pctChange=${pctChange.toFixed(1)}%`);
  
  if (pctChange >= 3) return 'Up from your monthly average';
  if (pctChange <= -3) return 'Down from your monthly average';
  return 'Consistent with your monthly average';
}

/**
 * 30-day avg PACE vs previous 30-day avg PACE (Majestic Age)
 * NOTE: Compares PACE of aging (not the age itself)
 * Pace: negative = slowing aging (good), positive = accelerating (bad)
 */
export function getTrendPaceMonthOverMonth(
  history: SignalScoreHistory
): string | null {
  console.log(`[Trend] getTrendPaceMonthOverMonth: signal=${history.signalId}, historyCount=${history.entries.length}`);
  
  // Guard: need at least 45 days of pace history
  if (history.entries.length < 45) {
    console.log(`[Trend] Skipping: need 45+ days, have ${history.entries.length}`);
    return null;
  }
  
  const thisMonth = history.entries.slice(0, 30);
  const lastMonth = history.entries.slice(30, 60);
  
  if (lastMonth.length < 15) {
    console.log(`[Trend] Skipping: need 15+ last month entries, have ${lastMonth.length}`);
    return null;
  }
  
  // Average pace this month vs last month
  const thisPaceAvg = thisMonth.reduce((sum, e) => sum + e.score, 0) / thisMonth.length;
  const lastPaceAvg = lastMonth.reduce((sum, e) => sum + e.score, 0) / lastMonth.length;
  
  // Pace interpretation:
  // - Negative pace = slowing aging (GOOD)
  // - Positive pace = accelerating aging (BAD)
  // - Lower this month than last month = IMPROVING
  const paceChange = thisPaceAvg - lastPaceAvg;
  console.log(`[Trend] thisPaceAvg=${thisPaceAvg.toFixed(3)}, lastPaceAvg=${lastPaceAvg.toFixed(3)}, paceChange=${paceChange.toFixed(3)}`);
  
  // Use threshold of 0.02 (pace values typically range -0.1 to +0.1)
  if (paceChange < -0.02) return 'Improving from last month';
  if (paceChange > 0.02) return 'Elevated compared to last month';
  return 'Stable from last month';
}

