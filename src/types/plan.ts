/**
 * Majestic Adaptive Plan System — Types
 * @see docs/majestic-adaptive-plan-spec-v1.md
 */

/** Plan identifiers supported in v1 */
export type PlanId = 'feel_better' | 'improve_cardio' | 'get_stronger';

/** Zone category minutes (completed or target) */
export interface ZoneCategoryMinutes {
  zone1: number;
  zones2to3: number;
  zones4to5: number;
  strength: number;
}

/** Weekly targets per category (user-defined) */
export interface WeeklyTargets extends ZoneCategoryMinutes {
  stepsPerWeek?: number; // steps per week (different units than minutes)
}

/** Completed minutes for a period */
export interface CompletedMinutes extends ZoneCategoryMinutes {}

/** Daily planned targets (derived from weekly) */
export type DailyTargets = ZoneCategoryMinutes;

/** Plan-specific guidance ranges (Section 7) */
export interface PlanGuidanceRanges {
  zone1: { min: number; max: number };
  zones2to3: { min: number; max: number };
  zones4to5: { min: number; max: number };
  strength: { min: number; max: number };
  steps: { min: number; max: number }; // daily steps
}

/** Plan-specific Zone 4-5 cap (weekly max during derivation) */
export const PLAN_Z45_CAP: Record<PlanId, number> = {
  feel_better: 15,
  improve_cardio: 45,
  get_stronger: 30,
};

/** Guidance ranges by plan (Section 7) */
export const PLAN_GUIDANCE: Record<PlanId, PlanGuidanceRanges> = {
  feel_better: {
    zone1: { min: 120, max: 240 },
    zones2to3: { min: 45, max: 120 },
    zones4to5: { min: 0, max: 15 },
    strength: { min: 45, max: 90 },
    steps: { min: 7000, max: 10000 }, // daily
  },
  improve_cardio: {
    zone1: { min: 45, max: 90 },
    zones2to3: { min: 120, max: 210 },
    zones4to5: { min: 20, max: 45 },
    strength: { min: 45, max: 90 },
    steps: { min: 8000, max: 12000 }, // daily
  },
  get_stronger: {
    zone1: { min: 45, max: 90 },
    zones2to3: { min: 60, max: 120 },
    zones4to5: { min: 15, max: 30 },
    strength: { min: 90, max: 180 },
    steps: { min: 6000, max: 9000 }, // daily
  },
};

/** Default steps target (weekly); midpoint of Feel Better 49k–70k */
export const STEPS_TARGET_DEFAULT = 59_500;

/** Default plan and targets (Section 10: Feel Better, midpoint of ranges) */
export const DEFAULT_PLAN_ID: PlanId = 'feel_better';

export const DEFAULT_WEEKLY_TARGETS: WeeklyTargets = {
  zone1: 180, // midpoint of 120–240
  zones2to3: 85, // midpoint of 45–120, rounded to 5
  zones4to5: 10, // midpoint of 0–15, rounded to 5
  strength: 65, // midpoint of 45–90, rounded to 5
  stepsPerWeek: 59_500, // midpoint of Feel Better 49k–70k
};

/** Persisted plan state */
export interface PlanState {
  planId: PlanId;
  weeklyTargets: WeeklyTargets;
  lastUpdated: string; // ISO
  /** If true, do not replace weeklyTargets with system suggestion when VO2/suggestion changes. */
  userHasOverridden?: boolean;
}

/** Zero category minutes */
export const ZERO_MINUTES: ZoneCategoryMinutes = {
  zone1: 0,
  zones2to3: 0,
  zones4to5: 0,
  strength: 0,
};
