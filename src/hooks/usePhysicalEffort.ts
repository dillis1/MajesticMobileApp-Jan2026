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
  const [data, setData] = useState<PhysicalEffortData | null>(null);
  const [activitySummary, setActivitySummary] = useState<ActivitySummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const service = getPhysicalEffortService();
      
      // Fetch both in parallel
      const [effortData, summary] = await Promise.all([
        service.calculate(),
        service.getActivitySummaryToday(),
      ]);

      setData(effortData);
      setActivitySummary(summary);
    } catch (err) {
      if (err instanceof HealthKitNotInitializedError) {
        setError('HealthKit not initialized');
        setData(null);
        setActivitySummary(DEFAULT_ACTIVITY_SUMMARY);
      } else {
        setError(err instanceof Error ? err.message : 'Unknown error');
        // Set default data on error
        setData(null);
        setActivitySummary(DEFAULT_ACTIVITY_SUMMARY);
      }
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
