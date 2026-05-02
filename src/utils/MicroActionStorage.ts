import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LibraryCadence } from '../types/libraryCommon';
import type { SelectedActionMeta } from '../types/libraryAction';

// ---------- AsyncStorage key schema ----------
//
// micro:seen_actions                              → string[]
// micro:history:{YYYY-MM-DD}:{action_id}         → ActionRecord
// micro:summary:{action_id}:{YYYY-MM-DD}         → DailySummary
// micro:last_shown:{action_id}                   → YYYY-MM-DD
// micro:weekly:{monday-date}:{tile}              → number  (primary-slot only)
// micro:weekly_skips:{monday-date}:{subcatId}    → number
// micro:variant:{action_id}                      → number
// micro:retired                                  → string[]
// micro:daily_build:{buildKey}                   → serialised BuildResult
//   buildKey = {plan_date}_{profileFilterKey}
//   Old entries for prior profile states or days accumulate; cleanup deferred.

// ---------- Types ----------

interface ActionRecord {
  action_id: string;
  tile: string;
  subcategory_id: string;
  cadence: LibraryCadence;
  level_shown: 0 | 1 | 2;
  completed_level: 0 | 1 | 2 | null;
  variant_index: number;
  shown_at: string;        // YYYY-MM-DD local
  completed_at: string | null;
  skipped_at: string | null;
}

interface DailySummary {
  shown: number;
  completed: number;
  skipped: number;
}

export interface ScoringContext {
  seenActionIds: string[];
  todayRecords: Record<string, ActionRecord>;
  todaySummaries: Record<string, DailySummary>;
  lastShownDates: Record<string, string>;       // action_id → YYYY-MM-DD
  weeklyTileCounts: Record<string, number>;     // tile → count (primary slot only)
  weeklySubcategorySkips: Record<string, number>; // subcatId → skip count this week
  lastVariantIndex: Record<string, number>;     // action_id → last variant shown
  retiredIds: string[];
  loadedAt: string;                             // YYYY-MM-DD local
}

// Tile types known to the library (used for weekly tile count keys)
const TILE_IDS = [
  'breathing', 'hydration', 'sleep', 'mindfulness',
  'exercise', 'recovery', 'stress', 'nutrition', 'lifestyle',
];

// ---------- Date helpers ----------

/** Returns YYYY-MM-DD in local time */
export function getLocalDateString(): string {
  return new Date().toLocaleDateString('en-CA');
}

/**
 * Returns the Monday of the current ISO week as YYYY-MM-DD (local time).
 * Used as the weekly counter key so counts reset on Monday boundaries.
 */
export function getWeekKey(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 1=Mon, …
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  return monday.toLocaleDateString('en-CA');
}

/** Days remaining in the current ISO week (Mon=7, Tue=6, …, Sun=1) */
export function remainingDaysInISOWeek(): number {
  const day = new Date().getDay();
  return day === 0 ? 1 : 8 - day;
}

// ---------- ScoringContext loader (2 async ops total) ----------

/**
 * Load all scoring data needed for action selection.
 * subcategoryIds is passed by the caller (MicroActionSelector) so this module
 * stays decoupled from the library JSON — no circular import risk.
 */
export async function loadScoringContext(subcategoryIds: string[]): Promise<ScoringContext> {
  const today = getLocalDateString();
  const weekKey = getWeekKey();

  // Op 1: seen action index
  const seenRaw = await AsyncStorage.getItem('micro:seen_actions');
  const seenActionIds: string[] = seenRaw ? JSON.parse(seenRaw) : [];

  // Op 2: multiGet everything else in one call
  const keys: string[] = [
    'micro:retired',
    ...seenActionIds.map(id => `micro:history:${today}:${id}`),
    ...seenActionIds.map(id => `micro:summary:${id}:${today}`),
    ...seenActionIds.map(id => `micro:last_shown:${id}`),
    ...seenActionIds.map(id => `micro:variant:${id}`),
    ...TILE_IDS.map(tile => `micro:weekly:${weekKey}:${tile}`),
    ...subcategoryIds.map(s => `micro:weekly_skips:${weekKey}:${s}`),
  ];

  const pairs = await AsyncStorage.multiGet(keys);
  const map = new Map<string, string | null>(pairs);

  const parse = <T>(key: string, fallback: T): T => {
    const v = map.get(key);
    if (!v) return fallback;
    try { return JSON.parse(v); } catch { return fallback; }
  };

  const todayRecords: Record<string, ActionRecord> = {};
  const todaySummaries: Record<string, DailySummary> = {};
  const lastShownDates: Record<string, string> = {};
  const lastVariantIndex: Record<string, number> = {};

  for (const id of seenActionIds) {
    const rec = parse<ActionRecord | null>(`micro:history:${today}:${id}`, null);
    if (rec) todayRecords[id] = rec;

    const sum = parse<DailySummary | null>(`micro:summary:${id}:${today}`, null);
    if (sum) todaySummaries[id] = sum;

    const lastShown = map.get(`micro:last_shown:${id}`);
    if (lastShown) lastShownDates[id] = lastShown;

    const variantRaw = map.get(`micro:variant:${id}`);
    if (variantRaw !== null && variantRaw !== undefined) {
      const v = parseInt(variantRaw, 10);
      if (!isNaN(v)) lastVariantIndex[id] = v;
    }
  }

  const weeklyTileCounts: Record<string, number> = {};
  for (const tile of TILE_IDS) {
    const raw = map.get(`micro:weekly:${weekKey}:${tile}`);
    weeklyTileCounts[tile] = raw ? parseInt(raw, 10) || 0 : 0;
  }

  const weeklySubcategorySkips: Record<string, number> = {};
  for (const s of subcategoryIds) {
    const raw = map.get(`micro:weekly_skips:${weekKey}:${s}`);
    weeklySubcategorySkips[s] = raw ? parseInt(raw, 10) || 0 : 0;
  }

  const retiredIds: string[] = parse<string[]>('micro:retired', []);

  return {
    seenActionIds,
    todayRecords,
    todaySummaries,
    lastShownDates,
    weeklyTileCounts,
    weeklySubcategorySkips,
    lastVariantIndex,
    retiredIds,
    loadedAt: today,
  };
}

// ---------- Synchronous read helpers (operate on ScoringContext) ----------

/**
 * Days since the action was last shown to the user.
 * Returns Infinity if never shown (action not in seen list or no last_shown key).
 * Parses dates as local midnight (new Date(y, m-1, d)) to avoid UTC off-by-one
 * in UTC+ time zones.
 */
export function getDaysSinceLastShown(actionId: string, ctx: ScoringContext): number {
  const lastShown = ctx.lastShownDates[actionId];
  if (!lastShown) return Infinity;
  const parseLocal = (s: string): number => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  const diff = parseLocal(ctx.loadedAt) - parseLocal(lastShown);
  return Math.floor(diff / 86_400_000);
}

/** How many times the user has skipped this subcategory this ISO week. */
export function getSkipsThisWeek(subcategoryId: string, ctx: ScoringContext): number {
  return ctx.weeklySubcategorySkips[subcategoryId] ?? 0;
}

/** How many times this tile has appeared as primary this ISO week. */
export function getAppearancesThisWeek(tile: string, ctx: ScoringContext): number {
  return ctx.weeklyTileCounts[tile] ?? 0;
}

/**
 * Index of the last copy_variant shown for this action.
 * Returns -1 if never shown — caller should rotate: (lastIdx + 1) % variantCount.
 */
export function getLastVariantIndex(actionId: string, ctx: ScoringContext): number {
  return ctx.lastVariantIndex[actionId] ?? -1;
}

/** True if the action has been permanently retired (e.g. one_time action completed). */
export function isRetired(actionId: string, ctx: ScoringContext): boolean {
  return ctx.retiredIds.includes(actionId);
}

// ---------- Private write helpers ----------

async function incrementCounter(key: string): Promise<void> {
  const raw = await AsyncStorage.getItem(key);
  const current = raw ? parseInt(raw, 10) || 0 : 0;
  await AsyncStorage.setItem(key, String(current + 1));
}

async function readSummary(key: string): Promise<DailySummary> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return { shown: 0, completed: 0, skipped: 0 };
  try { return JSON.parse(raw); } catch { return { shown: 0, completed: 0, skipped: 0 }; }
}

async function readRecord(key: string): Promise<ActionRecord | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function addToRetired(actionId: string): Promise<void> {
  const raw = await AsyncStorage.getItem('micro:retired');
  const retired: string[] = raw ? JSON.parse(raw) : [];
  if (!retired.includes(actionId)) {
    await AsyncStorage.setItem('micro:retired', JSON.stringify([...retired, actionId]));
  }
}

/**
 * Record a single action as shown.
 * Idempotent — skips if ActionRecord.shown_at is already set for today.
 * This prevents double-writing when a profile change triggers a second build
 * that includes some of the same actions as the first build.
 */
async function recordShownCore(meta: SelectedActionMeta): Promise<void> {
  const today = getLocalDateString();
  const histKey = `micro:history:${today}:${meta.actionId}`;

  // Idempotency check
  const existing = await readRecord(histKey);
  if (existing?.shown_at === today) return;

  const record: ActionRecord = {
    action_id: meta.actionId,
    tile: meta.tile,
    subcategory_id: meta.subcategoryId,
    cadence: meta.cadence,
    level_shown: meta.levelShown,
    completed_level: null,
    variant_index: meta.variantIndex,
    shown_at: today,
    completed_at: null,
    skipped_at: null,
  };
  await AsyncStorage.setItem(histKey, JSON.stringify(record));

  // DailySummary.shown
  const summaryKey = `micro:summary:${meta.actionId}:${today}`;
  const summary = await readSummary(summaryKey);
  summary.shown += 1;
  await AsyncStorage.setItem(summaryKey, JSON.stringify(summary));

  // Cross-day recency key — enables getDaysSinceLastShown across days
  await AsyncStorage.setItem(`micro:last_shown:${meta.actionId}`, today);

  // Variant index
  await AsyncStorage.setItem(`micro:variant:${meta.actionId}`, String(meta.variantIndex));
}

/**
 * Appends truly new action IDs to the seen_actions index.
 * Reads existing list first to deduplicate — prevents bloat when an action
 * re-appears after its cooldown expires.
 */
async function appendToSeenActions(newIds: string[]): Promise<void> {
  const raw = await AsyncStorage.getItem('micro:seen_actions');
  const existing: string[] = raw ? JSON.parse(raw) : [];
  const existingSet = new Set(existing);
  const toAdd = newIds.filter(id => !existingSet.has(id));
  if (toAdd.length === 0) return;
  await AsyncStorage.setItem('micro:seen_actions', JSON.stringify([...existing, ...toAdd]));
}

// ---------- Public write functions ----------

/**
 * Record all 9 selected actions (3 tiles × 3 slots) as shown.
 *
 * Must be awaited before rendering so that recordSkipped / recordCompleted
 * never read unwritten ActionRecords. Never rejects — failures are caught
 * and logged; tiles still render with incomplete history.
 *
 * recordShownCore is idempotent, so if this is called twice (e.g. because
 * a profile change triggered a second build), shared actions are not double-written.
 */
export async function recordShownBatch(meta: SelectedActionMeta[]): Promise<void> {
  try {
    // Parallel writes per action — up to 9 concurrent
    await Promise.all(meta.map(m => recordShownCore(m)));

    // Weekly tile count — increment once per tile using primary slot only.
    // Counting all 3 slots would triple the count and fire repetition_penalty too soon.
    const weekKey = getWeekKey();
    const primaryMeta = meta.filter(m => m.slot === 'primary');
    await Promise.all(
      primaryMeta.map(m => incrementCounter(`micro:weekly:${weekKey}:${m.tile}`)),
    );

    // Append new IDs sequentially to avoid lost-write race (up to 9 concurrent writes
    // to seen_actions would all read the same list and clobber each other).
    const uniqueIds = [...new Set(meta.map(m => m.actionId))];
    await appendToSeenActions(uniqueIds);
  } catch (e) {
    console.warn('[MicroActionStorage] recordShownBatch failed:', e);
    // Non-fatal: tiles still render; history is incomplete for this session.
  }
}

/**
 * Record an action as completed by the user.
 * Idempotent per actionId:date — tap-twice safe.
 * Auto-retires one_time actions after first completion.
 */
export async function recordCompleted(
  actionId: string,
  tile: string,
  cadence: LibraryCadence,
  level: 0 | 1 | 2,
): Promise<void> {
  const today = getLocalDateString();
  const summaryKey = `micro:summary:${actionId}:${today}`;
  const summary = await readSummary(summaryKey);
  if (summary.completed > 0) return; // already recorded today

  summary.completed += 1;
  await AsyncStorage.setItem(summaryKey, JSON.stringify(summary));

  const histKey = `micro:history:${today}:${actionId}`;
  const record = await readRecord(histKey);
  if (record) {
    record.completed_level = level;
    record.completed_at = new Date().toISOString();
    await AsyncStorage.setItem(histKey, JSON.stringify(record));
  }

  if (cadence === 'one_time') await addToRetired(actionId);
}

// ---------- Daily build cache ----------

/**
 * Persist a BuildResult for the current day so re-opens and navigations
 * on the same day load instantly without re-running selection.
 *
 * buildKey must include both plan_date and profileFilterKey so that a profile
 * change (e.g. adding a condition) produces a miss and triggers a fresh build
 * rather than returning an old build that may include contraindicated actions.
 *
 * Accepts `unknown` to avoid a circular import with libraryAction.ts.
 * The caller (DailyPlanScreen) casts the loaded value to BuildResult.
 */
export async function saveDailyBuild(buildKey: string, result: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(`micro:daily_build:${buildKey}`, JSON.stringify(result));
  } catch (_) {
    // Non-fatal — next open will rebuild cleanly
  }
}

/**
 * Load a persisted BuildResult. Returns null on miss or parse error;
 * a parse error is treated as a cache miss and the caller will rebuild,
 * overwriting the corrupted entry.
 */
export async function loadDailyBuild(buildKey: string): Promise<unknown | null> {
  try {
    const raw = await AsyncStorage.getItem(`micro:daily_build:${buildKey}`);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

/**
 * Record an action as skipped by the user.
 * subcategoryId is passed directly from the UIOption (not read from storage)
 * to avoid any dependency on recordShownCore having completed.
 */
export async function recordSkipped(
  actionId: string,
  _tile: string,
  subcategoryId: string,
): Promise<void> {
  const today = getLocalDateString();

  const summaryKey = `micro:summary:${actionId}:${today}`;
  const summary = await readSummary(summaryKey);
  summary.skipped += 1;
  await AsyncStorage.setItem(summaryKey, JSON.stringify(summary));

  const histKey = `micro:history:${today}:${actionId}`;
  const record = await readRecord(histKey);
  if (record) {
    record.skipped_at = new Date().toISOString();
    await AsyncStorage.setItem(histKey, JSON.stringify(record));
  }

  // Weekly subcategory skip counter — enables getSkipsThisWeek() across days
  const weekKey = getWeekKey();
  await incrementCounter(`micro:weekly_skips:${weekKey}:${subcategoryId}`);
}
