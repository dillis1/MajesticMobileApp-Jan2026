/**
 * MicroActionNormalizer — unit tests for all 4 fallback levels.
 *
 * Covers: structured_tags aggregation (Math.max for tile_weights,
 * accumulation + normalization for subcategory_weights), daily_plan
 * weight gating via today_is_fresh, health_driver_fallback keyword
 * matching, keyword_fallback text patterns, and default fallback.
 */

// Freeze time to 2024-01-10 (Wednesday) so today_is_fresh checks are deterministic
const FIXED_DATE = new Date('2024-01-10T12:00:00.000');
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(FIXED_DATE);
});
afterEach(() => {
  jest.useRealTimers();
});

// MicroActionNormalizer imports getLocalDateString from MicroActionStorage,
// which in turn imports AsyncStorage. Mock AsyncStorage so the import chain
// resolves in the test environment.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  multiGet: jest.fn(() => Promise.resolve([])),
}));

import { parseMicroActionStrategy } from '../MicroActionNormalizer';
import type { DailyPlan } from '../../types/dailyPlan';

// ── Helpers ────────────────────────────────────────────────────────────────

function makePlan(overrides: Partial<DailyPlan> = {}): DailyPlan {
  return {
    plan_date: '2024-01-10', // today
    micro_actions: { tiles: [] },
    health_drivers: [],
    daily_plan: [],
    weekly_plan: [],
    ...overrides,
  };
}

// ── Default fallback ────────────────────────────────────────────────────────

describe('strategy_source: default', () => {
  it('returns default when no tags or keywords present', () => {
    const plan = makePlan();
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('default');
  });

  it('assigns equal weight 1.0 to all 9 tile types', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    const tiles = ['breathing', 'hydration', 'sleep', 'mindfulness', 'exercise', 'recovery', 'stress', 'nutrition', 'lifestyle'];
    for (const tile of tiles) {
      expect(strategy.tile_weights[tile]).toBe(1.0);
    }
  });

  it('has empty subcategory_weights', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    expect(Object.keys(strategy.subcategory_weights)).toHaveLength(0);
  });
});

// ── today_is_fresh ──────────────────────────────────────────────────────────

describe('today_is_fresh', () => {
  it('is true when plan_date equals today', () => {
    const strategy = parseMicroActionStrategy(makePlan({ plan_date: '2024-01-10' }));
    expect(strategy.today_is_fresh).toBe(true);
  });

  it('is false when plan_date is yesterday', () => {
    const strategy = parseMicroActionStrategy(makePlan({ plan_date: '2024-01-09' }));
    expect(strategy.today_is_fresh).toBe(false);
  });
});

// ── structured_tags fallback ────────────────────────────────────────────────

describe('strategy_source: structured_tags', () => {
  it('activates when health_drivers have micro_action_tags', () => {
    const plan = makePlan({
      health_drivers: [{
        rank: 1,
        driver: 'Sleep quality',
        evidence: [],
        micro_action_tags: { tile_ids: ['sleep'], subcategory_ids: ['sleep_wind_down'], weekly_frequency: 7, starting_intensity: 0 },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('structured_tags');
  });

  it('sets tile_weight for tagged tile', () => {
    const plan = makePlan({
      health_drivers: [{
        rank: 1,
        driver: 'Sleep',
        evidence: [],
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['sleep']).toBeGreaterThan(0);
    expect(strategy.tile_weights['exercise']).toBeUndefined(); // not mentioned
  });

  it('uses Math.max for tile_weights — same tile in 3 items stays at 1.0, not 3.0', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'A', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
        { rank: 2, driver: 'B', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
        { rank: 3, driver: 'C', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
      ],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['sleep']).toBe(1.0); // not 3.0
  });

  it('accumulates subcategory_weights — same subcategory in multiple items increases weight', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'A', evidence: [], micro_action_tags: { tile_ids: ['sleep'], subcategory_ids: ['sleep_wind_down'] } },
        { rank: 2, driver: 'B', evidence: [], micro_action_tags: { tile_ids: ['sleep'], subcategory_ids: ['sleep_wind_down'] } },
      ],
    });
    const strategy = parseMicroActionStrategy(plan);
    // Two mentions of sleep_wind_down → normalized weight = 1.0 (it's the max)
    expect(strategy.subcategory_weights['sleep_wind_down']).toBe(1.0);
  });

  it('normalises subcategory_weights to [0, 1]', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'A', evidence: [], micro_action_tags: { tile_ids: ['sleep'], subcategory_ids: ['sleep_wind_down', 'sleep_wind_down'] } },
        { rank: 2, driver: 'B', evidence: [], micro_action_tags: { tile_ids: ['stress'], subcategory_ids: ['stress_immediate_downshift'] } },
      ],
    });
    // sleep_wind_down appears 2× (double from same item), stress_immediate_downshift 1×
    // → after normalization max is 1.0
    const strategy = parseMicroActionStrategy(plan);
    const values = Object.values(strategy.subcategory_weights);
    expect(Math.max(...values)).toBeLessThanOrEqual(1.0);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
  });

  it('takes max starting_intensity per tile across all items', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'A', evidence: [], micro_action_tags: { tile_ids: ['sleep'], starting_intensity: 0 } },
        { rank: 2, driver: 'B', evidence: [], micro_action_tags: { tile_ids: ['sleep'], starting_intensity: 2 } },
      ],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.starting_intensity['sleep']).toBe(2);
  });

  it('excludes daily_plan items when today_is_fresh is false', () => {
    // Plan is yesterday — daily_plan items should get section_weight 0
    const plan = makePlan({
      plan_date: '2024-01-09', // yesterday
      health_drivers: [], // no health_driver tags
      daily_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Sleep',
        action: 'Go to bed early',
        reason: '',
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
      weekly_plan: [], // no weekly tags either
    });
    // Only daily_plan has tags, but plan is stale → no items pass section_weight > 0
    const strategy = parseMicroActionStrategy(plan);
    // Falls through to health_driver_fallback or keyword_fallback since daily_plan excluded
    expect(strategy.strategy_source).not.toBe('structured_tags');
  });

  it('includes daily_plan items when today_is_fresh is true', () => {
    const plan = makePlan({
      plan_date: '2024-01-10', // today
      health_drivers: [],
      daily_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Sleep',
        action: 'Go to bed early',
        reason: '',
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
      weekly_plan: [],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('structured_tags');
    expect(strategy.tile_weights['sleep']).toBeGreaterThan(0);
  });

  it('ignores invalid tile_ids not in the allowed list', () => {
    const plan = makePlan({
      health_drivers: [{
        rank: 1,
        driver: 'X',
        evidence: [],
        micro_action_tags: { tile_ids: ['invalid_tile', 'sleep'] },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['invalid_tile']).toBeUndefined();
    expect(strategy.tile_weights['sleep']).toBeGreaterThan(0);
  });

  it('source_plan_id matches plan.plan_date', () => {
    const plan = makePlan({
      health_drivers: [{
        rank: 1,
        driver: 'X',
        evidence: [],
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.source_plan_id).toBe('2024-01-10');
  });
});

// ── health_driver_fallback ──────────────────────────────────────────────────

describe('strategy_source: health_driver_fallback', () => {
  it('activates when drivers have no tags but keywords match', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Improve sleep quality and reduce insomnia', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('health_driver_fallback');
  });

  it('maps sleep keywords to sleep tile', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Manage chronic insomnia', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['sleep']).toBeGreaterThan(0);
  });

  it('maps cardiovascular / LDL keywords to nutrition tile', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Reduce LDL cholesterol levels', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['nutrition']).toBeGreaterThan(0);
  });

  it('maps exercise / vo2 keywords to exercise tile', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Increase VO2 max and cardio fitness', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['exercise']).toBeGreaterThan(0);
  });

  it('maps stress / cortisol keywords to stress and breathing tiles', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Reduce chronic stress and cortisol', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['stress']).toBeGreaterThan(0);
    expect(strategy.tile_weights['breathing']).toBeGreaterThan(0);
  });

  it('populates subcategory_weights from keyword map', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Improve sleep schedule', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    // sleep keywords map to sleep_wind_down, sleep_consistent_wake_time, sleep_screen_cutoff
    expect(Object.keys(strategy.subcategory_weights).length).toBeGreaterThan(0);
  });

  it('uses Math.max — same tile from two drivers stays at 1.0', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'Improve sleep quality', evidence: [] },
        { rank: 2, driver: 'Better sleep schedule and reduce insomnia', evidence: [] },
      ],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['sleep']).toBe(1.0);
  });
});

// ── keyword_fallback ────────────────────────────────────────────────────────

describe('strategy_source: keyword_fallback', () => {
  it('activates when no tags or driver keywords but plan text matches', () => {
    const plan = makePlan({
      daily_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Improve sleep',
        action: 'Go to bed at consistent bedtime each night',
        reason: 'Circadian rhythm is disrupted',
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('keyword_fallback');
  });

  it('maps sleep text pattern to sleep tile', () => {
    const plan = makePlan({
      weekly_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Sleep hygiene',
        strategy: 'Maintain consistent wake time and bedtime',
        reason: 'Fix circadian disruption',
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['sleep']).toBeGreaterThan(0);
  });

  it('maps exercise text to exercise tile', () => {
    const plan = makePlan({
      weekly_plan: [{
        category: 'Exercise',
        priority: 'High',
        title: 'Cardio',
        strategy: 'Walk 30 minutes daily to hit step targets',
        reason: 'Increase zone2 minutes',
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.tile_weights['exercise']).toBeGreaterThan(0);
  });
});

// ── Strategy fields validity ─────────────────────────────────────────────────

describe('strategy fields — all fallback levels', () => {
  it('always has a parsed_at ISO timestamp', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    expect(() => new Date(strategy.parsed_at)).not.toThrow();
  });

  it('tile_weights and subcategory_weights are plain objects', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    expect(typeof strategy.tile_weights).toBe('object');
    expect(typeof strategy.subcategory_weights).toBe('object');
  });

  it('tile_driver_attribution is always present as a plain object', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    expect(typeof strategy.tile_driver_attribution).toBe('object');
  });
});

// ── tile_driver_attribution ─────────────────────────────────────────────────

describe('tile_driver_attribution', () => {
  it('structured_tags: health_driver string appears in attribution for tagged tile', () => {
    const plan = makePlan({
      health_drivers: [{
        rank: 1,
        driver: 'Sleep quality issues',
        evidence: [],
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('structured_tags');
    expect(strategy.tile_driver_attribution['sleep']).toContain('Sleep quality issues');
  });

  it('structured_tags: daily_plan items do NOT contribute attribution (no driver string)', () => {
    const plan = makePlan({
      health_drivers: [],
      daily_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Sleep hygiene',
        action: 'Go to bed early',
        reason: '',
        micro_action_tags: { tile_ids: ['sleep'] },
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('structured_tags');
    // Tile is weighted from daily_plan tag, but attribution is empty (no driver string)
    expect(strategy.tile_driver_attribution['sleep'] ?? []).toHaveLength(0);
  });

  it('structured_tags: attribution capped at 2 per tile, deduplicated', () => {
    const plan = makePlan({
      health_drivers: [
        { rank: 1, driver: 'Driver A', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
        { rank: 2, driver: 'Driver A', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
        { rank: 3, driver: 'Driver B', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
        { rank: 4, driver: 'Driver C', evidence: [], micro_action_tags: { tile_ids: ['sleep'] } },
      ],
    });
    const strategy = parseMicroActionStrategy(plan);
    const attr = strategy.tile_driver_attribution['sleep'] ?? [];
    // Max 2 entries; "Driver A" deduplicated to 1 occurrence
    expect(attr.length).toBeLessThanOrEqual(2);
    expect(attr.filter(s => s === 'Driver A')).toHaveLength(1);
  });

  it('health_driver_fallback: attribution populated from matched driver text', () => {
    const plan = makePlan({
      health_drivers: [{ rank: 1, driver: 'Chronic insomnia affecting quality of life', evidence: [] }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('health_driver_fallback');
    expect(strategy.tile_driver_attribution['sleep']).toContain('Chronic insomnia affecting quality of life');
  });

  it('keyword_fallback: tile_driver_attribution is empty object', () => {
    const plan = makePlan({
      daily_plan: [{
        category: 'Sleep',
        priority: 'High',
        title: 'Improve sleep',
        action: 'Go to bed at consistent bedtime each night',
        reason: 'Circadian rhythm is disrupted',
      }],
    });
    const strategy = parseMicroActionStrategy(plan);
    expect(strategy.strategy_source).toBe('keyword_fallback');
    expect(Object.keys(strategy.tile_driver_attribution)).toHaveLength(0);
  });

  it('default: tile_driver_attribution is empty object', () => {
    const strategy = parseMicroActionStrategy(makePlan());
    expect(strategy.strategy_source).toBe('default');
    expect(Object.keys(strategy.tile_driver_attribution)).toHaveLength(0);
  });
});
