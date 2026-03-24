/**
 * Majestic Adaptive Plan — Data and derivation hook
 * Fetches plan state, zone data, derives daily targets, progress.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { planService } from '../services/PlanService';
import {
  aggregatePlanZoneData,
  aggregatePlanStepsData,
  getPlanCacheDayKey,
  loadPlanCache,
  savePlanCache,
  PLAN_LAST_KNOWN_AGE_KEY,
  PlanZoneData,
  WorkoutSummary as PlanWorkoutSummary,
} from '../services/healthspanV1_2/HealthspanAggregator';
import { sumMinutes } from '../services/healthspanV1_2/planUtils';
import { tryBeginPlanRefreshAsync, endPlanRefresh } from '../services/PlanRefreshBridge';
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
import { getSystemSuggestedTargets } from '../services/PlanVo2Lookup';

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
  workouts?: PlanWorkoutSummary[]; // populated from live aggregation only; absent on cache hits
}

export interface UsePlanReturn {
  planState: PlanState | null;
  zoneData: PlanDerivedData | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  reloadFromCacheOnly: () => Promise<void>;
  savePlan: (planId: PlanId, weeklyTargets: WeeklyTargets, options?: { userHasOverridden?: boolean }) => Promise<void>;
  resetToRecommended: () => Promise<void>;
  getRecommendedTargets: (planId: PlanId) => WeeklyTargets;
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

/** Progress today: training minutes only (no steps), per plan spec */
function computeProgressToday(
  completed: CompletedMinutes,
  planned: DailyTargets
): number {
  const ratios: number[] = [];
  for (const key of ['zone1', 'zones2to3', 'zones4to5', 'strength'] as const) {
    if (planned[key] > 0) {
      ratios.push(clamp01(completed[key] / planned[key]));
    }
  }
  if (ratios.length === 0) return 100;
  return Math.round(100 * (ratios.reduce((a, b) => a + b, 0) / ratios.length));
}

/** This week status: training minutes only (no steps), per plan spec */
function computeThisWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets
): 'ahead' | 'on_track' | 'behind' | null {
  const sumT = sumMinutes(target);
  if (sumT <= 0) return null;
  const Rweek = clamp01(sumMinutes(completed) / sumT);
  const daysElapsed = 8 - getRemainingDays();
  const expected = daysElapsed / 7;
  if (Rweek > expected + 0.1) return 'ahead';
  if (Rweek < expected - 0.1) return 'behind';
  return 'on_track';
}

/** Last week status: training minutes only (no steps), per plan spec */
function computeLastWeekStatus(
  completed: CompletedMinutes,
  target: WeeklyTargets
): 'above_target' | 'on_target' | 'slightly_under' | null {
  const sumT = sumMinutes(target);
  if (sumT <= 0) return null;
  const Rlast = sumMinutes(completed) / sumT;
  if (Rlast > 1.05) return 'above_target';
  if (Rlast >= 0.9) return 'on_target';
  return 'slightly_under';
}

/** Build PlanDerivedData from plan, zones, steps */
function buildDerivedData(
  plan: PlanState,
  zones: PlanZoneData,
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
    progressTodayPct: computeProgressToday(zones.todayCompleted, todayPlanned),
    thisWeekCompleted: zones.thisWeekCompleted,
    thisWeekTarget: plan.weeklyTargets,
    thisWeekStatus: computeThisWeekStatus(zones.thisWeekCompleted, plan.weeklyTargets),
    lastWeekCompleted: zones.lastWeekCompleted,
    lastWeekTarget: plan.weeklyTargets,
    lastWeekStatus: computeLastWeekStatus(zones.lastWeekCompleted, plan.weeklyTargets),
    fourWeekAverage: zones.fourWeekAverage,
    stepsToday: steps.stepsToday,
    stepsThisWeek: steps.stepsThisWeek,
    stepsLastWeek: steps.stepsLastWeek,
    stepsFourWeekAverage: steps.stepsFourWeekAverage,
    stepsTargetWeekly,
    stepsTargetDaily,
    stepsDataAvailable: steps.stepsDataAvailable,
    workouts: zones.workouts, // undefined on cache hits (stripped before serialization)
  };
}

function targetsDiffer(a: WeeklyTargets, b: WeeklyTargets): boolean {
  return (
    a.zone1 !== b.zone1 ||
    a.zones2to3 !== b.zones2to3 ||
    a.zones4to5 !== b.zones4to5 ||
    a.strength !== b.strength ||
    (a.stepsPerWeek ?? STEPS_TARGET_DEFAULT) !== (b.stepsPerWeek ?? STEPS_TARGET_DEFAULT)
  );
}

export interface UsePlanOptions {
  fitnessLoadComplete?: boolean;
  getRenderId?: () => number;
}

export function usePlan(
  readinessScore: number | null,
  vo2MaxValue: number,
  options?: UsePlanOptions
): UsePlanReturn {
  const { chronologicalAge } = useUserProfile();
  const age = chronologicalAge ?? 35;
  const fitnessLoadComplete = options?.fitnessLoadComplete ?? false;
  const getRenderId = options?.getRenderId;

  const [planState, setPlanState] = useState<PlanState | null>(null);
  const [zoneData, setZoneData] = useState<PlanDerivedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const currentZoneDataRef = useRef<{
    todayCompleted: CompletedMinutes;
    thisWeekCompleted: CompletedMinutes;
    lastWeekCompleted: CompletedMinutes;
    fourWeekAverage: CompletedMinutes | null;
  } | null>(null);
  const zoneVersionRef = useRef(0);
  const runSequenceRef = useRef(0);
  const isComputingRef = useRef(false);
  const backgroundRefreshKeyRef = useRef<string | null>(null);
  const lockDeniedRetryRef = useRef<{ intervalId: ReturnType<typeof setInterval>; timeoutId: ReturnType<typeof setTimeout> } | null>(null);

  // A2: Persist age for BG aggregation (FG writes when known)
  useEffect(() => {
    const value = String(age);
    AsyncStorage.setItem(PLAN_LAST_KNOWN_AGE_KEY, value).catch(() => {});
  }, [age]);

  const reloadFromCacheOnly = useCallback(async () => {
    const cached = await loadPlanCache();
    if (!cached || !planState) return;
    setZoneData(buildDerivedData(planState, cached.zoneData, cached.stepsData, readinessScore));
    currentZoneDataRef.current = cached.zoneData;
    zoneVersionRef.current += 1;
  }, [planState, readinessScore]);

  // Safeguard 3: Re-read cache on app foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') reloadFromCacheOnly();
    });
    return () => sub.remove();
  }, [reloadFromCacheOnly]);

  const refetch = useCallback(async () => {
    if (isComputingRef.current) {
      console.log('[PlanZoneDiagnostic:GUARD]', 'REFETCH_SKIPPED_ALREADY_COMPUTING');
      return;
    }

    const runId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `run-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    runSequenceRef.current += 1;
    const runSeq = runSequenceRef.current;
    const cached = await loadPlanCache({ runId });

    console.log('[usePlan] refetch started');
    setError(null);
    let plan = await planService.loadPlan();

    const effectiveVo2 =
      fitnessLoadComplete && vo2MaxValue === 0 ? null : vo2MaxValue;
    const suggestion = getSystemSuggestedTargets(effectiveVo2, plan.planId);
    const mayPersistSuggestion =
      fitnessLoadComplete || vo2MaxValue !== 0;
    if (
      mayPersistSuggestion &&
      !plan.userHasOverridden &&
      targetsDiffer(plan.weeklyTargets, suggestion)
    ) {
      plan = await planService.savePlan(plan.planId, suggestion, {
        userHasOverridden: false,
      });
    }
    setPlanState(plan);

    function startAggregation(plan: PlanState, runId: string, runSeq: number, nativeRunId?: string) {
      isComputingRef.current = true;
      try {
        return Promise.all([
          aggregatePlanZoneData(age, runId, runSeq),
          aggregatePlanStepsData(),
        ])
          .then(([zones, steps]) => {
            setZoneData(buildDerivedData(plan, zones, steps, readinessScore));
            currentZoneDataRef.current = zones;
            zoneVersionRef.current += 1;
            savePlanCache(zones, steps).catch(() => {});
            if (nativeRunId) endPlanRefresh(true, nativeRunId);
          })
          .catch((e) => {
            setError(e instanceof Error ? e.message : 'Failed to load plan');
            if (nativeRunId) endPlanRefresh(false, nativeRunId);
          })
          .finally(() => {
            isComputingRef.current = false;
          });
      } catch (e) {
        isComputingRef.current = false;
        if (nativeRunId) endPlanRefresh(false, nativeRunId);
        throw e;
      }
    }

    if (cached) {
      setZoneData(buildDerivedData(plan, cached.zoneData, cached.stepsData, readinessScore));
      currentZoneDataRef.current = cached.zoneData;
      zoneVersionRef.current += 1;
      setLoading(false);
      console.log('[usePlan] Using cached zone+steps (cache-first)');
      const dayKey = getPlanCacheDayKey();
      if (backgroundRefreshKeyRef.current !== dayKey) {
        const lock = await tryBeginPlanRefreshAsync('fg');
        if (lock.ok && lock.runId) {
          backgroundRefreshKeyRef.current = dayKey;
          console.log('[PlanZoneDiagnostic:GUARD]', { runId, runSeq, phase: 'cache-hit-background' }, 'ACQUIRED');
          startAggregation(plan, runId, runSeq, lock.runId);
        }
      }
      return;
    }

    console.log('[usePlan] No cache, aggregating zones+steps...');
    setLoading(true);
    setError(null);

    // Clear any previous retry timers
    if (lockDeniedRetryRef.current) {
      clearInterval(lockDeniedRetryRef.current.intervalId);
      clearTimeout(lockDeniedRetryRef.current.timeoutId);
      lockDeniedRetryRef.current = null;
    }

    const lock = await tryBeginPlanRefreshAsync('fg');
    if (!lock.ok) {
      // Safeguard 2: cache miss + lock denied — retry loadPlanCache every 12s for 90s, then one more lock attempt
      const RETRY_INTERVAL_MS = 12_000;
      const RETRY_WINDOW_MS = 90_000;
      let elapsed = 0;
      const intervalId = setInterval(async () => {
        elapsed += RETRY_INTERVAL_MS;
        const cached = await loadPlanCache();
        if (cached) {
          if (lockDeniedRetryRef.current) {
            clearInterval(lockDeniedRetryRef.current.intervalId);
            clearTimeout(lockDeniedRetryRef.current.timeoutId);
            lockDeniedRetryRef.current = null;
          }
          setZoneData(buildDerivedData(plan, cached.zoneData, cached.stepsData, readinessScore));
          currentZoneDataRef.current = cached.zoneData;
          zoneVersionRef.current += 1;
          setLoading(false);
          setError(null);
          return;
        }
      }, RETRY_INTERVAL_MS);
      const timeoutId = setTimeout(async () => {
        if (lockDeniedRetryRef.current) {
          clearInterval(lockDeniedRetryRef.current.intervalId);
          lockDeniedRetryRef.current = null;
        }
        const lastLock = await tryBeginPlanRefreshAsync('fg');
        if (lastLock.ok && lastLock.runId) {
          try {
            await startAggregation(plan, runId, runSeq, lastLock.runId);
          } finally {
            setLoading(false);
          }
        } else {
          setLoading(false);
          setError('Plan will update shortly. Pull to refresh.');
        }
      }, RETRY_WINDOW_MS);
      lockDeniedRetryRef.current = { intervalId, timeoutId };
      return;
    }

    if (isComputingRef.current) {
      setLoading(false);
      return;
    }
    console.log('[PlanZoneDiagnostic:GUARD]', { runId, runSeq, phase: 'cache-miss' }, 'ACQUIRED');
    try {
      await startAggregation(plan, runId, runSeq, lock.runId);
    } catch (_e) {
      // startAggregation already setError and clears isComputingRef
    } finally {
      setLoading(false);
    }
  }, [age, readinessScore, vo2MaxValue, fitnessLoadComplete, getRenderId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const savePlan = useCallback(
    async (
      planId: PlanId,
      weeklyTargets: WeeklyTargets,
      saveOptions?: { userHasOverridden?: boolean }
    ) => {
      const updated = await planService.savePlan(planId, weeklyTargets, saveOptions);
      setPlanState(updated);
      await refetch();
    },
    [refetch]
  );

  const getRecommendedTargets = useCallback(
    (planId: PlanId): WeeklyTargets => {
      const effectiveVo2 =
        fitnessLoadComplete && vo2MaxValue === 0 ? null : vo2MaxValue;
      return getSystemSuggestedTargets(effectiveVo2, planId);
    },
    [vo2MaxValue, fitnessLoadComplete]
  );

  const resetToRecommended = useCallback(async () => {
    if (!planState) return;
    const suggestion = getRecommendedTargets(planState.planId);
    await savePlan(planState.planId, suggestion, { userHasOverridden: false });
  }, [planState, getRecommendedTargets, savePlan]);

  return {
    planState,
    zoneData,
    loading,
    error,
    refetch,
    reloadFromCacheOnly,
    savePlan,
    resetToRecommended,
    getRecommendedTargets,
  };
}
