/**
 * Healthspan v1.2 React Hook
 * 
 * Integrates Healthspan calculations with UI, handling data fetching,
 * aggregation, and state management.
 */

import { useState, useEffect, useCallback } from 'react';
import { PaceOfAgingResult, Sex } from '../types/healthspanV1_2';
import { computePaceOfAging } from '../services/healthspanV1_2/HealthspanServiceV1_2';
import { aggregateHealthspanInputs, AggregatorResult } from '../services/healthspanV1_2/HealthspanAggregator';
import { useUserProfile } from './useUserProfile';

// ============================================================================
// TYPES
// ============================================================================

export interface UseHealthspanV1_2Return {
  paceResult: PaceOfAgingResult | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  qualityFlags: {
    insufficientSleep?: boolean;
    missingWorkouts?: boolean;
    sparseVo2?: boolean;
    missingBodyComp?: boolean;
  };
  lastUpdated: Date | null;
}

// ============================================================================
// HOOK
// ============================================================================

export function useHealthspanV1_2(): UseHealthspanV1_2Return {
  const [paceResult, setPaceResult] = useState<PaceOfAgingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qualityFlags, setQualityFlags] = useState<UseHealthspanV1_2Return['qualityFlags']>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Get user profile for age and sex
  const { profile } = useUserProfile();

  const fetchData = useCallback(async () => {
    // Check if we have required user profile data
    if (!profile) {
      console.log('[useHealthspanV1_2] No user profile available');
      setLoading(false);
      return;
    }

    // Calculate age from date of birth or use stored age
    let age: number;
    if (profile.dateOfBirth) {
      const birthDate = new Date(profile.dateOfBirth);
      const today = new Date();
      age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
    } else if (profile.age) {
      age = profile.age;
    } else {
      console.log('[useHealthspanV1_2] No age data in profile');
      setLoading(false);
      setError('Age is required for Majestic Age calculation');
      return;
    }

    // Determine sex (default to male if not specified)
    const sex: Sex = profile.sex === 'female' ? 'female' : 'male';

    try {
      setLoading(true);
      setError(null);

      console.log('[useHealthspanV1_2] Fetching healthspan data...');

      // Aggregate data from HealthKit
      const aggregatorResult: AggregatorResult = await aggregateHealthspanInputs(age, sex);

      console.log('[useHealthspanV1_2] Aggregation complete, computing pace...');

      // Compute pace of aging
      const result = computePaceOfAging(
        aggregatorResult.inputs,
        aggregatorResult.basedOnDays
      );

      console.log('[useHealthspanV1_2] Pace computed:', result.pace);

      setPaceResult(result);
      setQualityFlags(aggregatorResult.qualityFlags);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('[useHealthspanV1_2] Error:', err);
      setError(err instanceof Error ? err.message : 'Failed to calculate Majestic Age');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  // Fetch data on mount and when profile changes
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const refresh = useCallback(async () => {
    await fetchData();
  }, [fetchData]);

  return {
    paceResult,
    loading,
    error,
    refresh,
    qualityFlags,
    lastUpdated,
  };
}

