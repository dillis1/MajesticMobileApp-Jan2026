/**
 * Bridge to native Plan refresh lock and BG task.
 * When native module is missing (e.g. Android), lock calls no-op and return ok: true so FG runs.
 */

import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import { runPlanAggregationBackground } from './healthspanV1_2/HealthspanAggregator';

const PLAN_REFRESH_EVENT = 'RunPlanAggregation';

export type PlanRefreshSource = 'bg' | 'fg';

export interface TryBeginPlanRefreshResult {
  ok: boolean;
  runId?: string;
}

let eventSubscription: { remove: () => void } | null = null;

type PlanRefreshModuleType = {
  tryBeginPlanRefresh: (source: string, callback: (ok: boolean, runId: string | null) => void) => void;
  endPlanRefresh: (success: boolean, runId: string) => void;
  schedulePlanRefresh?: () => void;
  markPlanDirty?: () => void;
};

function getPlanRefreshModule(): PlanRefreshModuleType | null {
  const mod = NativeModules.PlanRefreshModule;
  if (mod && typeof mod.tryBeginPlanRefresh === 'function' && typeof mod.endPlanRefresh === 'function') {
    return mod;
  }
  return null;
}

/**
 * Try to acquire the Plan refresh lock (async; native uses callback).
 * When native is missing, resolves with { ok: true } so FG can compute.
 */
export function tryBeginPlanRefreshAsync(source: PlanRefreshSource): Promise<TryBeginPlanRefreshResult> {
  const mod = getPlanRefreshModule();
  if (!mod) {
    return Promise.resolve({ ok: true });
  }
  return new Promise((resolve) => {
    mod.tryBeginPlanRefresh(source, (ok: boolean, runId: string | null) => {
      resolve({ ok: !!ok, runId: runId ?? undefined });
    });
  });
}

/** Sync wrapper; only safe when native is missing (returns { ok: true }). Prefer tryBeginPlanRefreshAsync. */
export function tryBeginPlanRefresh(source: PlanRefreshSource): TryBeginPlanRefreshResult {
  const mod = getPlanRefreshModule();
  if (!mod) return { ok: true };
  return { ok: false };
}

/**
 * Release the Plan refresh lock. No-op when native is missing or when runId does not match (idempotent).
 */
export function endPlanRefresh(success: boolean, runId: string): void {
  const mod = getPlanRefreshModule();
  if (!mod) return;
  mod.endPlanRefresh(success, runId);
}

/**
 * Subscribe to native BG task events: run aggregation then call endPlanRefresh.
 * Call once at app startup (e.g. in root or Plan provider). Safe to call when native module is missing.
 */
export function subscribeToPlanBackgroundRefresh(): void {
  if (Platform.OS !== 'ios') return;
  const mod = getPlanRefreshModule();
  if (!mod) return;
  const emitter = new NativeEventEmitter(mod);
  eventSubscription?.remove();
  eventSubscription = emitter.addListener(PLAN_REFRESH_EVENT, async (payload: { runId: string }) => {
    const runId = payload?.runId ?? '';
    try {
      await runPlanAggregationBackground();
      endPlanRefresh(true, runId);
    } catch (_e) {
      endPlanRefresh(false, runId);
    }
  });
}

export function isPlanRefreshNativeAvailable(): boolean {
  return getPlanRefreshModule() != null;
}

/**
 * Call after the single onboarding permission request so Plan observers register for first-time users. No-op if native module missing.
 */
export function registerPlanObserversIfNeeded(): void {
  const mod = getPlanRefreshModule();
  if (mod?.registerPlanObserversIfNeeded) mod.registerPlanObserversIfNeeded();
}
