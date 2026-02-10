/**
 * Majestic Adaptive Plan — Persistence Service
 * Stores plan choice and weekly targets in AsyncStorage.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PlanId,
  PlanState,
  WeeklyTargets,
  DEFAULT_PLAN_ID,
  DEFAULT_WEEKLY_TARGETS,
  STEPS_TARGET_DEFAULT,
} from '../types/plan';

const PLAN_STORAGE_KEY = 'majestic_plan_state_v1';

export class PlanService {
  private static instance: PlanService;
  private cached: PlanState | null = null;

  private constructor() {}

  static getInstance(): PlanService {
    if (!PlanService.instance) {
      PlanService.instance = new PlanService();
    }
    return PlanService.instance;
  }

  async loadPlan(): Promise<PlanState> {
    if (this.cached) return this.cached;
    try {
      const json = await AsyncStorage.getItem(PLAN_STORAGE_KEY);
      if (!json) return this.getDefaultState();
      const parsed = JSON.parse(json) as PlanState;
      if (!parsed.planId || !parsed.weeklyTargets) return this.getDefaultState();
      if (parsed.weeklyTargets.stepsPerWeek == null) {
        parsed.weeklyTargets.stepsPerWeek = STEPS_TARGET_DEFAULT;
      }
      if (parsed.userHasOverridden === undefined) {
        parsed.userHasOverridden = true;
      }
      this.cached = parsed;
      return parsed;
    } catch {
      return this.getDefaultState();
    }
  }

  async savePlan(
    planId: PlanId,
    weeklyTargets: WeeklyTargets,
    options?: { userHasOverridden?: boolean }
  ): Promise<PlanState> {
    const state: PlanState = {
      planId,
      weeklyTargets,
      lastUpdated: new Date().toISOString(),
      userHasOverridden: options?.userHasOverridden ?? this.cached?.userHasOverridden ?? false,
    };
    try {
      await AsyncStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(state));
      this.cached = state;
      return state;
    } catch (error) {
      console.error('[PlanService] Error saving plan:', error);
      throw error;
    }
  }

  private getDefaultState(): PlanState {
    const state: PlanState = {
      planId: DEFAULT_PLAN_ID,
      weeklyTargets: { ...DEFAULT_WEEKLY_TARGETS },
      lastUpdated: new Date().toISOString(),
      userHasOverridden: false,
    };
    this.cached = state;
    return state;
  }

  /** Invalidate cache (e.g. after external changes) */
  invalidateCache(): void {
    this.cached = null;
  }
}

export const planService = PlanService.getInstance();
