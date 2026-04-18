import { useCallback, useEffect, useState } from 'react';
import { fetchDailyPlan, generateDailyPlan } from '../services/DailyPlanService';
import type { DailyPlan } from '../types/dailyPlan';

interface UseDailyPlanResult {
  plan: DailyPlan | null;
  planRev: number;
  loading: boolean;
  generating: boolean;
  error: string | null;
  canGenerate: boolean;
  regenerate: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useDailyPlan(): UseDailyPlanResult {
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [planRev, setPlanRev] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [canGenerate, setCanGenerate] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDailyPlan();
      setPlan(res.daily_plan);
      setPlanRev(r => r + 1);
      setCanGenerate(res.can_generate);
    } catch (e: any) {
      setError(e?.message || 'Failed to load plan');
    } finally {
      setLoading(false);
    }
  }, []);

  const regenerate = useCallback(async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await generateDailyPlan();
      setPlan(res.daily_plan);
      setPlanRev(r => r + 1);
    } catch (e: any) {
      setError(e?.message || 'Failed to generate plan');
    } finally {
      setGenerating(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { plan, planRev, loading, generating, error, canGenerate, regenerate, refresh };
}
