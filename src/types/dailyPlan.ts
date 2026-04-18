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
  | 'lifestyle';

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
}

export interface NutritionOption {
  id: string;
  title: string;
  short_why: string;
  examples: string[];
  health_driver: string;
  highlighted: boolean;
}

export interface GenericAction {
  action_text: string;
  fallback: string;
  short_why: string;
}

interface MicroActionTileBase {
  label: string;
  why_intro?: string;
  why_bullet_state?: string;
  why_bullet_why?: string;
  why_bullet_impact?: string;
  health_driver?: string;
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

export interface LabsAction {
  action_text: string;
  sub_text: string;
  short_why: string;
  health_driver: string;
  why_intro: string;
  why_bullet_state: string;
  why_bullet_why: string;
  why_bullet_impact: string;
  metric_label: string;
  metric_value: string;
  metric_unit: string;
  metric_context: string;
  type?: 'lab';
}

export interface MicroActions {
  tiles: MicroActionTile[];
  labs: LabsAction | null;
}

export interface HealthDriver {
  rank: number;
  driver: string;
  evidence: string[];
}

export interface DailyPlanItem {
  category: string;
  priority: string;
  title: string;
  action: string;
  reason: string;
}

export interface WeeklyPlanItem {
  category: string;
  priority: string;
  title: string;
  strategy: string;
  reason: string;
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
