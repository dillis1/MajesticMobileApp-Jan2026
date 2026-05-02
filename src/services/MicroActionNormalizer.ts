import type { DailyPlan, MicroActionTags } from '../types/dailyPlan';
import type { MicroActionStrategy, StrategySource } from '../types/libraryAction';
import { getLocalDateString } from '../utils/MicroActionStorage';

// Valid tile IDs (must match library JSON 'tile' values)
const VALID_TILES = new Set([
  'breathing', 'hydration', 'sleep', 'mindfulness',
  'exercise', 'recovery', 'stress', 'nutrition', 'lifestyle',
]);

// ---------- Fallback keyword maps ----------

/**
 * Maps keywords found in health_driver text to tile_ids and subcategory hints.
 * Used when micro_action_tags are absent (health_driver_fallback level).
 */
const DRIVER_KEYWORD_MAP: Array<{
  keywords: string[];
  tile_ids: string[];
  subcategory_ids: string[];
  weekly_frequency?: number;
}> = [
  {
    keywords: ['sleep', 'insomnia', 'deep sleep', 'rem', 'sleep quality', 'sleep debt'],
    tile_ids: ['sleep'],
    subcategory_ids: ['sleep_wind_down', 'sleep_consistent_wake_time', 'sleep_screen_cutoff'],
    weekly_frequency: 7,
  },
  {
    keywords: ['stress', 'anxiety', 'cortisol', 'hrv', 'nervous system', 'parasympathetic'],
    tile_ids: ['stress', 'breathing'],
    subcategory_ids: ['stress_immediate_downshift', 'breathing_physiological_sigh', 'breathing_box'],
    weekly_frequency: 5,
  },
  {
    keywords: ['exercise', 'cardio', 'vo2', 'zone 2', 'aerobic', 'steps', 'activity', 'fitness'],
    tile_ids: ['exercise'],
    subcategory_ids: ['exercise_zone2_cardio', 'exercise_walking_steps', 'exercise_sedentary_interruption'],
    weekly_frequency: 4,
  },
  {
    keywords: ['strength', 'muscle', 'resistance', 'sarcopenia'],
    tile_ids: ['exercise'],
    subcategory_ids: ['exercise_strength_resistance', 'exercise_progression_load'],
    weekly_frequency: 3,
  },
  {
    keywords: ['nutrition', 'diet', 'food', 'eating', 'fiber', 'protein', 'gut'],
    tile_ids: ['nutrition'],
    subcategory_ids: ['nutrition_fiber_gut_health', 'nutrition_protein_adequacy', 'nutrition_overall_dietary_pattern'],
    weekly_frequency: 5,
  },
  {
    keywords: ['cholesterol', 'ldl', 'apob', 'lipid', 'cardiovascular', 'heart disease'],
    tile_ids: ['nutrition'],
    subcategory_ids: ['nutrition_ldl_apob', 'nutrition_saturated_fat_replacement', 'nutrition_omega3_fish'],
    weekly_frequency: 5,
  },
  {
    keywords: ['glucose', 'insulin', 'blood sugar', 'diabetes', 'glycemic'],
    tile_ids: ['nutrition'],
    subcategory_ids: ['nutrition_glucose_control', 'nutrition_fiber_gut_health', 'nutrition_meal_timing'],
    weekly_frequency: 5,
  },
  {
    keywords: ['hydration', 'water', 'dehydration', 'electrolyte'],
    tile_ids: ['hydration'],
    subcategory_ids: ['hydration_baseline_daily', 'hydration_morning', 'hydration_urine_thirst_awareness'],
    weekly_frequency: 7,
  },
  {
    keywords: ['recovery', 'soreness', 'overtraining', 'rest', 'hrv'],
    tile_ids: ['recovery'],
    subcategory_ids: ['recovery_post_workout', 'recovery_sleep_restorative_rest', 'recovery_soreness_management'],
    weekly_frequency: 3,
  },
  {
    keywords: ['breathing', 'breath', 'respiratory', 'oxygen'],
    tile_ids: ['breathing'],
    subcategory_ids: ['breathing_diaphragmatic', 'breathing_physiological_sigh', 'breathing_box'],
    weekly_frequency: 5,
  },
  {
    keywords: ['mindfulness', 'meditation', 'attention', 'focus', 'present'],
    tile_ids: ['mindfulness'],
    subcategory_ids: ['mindfulness_breath_awareness', 'mindfulness_present_moment_reset', 'mindfulness_body_scan'],
    weekly_frequency: 5,
  },
  {
    keywords: ['lifestyle', 'routine', 'habit', 'light', 'sunlight', 'nature', 'social'],
    tile_ids: ['lifestyle'],
    subcategory_ids: ['lifestyle_light_exposure', 'lifestyle_outdoor_nature', 'lifestyle_social_connection'],
    weekly_frequency: 4,
  },
  {
    keywords: ['blood pressure', 'hypertension', 'sodium', 'salt'],
    tile_ids: ['nutrition', 'lifestyle'],
    subcategory_ids: ['nutrition_sodium_bp', 'lifestyle_routine_design'],
    weekly_frequency: 5,
  },
  {
    keywords: ['weight', 'fat', 'obesity', 'bmi', 'waist'],
    tile_ids: ['nutrition', 'exercise'],
    subcategory_ids: ['nutrition_weight_fat_loss', 'nutrition_portion_calorie_density', 'exercise_walking_steps'],
    weekly_frequency: 5,
  },
  {
    keywords: ['inflammation', 'anti-inflammatory', 'omega', 'fish'],
    tile_ids: ['nutrition'],
    subcategory_ids: ['nutrition_omega3_fish', 'nutrition_fruits_veg_legumes_grains'],
    weekly_frequency: 5,
  },
];

/**
 * Maps keywords in daily/weekly plan text to tile_ids and subcategory hints.
 * Used at the keyword_fallback level when neither tags nor health_driver
 * text patterns match.
 */
const PLAN_TEXT_PATTERNS: Array<{
  pattern: RegExp;
  tile_ids: string[];
  subcategory_ids: string[];
}> = [
  { pattern: /sleep|bedtime|wake|circadian/i, tile_ids: ['sleep'], subcategory_ids: ['sleep_wind_down', 'sleep_consistent_wake_time'] },
  { pattern: /stress|relax|calm|breath/i, tile_ids: ['stress', 'breathing'], subcategory_ids: ['stress_immediate_downshift', 'breathing_physiological_sigh'] },
  { pattern: /walk|steps|cardio|aerobic|zone/i, tile_ids: ['exercise'], subcategory_ids: ['exercise_walking_steps', 'exercise_zone2_cardio'] },
  { pattern: /strength|lift|resistance|muscle/i, tile_ids: ['exercise'], subcategory_ids: ['exercise_strength_resistance'] },
  { pattern: /eat|food|diet|fiber|protein|cholesterol|ldl|glucose|sugar/i, tile_ids: ['nutrition'], subcategory_ids: ['nutrition_overall_dietary_pattern'] },
  { pattern: /water|hydrat|fluid/i, tile_ids: ['hydration'], subcategory_ids: ['hydration_baseline_daily'] },
  { pattern: /recover|rest|stretch|soreness/i, tile_ids: ['recovery'], subcategory_ids: ['recovery_post_workout', 'recovery_sleep_restorative_rest'] },
  { pattern: /meditat|mindful|focus|attention/i, tile_ids: ['mindfulness'], subcategory_ids: ['mindfulness_breath_awareness'] },
  { pattern: /sunlight|nature|outdoor|social/i, tile_ids: ['lifestyle'], subcategory_ids: ['lifestyle_light_exposure', 'lifestyle_outdoor_nature'] },
];

// ---------- Main parser ----------

/**
 * Parses a DailyPlan into a MicroActionStrategy via 4-level fallback:
 *   1. structured_tags      — micro_action_tags present on ≥1 plan item
 *   2. health_driver_fallback — parse health_drivers text against keyword map
 *   3. keyword_fallback     — parse daily/weekly plan text against patterns
 *   4. default              — equal weights across all 9 tiles
 *
 * Takes only plan — no profile. Profile-based filtering is Phase 5's job.
 */
export function parseMicroActionStrategy(plan: DailyPlan): MicroActionStrategy {
  const today = getLocalDateString();
  const today_is_fresh = plan.plan_date === today;

  // ── Level 1: structured_tags ───────────────────────────────────────────
  const tagItems = gatherTaggedItems(plan, today_is_fresh);
  if (tagItems.length > 0) {
    return buildFromTags(tagItems, plan, today_is_fresh);
  }

  // ── Level 2: health_driver_fallback ────────────────────────────────────
  const driverSignals = extractDriverSignals(plan.health_drivers ?? []);
  if (driverSignals.length > 0) {
    return buildFromSignals(driverSignals, 'health_driver_fallback', plan, today_is_fresh);
  }

  // ── Level 3: keyword_fallback ─────────────────────────────────────────
  const textItems = [
    ...(plan.daily_plan ?? []).map(i => `${i.title} ${i.action} ${i.reason}`),
    ...(plan.weekly_plan ?? []).map(i => `${i.title} ${i.strategy} ${i.reason}`),
  ];
  const textSignals = extractTextSignals(textItems);
  if (textSignals.length > 0) {
    return buildFromSignals(textSignals, 'keyword_fallback', plan, today_is_fresh);
  }

  // ── Level 4: default ──────────────────────────────────────────────────
  return buildDefault(plan, today_is_fresh);
}

// ---------- Internal helpers ----------

interface TagSignal {
  tags: MicroActionTags;
  section_weight: number; // 1.0 for health_drivers/weekly_plan, conditional for daily_plan
  driverText?: string;   // present only for health_driver items; undefined for plan items
}

function gatherTaggedItems(plan: DailyPlan, today_is_fresh: boolean): TagSignal[] {
  const items: TagSignal[] = [];
  for (const d of plan.health_drivers ?? []) {
    if (hasTags(d.micro_action_tags)) items.push({ tags: d.micro_action_tags!, section_weight: 1.0, driverText: d.driver });
  }
  for (const d of plan.daily_plan ?? []) {
    if (hasTags(d.micro_action_tags)) {
      items.push({ tags: d.micro_action_tags!, section_weight: today_is_fresh ? 1.0 : 0.0 });
    }
  }
  for (const d of plan.weekly_plan ?? []) {
    if (hasTags(d.micro_action_tags)) items.push({ tags: d.micro_action_tags!, section_weight: 1.0 });
  }
  return items.filter(i => i.section_weight > 0);
}

function hasTags(t?: MicroActionTags): boolean {
  return !!(t?.tile_ids?.length || t?.subcategory_ids?.length);
}

function buildFromTags(
  signals: TagSignal[],
  plan: DailyPlan,
  today_is_fresh: boolean,
): MicroActionStrategy {
  const tile_weights: Record<string, number> = {};
  const subcat_raw: Record<string, number> = {};
  const freq_targets: Record<string, number> = {};
  const intensity: Record<string, 0 | 1 | 2> = {};
  const attr: Record<string, string[]> = {};

  for (const { tags, section_weight, driverText } of signals) {
    for (const tile of tags.tile_ids ?? []) {
      if (!VALID_TILES.has(tile)) continue;
      // Math.max — prevents triple-counting same tile from multiple items
      tile_weights[tile] = Math.max(tile_weights[tile] ?? 0, section_weight);
      // Attribution — only from health_driver items (driverText present), cap at 2, deduplicated
      if (driverText) {
        const existing = attr[tile] ?? [];
        if (existing.length < 2 && !existing.includes(driverText)) {
          attr[tile] = [...existing, driverText];
        }
      }
    }
    for (const subcat of tags.subcategory_ids ?? []) {
      subcat_raw[subcat] = (subcat_raw[subcat] ?? 0) + 1.0;
    }
    // For frequency and intensity, take the maximum value mentioned per tile
    if (tags.weekly_frequency != null) {
      for (const tile of tags.tile_ids ?? []) {
        if (!VALID_TILES.has(tile)) continue;
        freq_targets[tile] = Math.max(freq_targets[tile] ?? 1, tags.weekly_frequency);
      }
    }
    if (tags.starting_intensity != null) {
      for (const tile of tags.tile_ids ?? []) {
        if (!VALID_TILES.has(tile)) continue;
        intensity[tile] = Math.max(intensity[tile] ?? 0, tags.starting_intensity) as 0 | 1 | 2;
      }
    }
  }

  return {
    source_plan_id: plan.plan_date,
    parsed_at: new Date().toISOString(),
    strategy_source: 'structured_tags',
    today_is_fresh,
    tile_weights,
    subcategory_weights: normalizeSubcatWeights(subcat_raw),
    weekly_frequency_targets: freq_targets,
    starting_intensity: intensity,
    tile_driver_attribution: attr,
  };
}

interface KeywordSignal {
  tile_ids: string[];
  subcategory_ids: string[];
  weekly_frequency?: number;
  driverText?: string; // present for health_driver_fallback signals; undefined for text signals
}

function extractDriverSignals(drivers: DailyPlan['health_drivers']): KeywordSignal[] {
  const signals: KeywordSignal[] = [];
  for (const d of drivers ?? []) {
    const text = d.driver.toLowerCase();
    for (const entry of DRIVER_KEYWORD_MAP) {
      if (entry.keywords.some(kw => text.includes(kw))) {
        signals.push({
          tile_ids: entry.tile_ids,
          subcategory_ids: entry.subcategory_ids,
          weekly_frequency: entry.weekly_frequency,
          driverText: d.driver, // carry original driver text for attribution chips
        });
      }
    }
  }
  return signals;
}

function extractTextSignals(texts: string[]): KeywordSignal[] {
  const signals: KeywordSignal[] = [];
  for (const text of texts) {
    for (const entry of PLAN_TEXT_PATTERNS) {
      if (entry.pattern.test(text)) {
        signals.push({ tile_ids: entry.tile_ids, subcategory_ids: entry.subcategory_ids });
      }
    }
  }
  return signals;
}

function buildFromSignals(
  signals: KeywordSignal[],
  source: StrategySource,
  plan: DailyPlan,
  today_is_fresh: boolean,
): MicroActionStrategy {
  const tile_weights: Record<string, number> = {};
  const subcat_raw: Record<string, number> = {};
  const freq_targets: Record<string, number> = {};
  // Attribution only for health_driver_fallback — keyword_fallback has no driver strings
  const attr: Record<string, string[]> = {};

  for (const sig of signals) {
    for (const tile of sig.tile_ids) {
      if (!VALID_TILES.has(tile)) continue;
      tile_weights[tile] = Math.max(tile_weights[tile] ?? 0, 1.0);
      // Collect attribution: health_driver_fallback signals carry driverText;
      // keyword_fallback signals have driverText=undefined so this branch is skipped.
      if (source === 'health_driver_fallback' && sig.driverText) {
        const existing = attr[tile] ?? [];
        if (existing.length < 2 && !existing.includes(sig.driverText)) {
          attr[tile] = [...existing, sig.driverText];
        }
      }
    }
    for (const subcat of sig.subcategory_ids) {
      subcat_raw[subcat] = (subcat_raw[subcat] ?? 0) + 1.0;
    }
    if (sig.weekly_frequency != null) {
      for (const tile of sig.tile_ids) {
        if (!VALID_TILES.has(tile)) continue;
        freq_targets[tile] = Math.max(freq_targets[tile] ?? 1, sig.weekly_frequency);
      }
    }
  }

  return {
    source_plan_id: plan.plan_date,
    parsed_at: new Date().toISOString(),
    strategy_source: source,
    today_is_fresh,
    tile_weights,
    subcategory_weights: normalizeSubcatWeights(subcat_raw),
    weekly_frequency_targets: freq_targets,
    starting_intensity: {},
    tile_driver_attribution: attr, // {} for keyword_fallback (no driverText on those signals)
  };
}

function buildDefault(plan: DailyPlan, today_is_fresh: boolean): MicroActionStrategy {
  const tile_weights: Record<string, number> = {};
  for (const tile of VALID_TILES) tile_weights[tile] = 1.0;
  return {
    source_plan_id: plan.plan_date,
    parsed_at: new Date().toISOString(),
    strategy_source: 'default',
    today_is_fresh,
    tile_weights,
    subcategory_weights: {},
    weekly_frequency_targets: {},
    starting_intensity: {},
    tile_driver_attribution: {}, // no driver context in default fallback
  };
}

/** Normalise raw subcategory mention counts to [0, 1]. */
function normalizeSubcatWeights(raw: Record<string, number>): Record<string, number> {
  const values = Object.values(raw);
  if (values.length === 0) return {};
  const max = Math.max(...values);
  if (max === 0) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = v / max;
  return out;
}
