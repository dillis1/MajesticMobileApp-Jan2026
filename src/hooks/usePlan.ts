/**
 * Majestic Adaptive Plan — Data and derivation hook
 * Fetches plan state, zone data, derives daily targets, progress.
 */

import { useState, useCallback, useEffect } from 'react';
import { planService } from '../services/PlanService';
import {
  aggregatePlanZoneData,
  aggregatePlanStepsData,
  loadPlanCache,
  savePlanCache,
} from '../services/healthspanV1_2/HealthspanAggregator';
import { useUserProfile } from './useUserProfile';
import {
  PlanId,
  PlanState,
  WeeklyTargets,
  CompletedMinutes,
  PLAN_Z45_CAP,
  ZERO_MINUTES,
  STEPS_TARGET_DEFAULT,
} from '../types/plan';

/** Readiness low threshold (Section 11) */
const READINESS_LOW = 40;

/** Readiness adjustment multiplier when low */
const READINESS_ADJUST = 0.6;

export interface DailyTargets extends CompletedMinutes {}

export interface PlanDerivedData {
  todayPlanned: DailyTargets;
  todayCompleted: CompletedMinutes;
  progressTodayPct: number;
  thisWeekCompleted: CompletedMinutes;
  thisWeekTarget: WeeklyTargets;
  thisWeekStatus: 'ahead' | 'on_track' | 'behind' | null;
  lastWeekCompleted: CompletedMinutes;
  lastWeekTarget: WeeklyTargets;
  lastWeekStatus: 'above_target' | 'on_target' | 'slightly_under' | null;
  fourWeekAverage: CompletedMinutes | null;
  stepsToday: number;
  stepsThisWeek: number;
  stepsLastWeek: number;
  stepsFourWeekAverage: number | null;
  stepsTargetWeekly: number;
  stepsTargetDaily: number;
  stepsDataAvailable: boolean;
}

export interface UsePlanReturn {
  planState: PlanState | null;
  zoneData: PlanDerivedData | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  savePlan: (planId: PlanId, weeklyTargets: WeeklyTargets) => Promise<void>;
}

function sumMinutes(m: CompletedMinutes): number {
  return m.zone1 + m.zones2to3 + m.zones4to5 + m.strength;
}

/** Remaining days: Mon=7, Tue=6, ..., Sun=1 */
function getRemainingDays(): number {
  const d = new Date().getDay();
  return d === 0 ? 1 : 8 - d;
}

/** Derive today's planned minutes per category */
function deriveDailyTargets(
  weeklyTargets: WeeklyTargets,
  thisWeekCompleted: CompletedMinutes,
  readinessScore: number | null,
  planId: PlanId
): DailyTargets {
  const remaining = getRemainingDays();
  if (remaining <= 0) return { ...ZERO_MINUTES };

  const remainingWeekly = (target: number, completed: number) =>
    Math.max(0, target - completed);

  let base: DailyTargets = {
    zone1: remainingWeekly(weeklyTargets.zone1, thisWeekCompleted.zone1) / remaining,
    zones2to3: remainingWeekly(weeklyTargets.zones2to3, thisWeekCompleted.zones2to3) / remaining,
    zones4to5: remainingWeekly(weeklyTargets.zones4to5, thisWeekCompleted.zones4to5) / remaining,
    strength: remainingWeekly(weeklyTargets.strength, thisWeekCompleted.strength) / remaining,
  };

  if (readinessScore !== null && readinessScore < READINESS_LOW) {
    base = {
      zone1: base.zone1 * READINESS_ADJUST,
      zones2to3: base.zones2to3 * READINESS_ADJUST,
      zones4to5: base.zones4to5 * READINESS_ADJUST,
      strength: base.strength * READINESS_ADJUST,
    };
  }

  const z45Cap = PLAN_Z45_CAP[planId];
  const z45MaxPerDay = z45Cap / remaining;
  base.zones4to5 = Math.min(base.zones4to5, z45MaxPerDay);

  return {
    zone1: Math.round(base.zone1),
    zones2to3: Math.round(base.zones2to3),
    zones4to5: Math.round(base.zones4to5),
    strength: Math.round(base.strength),
  };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Progress today: per-category completion ratios, mean, capped at 100% */
function computeProgressToday(
  completed: CompletedMinutes,
  planned: DailyTargets,
  stepsToday: number,
  stepsTargetDaily: number,
  stepsDataAvailable: boolean
): number {
  const ratios: number[] = [];
  for (const key of ['zone1', 'zones2to3', 'zones4to5', 'strength'] as const) {
    if (planned[key] > 0) {
      ratios.push(clamp01(completed[key] / planned[key]));
    }
  }
  if (stepsTargetDaily > 0 && stepsDataAvailable) {
    ratios.push(clamp01(stepsToday / stepsTargetDaily));
  }
  if (ratios.length === 0) return 100;
  return Math.round(100 * (ratios.reduce((a, b) => a + b, 0) / ratios.length));
}

/** This week status: ahead / on_track / behind */
function computeThisWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets,
  stepsThisWeek: number,
  stepsTargetWeekly: number,
  stepsDataAvailable: boolean
): 'ahead' | 'on_track' | 'behind' | null {
  const ratios: number[] = [];
  const sumT = sumMinutes(target);
  if (sumT > 0) {
    ratios.push(clamp01(sumMinutes(completed) / sumT));
  }
  if (stepsTargetWeekly > 0 && stepsDataAvailable) {
    ratios.push(clamp01(stepsThisWeek / stepsTargetWeekly));
  }
  if (ratios.length === 0) return null;
  const Rweek = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  const daysElapsed = 8 - getRemainingDays();
  const expected = daysElapsed / 7;
  if (Rweek > expected + 0.1) return 'ahead';
  if (Rweek < expected - 0.1) return 'behind';
  return 'on_track';
}

/** Last week status: above_target / on_target / slightly_under (raw ratios, no clamp) */
function computeLastWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets,
  stepsLastWeek: number,
  stepsTargetWeekly: number,
  stepsDataAvailable: boolean
): 'above_target' | 'on_target' | 'slightly_under' | null {
  const ratios: number[] = [];
  const sumT = sumMinutes(target);
  if (sumT > 0) {
    ratios.push(sumMinutes(completed) / sumT);
  }
  if (stepsTargetWeekly > 0 && stepsDataAvailable) {
    ratios.push(stepsLastWeek / stepsTargetWeekly);
  }
  if (ratios.length === 0) return null;
  const Rlast = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  if (Rlast > 1.05) return 'above_target';
  if (Rlast >= 0.9) return 'on_target';
  return 'slightly_under';
}

/** Build PlanDerivedData from plan, zones, steps */
function buildDerivedData(
  plan: PlanState,
  zones: { todayCompleted: CompletedMinutes; thisWeekCompleted: CompletedMinutes; lastWeekCompleted: CompletedMinutes; fourWeekAverage: CompletedMinutes | null },
  steps: { stepsToday: number; stepsThisWeek: number; stepsLastWeek: number; stepsFourWeekAverage: number | null; stepsDataAvailable: boolean },
  readinessScore: number | null
): PlanDerivedData {
  const stepsTargetWeekly = plan.weeklyTargets.stepsPerWeek ?? STEPS_TARGET_DEFAULT;
  const stepsTargetDaily = Math.round(stepsTargetWeekly / 7);
  const todayPlanned = deriveDailyTargets(
    plan.weeklyTargets,
    zones.thisWeekCompleted,
    readinessScore,
    plan.planId
  );
  return {
    todayPlanned,
    todayCompleted: zones.todayCompleted,
    progressTodayPct: computeProgressToday(
      zones.todayCompleted,
      todayPlanned,
      steps.stepsToday,
      stepsTargetDaily,
      steps.stepsDataAvailable
    ),
    thisWeekCompleted: zones.thisWeekCompleted,
    thisWeekTarget: plan.weeklyTargets,
    thisWeekStatus: computeThisWeekStatus(
      zones.thisWeekCompleted,
      plan.weeklyTargets,
      steps.stepsThisWeek,
      stepsTargetWeekly,
      steps.stepsDataAvailable
    ),
    lastWeekCompleted: zones.lastWeekCompleted,
    lastWeekTarget: plan.weeklyTargets,
    lastWeekStatus: computeLastWeekStatus(
      zones.lastWeekCompleted,
      plan.weeklyTargets,
      steps.stepsLastWeek,
      stepsTargetWeekly,
      steps.stepsDataAvailable
    ),
    fourWeekAverage: zones.fourWeekAverage,
    stepsToday: steps.stepsToday,
    stepsThisWeek: steps.stepsThisWeek,
    stepsLastWeek: steps.stepsLastWeek,
    stepsFourWeekAverage: steps.stepsFourWeekAverage,
    stepsTargetWeekly,
    stepsTargetDaily,
    stepsDataAvailable: steps.stepsDataAvailable,
  };
}

export function usePlan(readinessScore: number | null): UsePlanReturn {
  const { chronologicalAge } = useUserProfile();
  const age = chronologicalAge ?? 35;

  const [planState, setPlanState] = useState<PlanState | null>(null);
  const [zoneData, setZoneData] = useState<PlanDerivedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    console.log('[usePlan] refetch started');
    setError(null);
    const plan = await planService.loadPlan();
    setPlanState(plan);

    const cached = await loadPlanCache();
    if (cached) {
      console.log('[usePlan] Using cached zone+steps (cache-first)');
      setZoneData(buildDerivedData(plan, cached.zoneData, cached.stepsData, readinessScore));
      setLoading(false);
      // Run aggregation in background; update when done
      Promise.all([aggregatePlanZoneData(age), aggregatePlanStepsData()])
        .then(([zones, steps]) => {
          setZoneData(buildDerivedData(plan, zones, steps, readinessScore));
          savePlanCache(zones, steps).catch(() => {});
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load plan'));
      return;
    }

    console.log('[usePlan] No cache, aggregating zones+steps...');
    setLoading(true);
    try {
      const [zones, steps] = await Promise.all([
        aggregatePlanZoneData(age),
        aggregatePlanStepsData(),
      ]);
      setZoneData(buildDerivedData(plan, zones, steps, readinessScore));
      await savePlanCache(zones, steps);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load plan');
    } finally {
      setLoading(false);
    }
  }, [age, readinessScore]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const savePlan = useCallback(async (planId: PlanId, weeklyTargets: WeeklyTargets) => {
    const updated = await planService.savePlan(planId, weeklyTargets);
    setPlanState(updated);
    await refetch();
  }, [refetch]);

  return {
    planState,
    zoneData,
    loading,
    error,
    refetch,
    savePlan,
  };
}
