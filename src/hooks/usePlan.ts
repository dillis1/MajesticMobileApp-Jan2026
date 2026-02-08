/**
 * Majestic Adaptive Plan — Data and derivation hook
 * Fetches plan state, zone data, derives daily targets, progress.
 */

import { useState, useCallback, useEffect } from 'react';
import { planService } from '../services/PlanService';
import { aggregatePlanZoneData } from '../services/healthspanV1_2/HealthspanAggregator';
import { useUserProfile } from './useUserProfile';
import {
  PlanId,
  PlanState,
  WeeklyTargets,
  CompletedMinutes,
  PLAN_Z45_CAP,
  ZERO_MINUTES,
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

/** Progress today: min(100%, sum(completed)/sum(planned)) */
function computeProgressToday(
  completed: CompletedMinutes,
  planned: DailyTargets
): number {
  const sumP = sumMinutes(planned);
  const sumC = sumMinutes(completed);
  if (sumP <= 0) return 100;
  return Math.min(100, (sumC / sumP) * 100);
}

/** This week status: ahead / on_track / behind */
function computeThisWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets
): 'ahead' | 'on_track' | 'behind' | null {
  const sumT = sumMinutes(target);
  if (sumT <= 0) return null;
  const daysElapsed = 8 - getRemainingDays();
  const expectedProp = daysElapsed / 7;
  const actualProp = sumMinutes(completed) / sumT;
  if (actualProp > expectedProp + 0.1) return 'ahead';
  if (actualProp < expectedProp - 0.1) return 'behind';
  return 'on_track';
}

/** Last week status: above_target / on_target / slightly_under */
function computeLastWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets
): 'above_target' | 'on_target' | 'slightly_under' | null {
  const sumT = sumMinutes(target);
  if (sumT <= 0) return null;
  const pct = (sumMinutes(completed) / sumT) * 100;
  if (pct > 105) return 'above_target';
  if (pct >= 90) return 'on_target';
  return 'slightly_under';
}

export function usePlan(readinessScore: number | null): UsePlanReturn {
  const { chronologicalAge } = useUserProfile();
  const age = chronologicalAge ?? 35;

  const [planState, setPlanState] = useState<PlanState | null>(null);
  const [zoneData, setZoneData] = useState<PlanDerivedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plan, zones] = await Promise.all([
        planService.loadPlan(),
        aggregatePlanZoneData(age),
      ]);
      setPlanState(plan);

      const todayPlanned = deriveDailyTargets(
        plan.weeklyTargets,
        zones.thisWeekCompleted,
        readinessScore,
        plan.planId
      );

      const progressTodayPct = computeProgressToday(zones.todayCompleted, todayPlanned);
      const thisWeekStatus = computeThisWeekStatus(zones.thisWeekCompleted, plan.weeklyTargets);
      const lastWeekStatus = computeLastWeekStatus(zones.lastWeekCompleted, plan.weeklyTargets);

      setZoneData({
        todayPlanned,
        todayCompleted: zones.todayCompleted,
        progressTodayPct,
        thisWeekCompleted: zones.thisWeekCompleted,
        thisWeekTarget: plan.weeklyTargets,
        thisWeekStatus,
        lastWeekCompleted: zones.lastWeekCompleted,
        lastWeekTarget: plan.weeklyTargets,
        lastWeekStatus,
        fourWeekAverage: zones.fourWeekAverage,
      });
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
