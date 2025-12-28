/**
 * usePhysicalEffort Hook
 * 
 * React hook for accessing Physical Effort data.
 */

import { useState, useEffect, useCallback } from 'react';
import { 
  PhysicalEffortData, 
  ActivitySummary,
} from '../types/physicalEffort';
import { HealthKitNotInitializedError } from '../services/HealthKitErrors';
import { getPhysicalEffortService } from '../services/PhysicalEffortService';
import HealthKitService from '../services/HealthKitBridge';

interface UsePhysicalEffortResult {
  data: PhysicalEffortData | null;
  activitySummary: ActivitySummary | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const DEFAULT_ACTIVITY_SUMMARY: ActivitySummary = {
  steps: 0,
  activeCalories: 0,
  exerciseMinutes: 0,
  walkingDistance: 0,
  workouts: [],
};

export function usePhysicalEffort(): UsePhysicalEffortResult {
  console.log('[CRASH-TRACE] 1️⃣ usePhysicalEffort hook mounting...');
  
  const [data, setData] = useState<PhysicalEffortData | null>(null);
  const [activitySummary, setActivitySummary] = useState<ActivitySummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const runId = `physicalEffort-${Date.now()}`;
    const start = Date.now();
    console.log(`[CRASH-TRACE][${runId}] 2️⃣ fetchData called...`);
    try {
      setIsLoading(true);
      setError(null);

      console.log(`[CRASH-TRACE][${runId}] 3️⃣ Getting PhysicalEffortService...`);
      const service = getPhysicalEffortService();
      console.log(`[CRASH-TRACE][${runId}] 4️⃣ Got service, calling calculate()...`);
      
      // Fetch both in parallel
      const [effortData, summary] = await Promise.all([
        service.calculate(),
        service.getActivitySummaryToday(),
      ]);

      setData(effortData);
      setActivitySummary(summary);
      console.log(`[CRASH-TRACE][${runId}] ✅ success in ${Date.now() - start}ms`);
    } catch (err) {
      console.error(`[usePhysicalEffort][${runId}] Error:`, err);

      if (err instanceof HealthKitNotInitializedError) {
        console.warn(`[usePhysicalEffort][${runId}] HealthKit not initialized; returning defaults`);
        setError('HealthKit not initialized');
        setData(null);
        setActivitySummary(DEFAULT_ACTIVITY_SUMMARY);
      } else {
        setError(err instanceof Error ? err.message : 'Unknown error');
        // Set default data on error
        setData(null);
        setActivitySummary(DEFAULT_ACTIVITY_SUMMARY);
      }

      console.error(`[CRASH-TRACE][${runId}] failed in ${Date.now() - start}ms:`, err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    HealthKitService.clearCache();
    await fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data,
    activitySummary,
    isLoading,
    error,
    refresh,
  };
}

export default usePhysicalEffort;
