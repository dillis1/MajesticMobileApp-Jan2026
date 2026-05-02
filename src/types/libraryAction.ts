import type { LibraryCadence } from './libraryCommon';
import type { MicroActions } from './dailyPlan';

export type { LibraryCadence };

// ---------- Library JSON types ----------

export type StrategySource =
  | 'structured_tags'
  | 'health_driver_fallback'
  | 'keyword_fallback'
  | 'default';

export interface LibraryActionLevel {
  level: 0 | 1 | 2;
  action_text: string;
  body: string;       // explanation text (named 'body' in the JSON)
  fallback: string;
}

export interface LibraryActionWhy {
  short: string;
  detail: string;
}

export interface LibraryAction {
  id: string;
  tile: string;
  subcategory_id: string;
  cadence: LibraryCadence;
  cooldown_days: number;
  difficulty: 0 | 1 | 2;
  contraindications: string[];
  good_if: string[];
  avoid_if: string[];
  levels: LibraryActionLevel[];
  why: LibraryActionWhy;
  copy_variants: string[];
}

// ---------- Strategy (parsed from plan tags) ----------

export interface MicroActionStrategy {
  source_plan_id: string;           // plan.plan_date
  parsed_at: string;                // ISO timestamp
  strategy_source: StrategySource;
  today_is_fresh: boolean;
  tile_weights: Record<string, number>;
  subcategory_weights: Record<string, number>;
  weekly_frequency_targets: Record<string, number>;
  starting_intensity: Record<string, 0 | 1 | 2>;
  /**
   * Maps tile id → 1–2 health driver strings that caused this tile to be weighted.
   * Empty object for keyword_fallback and default sources (no driver text available).
   * Used to render "Based on: …" attribution chips in the Why this matters drawer.
   */
  tile_driver_attribution: Record<string, string[]>;
}

// ---------- Selection result types ----------

/** Metadata for a single selected action slot (primary | alt1 | alt2). */
export interface SelectedActionMeta {
  actionId: string;
  tile: string;
  subcategoryId: string;
  cadence: LibraryCadence;
  levelShown: 0 | 1 | 2;
  variantIndex: number;
  slot: 'primary' | 'alt1' | 'alt2';
}

/**
 * Result of buildMicroActions().
 * selectedMeta has up to 9 entries (3 tiles × 3 slots).
 * Each entry is a DISTINCT library action — not a difficulty variant.
 */
export interface BuildResult {
  microActions: MicroActions;
  selectedMeta: SelectedActionMeta[];
}
