/**
 * MicroActionStorage — comprehensive unit tests
 *
 * Tests every exported function: date helpers, loadScoringContext,
 * all write functions (recordShownBatch, recordCompleted, recordSkipped),
 * and all synchronous read helpers that operate on ScoringContext.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ── AsyncStorage mock (in-memory) ──────────────────────────────────────────
const store: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn((k: string) => Promise.resolve(store[k] ?? null)),
  setItem: jest.fn((k: string, v: string) => {
    store[k] = v;
    return Promise.resolve();
  }),
  multiGet: jest.fn((keys: string[]) =>
    Promise.resolve(keys.map(k => [k, store[k] ?? null] as [string, string | null])),
  ),
  removeItem: jest.fn((k: string) => {
    delete store[k];
    return Promise.resolve();
  }),
}));

// ── Date freeze helpers ────────────────────────────────────────────────────
// We freeze time to a known Wednesday so date-dependent logic is deterministic.
// 2024-01-10 is a Wednesday.
const FIXED_DATE = new Date('2024-01-10T12:00:00.000'); // Wednesday

beforeEach(() => {
  // Clear store and all mocks before each test
  Object.keys(store).forEach(k => delete store[k]);
  jest.clearAllMocks();
  // Freeze Date to Wednesday 2024-01-10
  jest.useFakeTimers();
  jest.setSystemTime(FIXED_DATE);
});

afterEach(() => {
  jest.useRealTimers();
});

import {
  getLocalDateString,
  getWeekKey,
  remainingDaysInISOWeek,
  loadScoringContext,
  getDaysSinceLastShown,
  getSkipsThisWeek,
  getAppearancesThisWeek,
  getLastVariantIndex,
  isRetired,
  recordShownBatch,
  recordCompleted,
  recordSkipped,
  saveDailyBuild,
  loadDailyBuild,
} from '../MicroActionStorage';
import type { SelectedActionMeta } from '../../types/libraryAction';

// ── Helpers ────────────────────────────────────────────────────────────────

function makeMeta(overrides: Partial<SelectedActionMeta> = {}): SelectedActionMeta {
  return {
    actionId: 'test_action_1',
    tile: 'sleep',
    subcategoryId: 'sleep_wind_down',
    cadence: 'daily',
    levelShown: 0,
    variantIndex: 0,
    slot: 'primary',
    ...overrides,
  };
}

const SUBCATS = ['sleep_wind_down', 'breathing_box', 'nutrition_fiber_gut_health'];

// ── Date helpers ───────────────────────────────────────────────────────────

describe('getLocalDateString', () => {
  it('returns YYYY-MM-DD format', () => {
    const result = getLocalDateString();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns 2024-01-10 for the frozen date', () => {
    expect(getLocalDateString()).toBe('2024-01-10');
  });
});

describe('getWeekKey', () => {
  it('returns Monday of the current week for a Wednesday', () => {
    // 2024-01-10 is Wednesday; Monday is 2024-01-08
    expect(getWeekKey()).toBe('2024-01-08');
  });

  it('returns today for a Monday', () => {
    jest.setSystemTime(new Date('2024-01-08T12:00:00.000')); // Monday
    expect(getWeekKey()).toBe('2024-01-08');
  });

  it('returns prior Monday for a Sunday', () => {
    jest.setSystemTime(new Date('2024-01-14T12:00:00.000')); // Sunday
    expect(getWeekKey()).toBe('2024-01-08');
  });

  it('returns prior Monday for a Saturday', () => {
    jest.setSystemTime(new Date('2024-01-13T12:00:00.000')); // Saturday
    expect(getWeekKey()).toBe('2024-01-08');
  });
});

describe('remainingDaysInISOWeek', () => {
  it('returns 5 for Wednesday (Wed→Sun = 5)', () => {
    // getDay() = 3 (Wednesday) → 8 - 3 = 5
    expect(remainingDaysInISOWeek()).toBe(5);
  });

  it('returns 7 for Monday', () => {
    jest.setSystemTime(new Date('2024-01-08T12:00:00.000'));
    expect(remainingDaysInISOWeek()).toBe(7);
  });

  it('returns 1 for Sunday', () => {
    jest.setSystemTime(new Date('2024-01-14T12:00:00.000'));
    expect(remainingDaysInISOWeek()).toBe(1);
  });

  it('never returns 0', () => {
    // All days should return >= 1
    for (let d = 7; d <= 14; d++) {
      jest.setSystemTime(new Date(`2024-01-${d.toString().padStart(2, '0')}T12:00:00.000`));
      expect(remainingDaysInISOWeek()).toBeGreaterThanOrEqual(1);
    }
  });
});

// ── loadScoringContext (empty store) ───────────────────────────────────────

describe('loadScoringContext — empty store', () => {
  it('returns empty seenActionIds', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.seenActionIds).toEqual([]);
  });

  it('returns empty todayRecords', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.todayRecords).toEqual({});
  });

  it('returns empty retiredIds', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.retiredIds).toEqual([]);
  });

  it('returns zero weeklyTileCounts', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.weeklyTileCounts['sleep']).toBe(0);
    expect(ctx.weeklyTileCounts['exercise']).toBe(0);
  });

  it('returns zero weeklySubcategorySkips', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.weeklySubcategorySkips['sleep_wind_down']).toBe(0);
  });

  it('sets loadedAt to today', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(ctx.loadedAt).toBe('2024-01-10');
  });

  it('makes exactly 2 async calls (multiGet + getItem)', async () => {
    await loadScoringContext(SUBCATS);
    const asyncStorageCalls =
      (AsyncStorage.getItem as jest.Mock).mock.calls.length +
      (AsyncStorage.multiGet as jest.Mock).mock.calls.length;
    expect(asyncStorageCalls).toBe(2);
  });
});

// ── Synchronous read helpers on ScoringContext ─────────────────────────────

describe('getDaysSinceLastShown', () => {
  it('returns Infinity when action never shown', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(getDaysSinceLastShown('unknown_action', ctx)).toBe(Infinity);
  });

  it('returns 0 when shown today', async () => {
    store['micro:seen_actions'] = JSON.stringify(['act1']);
    store['micro:last_shown:act1'] = '2024-01-10';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getDaysSinceLastShown('act1', ctx)).toBe(0);
  });

  it('returns 1 when shown yesterday', async () => {
    store['micro:seen_actions'] = JSON.stringify(['act1']);
    store['micro:last_shown:act1'] = '2024-01-09';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getDaysSinceLastShown('act1', ctx)).toBe(1);
  });

  it('returns 7 when shown 7 days ago', async () => {
    store['micro:seen_actions'] = JSON.stringify(['act1']);
    store['micro:last_shown:act1'] = '2024-01-03';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getDaysSinceLastShown('act1', ctx)).toBe(7);
  });

  it('handles UTC+ zones correctly via local midnight parsing', async () => {
    // If parsing were UTC, 2024-01-09 in UTC+ would appear as "today" at midnight.
    // Local midnight parsing avoids this off-by-one.
    store['micro:seen_actions'] = JSON.stringify(['act1']);
    store['micro:last_shown:act1'] = '2024-01-09';
    const ctx = await loadScoringContext(SUBCATS);
    // Should always be 1 regardless of timezone offset in test environment
    expect(getDaysSinceLastShown('act1', ctx)).toBe(1);
  });
});

describe('getSkipsThisWeek', () => {
  it('returns 0 when no skips recorded', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(getSkipsThisWeek('sleep_wind_down', ctx)).toBe(0);
  });

  it('returns correct count after skip recorded', async () => {
    store['micro:weekly_skips:2024-01-08:sleep_wind_down'] = '3';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getSkipsThisWeek('sleep_wind_down', ctx)).toBe(3);
  });

  it('returns 0 for subcategory not in passed list', async () => {
    const ctx = await loadScoringContext(['breathing_box']); // sleep_wind_down not in list
    expect(getSkipsThisWeek('sleep_wind_down', ctx)).toBe(0);
  });
});

describe('getAppearancesThisWeek', () => {
  it('returns 0 for unseen tile', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(getAppearancesThisWeek('sleep', ctx)).toBe(0);
  });

  it('returns correct count', async () => {
    store['micro:weekly:2024-01-08:sleep'] = '4';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getAppearancesThisWeek('sleep', ctx)).toBe(4);
  });
});

describe('getLastVariantIndex', () => {
  it('returns -1 when action never shown', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(getLastVariantIndex('unknown', ctx)).toBe(-1);
  });

  it('returns stored index', async () => {
    store['micro:seen_actions'] = JSON.stringify(['act1']);
    store['micro:variant:act1'] = '2';
    const ctx = await loadScoringContext(SUBCATS);
    expect(getLastVariantIndex('act1', ctx)).toBe(2);
  });
});

describe('isRetired', () => {
  it('returns false for non-retired action', async () => {
    const ctx = await loadScoringContext(SUBCATS);
    expect(isRetired('act1', ctx)).toBe(false);
  });

  it('returns true for retired action', async () => {
    store['micro:retired'] = JSON.stringify(['act1', 'act2']);
    const ctx = await loadScoringContext(SUBCATS);
    expect(isRetired('act1', ctx)).toBe(true);
    expect(isRetired('act2', ctx)).toBe(true);
    expect(isRetired('act3', ctx)).toBe(false);
  });
});

// ── recordShownBatch ────────────────────────────────────────────────────────

describe('recordShownBatch', () => {
  it('writes ActionRecord to micro:history', async () => {
    const meta = makeMeta();
    await recordShownBatch([meta]);
    const raw = store['micro:history:2024-01-10:test_action_1'];
    expect(raw).toBeTruthy();
    const record = JSON.parse(raw);
    expect(record.action_id).toBe('test_action_1');
    expect(record.shown_at).toBe('2024-01-10');
    expect(record.tile).toBe('sleep');
    expect(record.completed_at).toBeNull();
  });

  it('writes micro:last_shown key', async () => {
    await recordShownBatch([makeMeta()]);
    expect(store['micro:last_shown:test_action_1']).toBe('2024-01-10');
  });

  it('writes micro:variant key', async () => {
    await recordShownBatch([makeMeta({ variantIndex: 3 })]);
    expect(store['micro:variant:test_action_1']).toBe('3');
  });

  it('increments DailySummary.shown', async () => {
    await recordShownBatch([makeMeta()]);
    const raw = store['micro:summary:test_action_1:2024-01-10'];
    const summary = JSON.parse(raw);
    expect(summary.shown).toBe(1);
  });

  it('increments micro:weekly for primary slot only', async () => {
    const metas: SelectedActionMeta[] = [
      makeMeta({ actionId: 'a1', slot: 'primary' }),
      makeMeta({ actionId: 'a2', slot: 'alt1' }),
      makeMeta({ actionId: 'a3', slot: 'alt2' }),
    ];
    await recordShownBatch(metas);
    const weekCount = store['micro:weekly:2024-01-08:sleep'];
    expect(weekCount).toBe('1'); // only primary increments
  });

  it('does NOT double-count when two tiles have different types', async () => {
    const metas: SelectedActionMeta[] = [
      makeMeta({ actionId: 'a1', slot: 'primary', tile: 'sleep' }),
      makeMeta({ actionId: 'a2', slot: 'primary', tile: 'stress' }),
      makeMeta({ actionId: 'a3', slot: 'primary', tile: 'exercise' }),
    ];
    await recordShownBatch(metas);
    expect(store['micro:weekly:2024-01-08:sleep']).toBe('1');
    expect(store['micro:weekly:2024-01-08:stress']).toBe('1');
    expect(store['micro:weekly:2024-01-08:exercise']).toBe('1');
  });

  it('appends to micro:seen_actions', async () => {
    await recordShownBatch([makeMeta({ actionId: 'a1' }), makeMeta({ actionId: 'a2' })]);
    const seen = JSON.parse(store['micro:seen_actions']);
    expect(seen).toContain('a1');
    expect(seen).toContain('a2');
  });

  it('deduplicates micro:seen_actions on re-call', async () => {
    await recordShownBatch([makeMeta({ actionId: 'a1' })]);
    await recordShownBatch([makeMeta({ actionId: 'a1' }), makeMeta({ actionId: 'a2' })]);
    const seen = JSON.parse(store['micro:seen_actions']);
    const count = seen.filter((id: string) => id === 'a1').length;
    expect(count).toBe(1); // no duplicates
    expect(seen).toContain('a2');
  });

  it('is idempotent — second call with same meta does not double-write shown', async () => {
    const meta = makeMeta();
    await recordShownBatch([meta]);
    const summary1 = JSON.parse(store['micro:summary:test_action_1:2024-01-10']);
    expect(summary1.shown).toBe(1);

    await recordShownBatch([meta]); // second call (recordShownCore skips shown_at already set)
    const summary2 = JSON.parse(store['micro:summary:test_action_1:2024-01-10']);
    expect(summary2.shown).toBe(1); // still 1, not 2
  });

  it('never rejects even if AsyncStorage throws', async () => {
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    await expect(recordShownBatch([makeMeta()])).resolves.toBeUndefined();
  });

  it('writes all 9 metas for a full 3-tile × 3-slot batch', async () => {
    const tiles = ['sleep', 'stress', 'exercise'];
    const slots: Array<'primary' | 'alt1' | 'alt2'> = ['primary', 'alt1', 'alt2'];
    const metas = tiles.flatMap((tile, ti) =>
      slots.map((slot, si) =>
        makeMeta({ actionId: `${tile}_${slot}`, tile, slot }),
      ),
    );
    await recordShownBatch(metas);
    // All 9 should have ActionRecords
    for (const tile of tiles) {
      for (const slot of slots) {
        const key = `micro:history:2024-01-10:${tile}_${slot}`;
        expect(store[key]).toBeTruthy();
      }
    }
    // Weekly counts: only primary slots → 3 tiles × 1 = 3 increments
    expect(store['micro:weekly:2024-01-08:sleep']).toBe('1');
    expect(store['micro:weekly:2024-01-08:stress']).toBe('1');
    expect(store['micro:weekly:2024-01-08:exercise']).toBe('1');
  });
});

// ── recordCompleted ─────────────────────────────────────────────────────────

describe('recordCompleted', () => {
  beforeEach(async () => {
    // Pre-populate a shown record
    await recordShownBatch([makeMeta({ actionId: 'act1', cadence: 'recurring' })]);
  });

  it('updates DailySummary.completed', async () => {
    await recordCompleted('act1', 'sleep', 'recurring', 1);
    const summary = JSON.parse(store['micro:summary:act1:2024-01-10']);
    expect(summary.completed).toBe(1);
  });

  it('writes completed_level and completed_at to ActionRecord', async () => {
    await recordCompleted('act1', 'sleep', 'recurring', 2);
    const record = JSON.parse(store['micro:history:2024-01-10:act1']);
    expect(record.completed_level).toBe(2);
    expect(record.completed_at).toBeTruthy();
  });

  it('is idempotent — second completion does not increment again', async () => {
    await recordCompleted('act1', 'sleep', 'recurring', 0);
    await recordCompleted('act1', 'sleep', 'recurring', 1);
    const summary = JSON.parse(store['micro:summary:act1:2024-01-10']);
    expect(summary.completed).toBe(1);
  });

  it('retires one_time actions after completion', async () => {
    await recordShownBatch([makeMeta({ actionId: 'one_time_act', cadence: 'one_time' })]);
    await recordCompleted('one_time_act', 'sleep', 'one_time', 0);
    const retired = JSON.parse(store['micro:retired']);
    expect(retired).toContain('one_time_act');
  });

  it('does NOT retire recurring actions', async () => {
    await recordCompleted('act1', 'sleep', 'recurring', 0);
    expect(store['micro:retired']).toBeFalsy();
  });
});

// ── recordSkipped ───────────────────────────────────────────────────────────

describe('recordSkipped', () => {
  beforeEach(async () => {
    await recordShownBatch([makeMeta({ actionId: 'act1' })]);
  });

  it('increments DailySummary.skipped', async () => {
    await recordSkipped('act1', 'sleep', 'sleep_wind_down');
    const summary = JSON.parse(store['micro:summary:act1:2024-01-10']);
    expect(summary.skipped).toBe(1);
  });

  it('writes skipped_at to ActionRecord', async () => {
    await recordSkipped('act1', 'sleep', 'sleep_wind_down');
    const record = JSON.parse(store['micro:history:2024-01-10:act1']);
    expect(record.skipped_at).toBeTruthy();
  });

  it('increments weekly subcategory skip counter', async () => {
    await recordSkipped('act1', 'sleep', 'sleep_wind_down');
    expect(store['micro:weekly_skips:2024-01-08:sleep_wind_down']).toBe('1');
  });

  it('accumulates skip counter across multiple skips', async () => {
    await recordShownBatch([makeMeta({ actionId: 'act2' })]);
    await recordSkipped('act1', 'sleep', 'sleep_wind_down');
    await recordSkipped('act2', 'sleep', 'sleep_wind_down');
    expect(store['micro:weekly_skips:2024-01-08:sleep_wind_down']).toBe('2');
  });

  it('uses passed subcategoryId, not tile', async () => {
    await recordSkipped('act1', 'sleep', 'breathing_box'); // different subcat
    expect(store['micro:weekly_skips:2024-01-08:breathing_box']).toBe('1');
    expect(store['micro:weekly_skips:2024-01-08:sleep_wind_down']).toBeUndefined();
  });
});

// ── Round-trip: record then load context ────────────────────────────────────

describe('Round-trip: recordShownBatch → loadScoringContext', () => {
  it('loadScoringContext correctly reflects recorded data', async () => {
    const meta = makeMeta({ actionId: 'roundtrip_act', variantIndex: 2 });
    await recordShownBatch([meta]);

    const ctx = await loadScoringContext(['sleep_wind_down']);
    expect(ctx.seenActionIds).toContain('roundtrip_act');
    expect(ctx.lastShownDates['roundtrip_act']).toBe('2024-01-10');
    expect(ctx.lastVariantIndex['roundtrip_act']).toBe(2);
    expect(ctx.weeklyTileCounts['sleep']).toBe(1);
    expect(getDaysSinceLastShown('roundtrip_act', ctx)).toBe(0);
  });

  it('skip counter reflects recorded skips', async () => {
    await recordShownBatch([makeMeta({ actionId: 'a1' })]);
    await recordSkipped('a1', 'sleep', 'sleep_wind_down');

    const ctx = await loadScoringContext(['sleep_wind_down']);
    expect(getSkipsThisWeek('sleep_wind_down', ctx)).toBe(1);
  });
});

// ── saveDailyBuild / loadDailyBuild ─────────────────────────────────────────

describe('saveDailyBuild / loadDailyBuild', () => {
  it('round-trip: saved value is returned unchanged', async () => {
    const payload = { microActions: { tiles: [] }, selectedMeta: [{ actionId: 'x' }] };
    await saveDailyBuild('2024-01-10_null', payload);
    const loaded = await loadDailyBuild('2024-01-10_null');
    expect(loaded).toEqual(payload);
  });

  it('returns null for a buildKey with no stored build', async () => {
    const loaded = await loadDailyBuild('2024-01-10_nonexistent');
    expect(loaded).toBeNull();
  });

  it('different buildKeys are stored independently', async () => {
    await saveDailyBuild('2024-01-10_profileA', { microActions: { tiles: [{ type: 'sleep' }] }, selectedMeta: [] });
    await saveDailyBuild('2024-01-10_profileB', { microActions: { tiles: [{ type: 'stress' }] }, selectedMeta: [] });

    const a = await loadDailyBuild('2024-01-10_profileA') as any;
    const b = await loadDailyBuild('2024-01-10_profileB') as any;
    expect(a.microActions.tiles[0].type).toBe('sleep');
    expect(b.microActions.tiles[0].type).toBe('stress');
  });

  it('overwriting a buildKey replaces the previous value', async () => {
    await saveDailyBuild('2024-01-10_null', { v: 1 });
    await saveDailyBuild('2024-01-10_null', { v: 2 });
    const loaded = await loadDailyBuild('2024-01-10_null') as any;
    expect(loaded.v).toBe(2);
  });
});
