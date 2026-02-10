/**
 * Healthspan v1.2 React Hook
 *
 * Cache-first, once per day (Progressive Loading Plan Phase 2).
 * Load cache for today first, render immediately; aggregate async, save cache.
 */

import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PaceOfAgingResult, Sex } from '../types/healthspanV1_2';
import { computePaceOfAging } from '../services/healthspanV1_2/HealthspanServiceV1_2';
import { aggregateHealthspanInputs, AggregatorResult } from '../services/healthspanV1_2/HealthspanAggregator';
import { useUserProfile } from './useUserProfile';

const MAJESTIC_AGE_CACHE_PREFIX = 'majestic_age_';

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
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    const cacheKey = MAJESTIC_AGE_CACHE_PREFIX + todayStr;

    try {
      setLoading(true);
      setError(null);

      // Cache-first: try cache immediately (no profile needed)
      const cachedRaw = await AsyncStorage.getItem(cacheKey);
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw) as { result: PaceOfAgingResult; qualityFlags: AggregatorResult['qualityFlags'] };
          if (cached.result && cached.qualityFlags) {
            console.log('[MajesticAge] CACHE HIT: using cached result');
            setPaceResult(cached.result);
            setQualityFlags(cached.qualityFlags);
            setLastUpdated(new Date());
            setLoading(false);
            return;
          }
        } catch {
          console.log('[MajesticAge] CACHE MISS: invalid or parse error');
        }
      } else {
        console.log('[MajesticAge] CACHE MISS: no cached entry for', cacheKey);
      }

      // Need profile for aggregation
      if (!profile) {
        console.log('[useHealthspanV1_2] No user profile available, waiting...');
        setLoading(false);
        return;
      }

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

      const sex: Sex = profile.sex === 'female' ? 'female' : 'male';
      console.log('[useHealthspanV1_2] Fetching healthspan data (aggregating)...');
      const aggregatorResult: AggregatorResult = await aggregateHealthspanInputs(age, sex);
      const result = computePaceOfAging(aggregatorResult.inputs, aggregatorResult.basedOnDays);

      setPaceResult(result);
      setQualityFlags(aggregatorResult.qualityFlags);
      setLastUpdated(new Date());
      await AsyncStorage.setItem(cacheKey, JSON.stringify({ result, qualityFlags: aggregatorResult.qualityFlags }));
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

