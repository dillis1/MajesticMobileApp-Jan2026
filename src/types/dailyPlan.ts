import type { LibraryCadence } from './libraryCommon';

export type MicroActionTileType =
  | 'exercise'
  | 'nutrition'
  | 'sleep'
  | 'stress'
  | 'supplement'
  | 'breathing'
  | 'recovery'
  | 'hydration'
  | 'mindfulness'
  | 'lifestyle'
  | 'lab';

export interface ZoneBreakdown {
  zone1: number;
  zones2to3: number;
  zones4to5: number;
  strength: number;
  steps: number;
}

export interface ExerciseLevel {
  level: 0 | 1 | 2;
  action_text: string;
  fallback: string;
  short_why: string;
}

export interface Exercise {
  name: string;
  priority: number;
  health_driver: string;
  why_intro: string;
  why_bullet_state: string;
  why_bullet_why: string;
  why_bullet_impact: string;
  levels: ExerciseLevel[];
  // Optional library fields — present when tile was built by MicroActionSelector
  actionId?: string;
  cadence?: LibraryCadence;
  levelShown?: 0 | 1 | 2;   // initial display level (independently adjustable per slot)
  subcategoryId?: string;
}

export interface NutritionOption {
  id: string;
  title: string;
  short_why: string;
  examples: string[];
  health_driver: string;
  highlighted: boolean;
  // Optional library fields — present when tile was built by MicroActionSelector
  actionId?: string;
  cadence?: LibraryCadence;
  level?: 0 | 1 | 2;
  subcategoryId?: string;
}

export interface GenericAction {
  action_text: string;
  fallback: string;
  short_why: string;
  // Optional library fields — present when tile was built by MicroActionSelector
  actionId?: string;
  cadence?: LibraryCadence;
  level?: 0 | 1 | 2;
  subcategoryId?: string;
}

interface MicroActionTileBase {
  label: string;
  why_intro?: string;
  why_bullet_state?: string;
  why_bullet_why?: string;
  why_bullet_impact?: string;
  health_driver?: string;
  /** 1–2 health driver strings that led to this tile being selected. */
  source_drivers?: string[];
}

export interface ExerciseTile extends MicroActionTileBase {
  type: 'exercise';
  exercises: Exercise[];
  breakdown_this_week: ZoneBreakdown;
  breakdown_last_week: ZoneBreakdown;
}

export interface NutritionTile extends MicroActionTileBase {
  type: 'nutrition';
  options: NutritionOption[];
}

export interface GenericTile extends MicroActionTileBase {
  type: Exclude<MicroActionTileType, 'exercise' | 'nutrition'>;
  actions: GenericAction[];
}

export type MicroActionTile = ExerciseTile | NutritionTile | GenericTile;

export interface MicroActions {
  tiles: MicroActionTile[];
}

/**
 * Strategy tags emitted by the AI on each plan item.
 * Used by MicroActionNormalizer to weight tiles and subcategories.
 * All fields optional — system falls back gracefully when absent.
 */
export interface MicroActionTags {
  tile_ids?: string[];
  subcategory_ids?: string[];
  weekly_frequency?: number;
  starting_intensity?: 0 | 1 | 2;
}

export interface HealthDriver {
  rank: number;
  driver: string;
  evidence: string[];
  micro_action_tags?: MicroActionTags;
}

export interface DailyPlanItem {
  category: string;
  priority: string;
  title: string;
  action: string;
  reason: string;
  micro_action_tags?: MicroActionTags;
}

export interface WeeklyPlanItem {
  category: string;
  priority: string;
  title: string;
  strategy: string;
  reason: string;
  micro_action_tags?: MicroActionTags;
}

export interface DailyPlan {
  plan_date: string;
  micro_actions: MicroActions;
  health_drivers: HealthDriver[];
  daily_plan: DailyPlanItem[];
  weekly_plan: WeeklyPlanItem[];
  generated_at?: string;
}

export interface DailyPlanFetchResponse {
  daily_plan: DailyPlan | null;
  can_generate: boolean;
}

export interface DailyPlanGenerateResponse {
  success: boolean;
  daily_plan: DailyPlan;
}
