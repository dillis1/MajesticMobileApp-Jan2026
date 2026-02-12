/**
 * Healthspan v1.2 React Hook
 *
 * Cache-first, recalc at most weekly unless LBM changes.
 * Load cache immediately; recompute only if stale.
 */

import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PaceOfAgingResult, Sex } from '../types/healthspanV1_2';
import { computePaceOfAging, runMajesticAgeFullAudit } from '../services/healthspanV1_2/HealthspanServiceV1_2';
import { aggregateHealthspanInputs, AggregatorResult } from '../services/healthspanV1_2/HealthspanAggregator';
import { useUserProfile } from './useUserProfile';

const MAJESTIC_AGE_CACHE_KEY = 'majestic_age_cache_v1';
const MAJESTIC_AGE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// ============================================================================
// TYPES
// ============================================================================

export interface UseHealthspanV1_2Return {
  paceResult: PaceOfAgingResult | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  forceRefresh: () => Promise<void>;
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

  const fetchData = useCallback(async (options?: { auditAfter?: boolean }) => {
    try {
      setError(null);

      let hasFreshCache = false;
      // Placeholder: detect lean body mass change when a lightweight signal is available.
      // For now, assume no change unless we have a dedicated LBM watcher.
      const hasLbmChanged = false;
      let cachedAt: Date | null = null;

      // Cache-first: try cache immediately (no profile needed)
      const cachedRaw = await AsyncStorage.getItem(MAJESTIC_AGE_CACHE_KEY);
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw) as {
            result: PaceOfAgingResult;
            qualityFlags: AggregatorResult['qualityFlags'];
            computedAt: string;
            lbmPct_180d?: number | null;
          };
          if (cached.result && cached.qualityFlags && cached.computedAt) {
            cachedAt = new Date(cached.computedAt);
            const ageMs = Date.now() - cachedAt.getTime();
            hasFreshCache = ageMs < MAJESTIC_AGE_MAX_AGE_MS;
            console.log('[MajesticAge] CACHE HIT: using cached result');
            setPaceResult(cached.result);
            setQualityFlags(cached.qualityFlags);
            setLastUpdated(cachedAt);
            const shouldRecalculate = !hasFreshCache || hasLbmChanged;
            if (!shouldRecalculate) {
              setLoading(false);
              return;
            }
          }
        } catch {
          console.log('[MajesticAge] CACHE MISS: invalid or parse error');
        }
      } else {
        console.log('[MajesticAge] CACHE MISS: no cached entry');
      }

      // No fresh cache; show loading only if nothing to display yet
      if (!cachedAt) {
        setLoading(true);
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
      const computedAt = new Date();
      setLastUpdated(computedAt);
      // LBM placeholder: use lbmPct_180d if available; trigger logic can be added later.
      const lbmPct_180d = aggregatorResult.inputs.lbmPct_180d ?? null;
      await AsyncStorage.setItem(
        MAJESTIC_AGE_CACHE_KEY,
        JSON.stringify({ result, qualityFlags: aggregatorResult.qualityFlags, computedAt: computedAt.toISOString(), lbmPct_180d })
      );
      if (options?.auditAfter && __DEV__) {
        runMajesticAgeFullAudit(aggregatorResult.inputs);
      }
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

  const forceRefresh = useCallback(async () => {
    try {
      await AsyncStorage.multiRemove([
        MAJESTIC_AGE_CACHE_KEY,
        'healthspan_workout_zones_v2',
      ]);
    } catch {
      // ignore cache clear errors
    }
    await fetchData({ auditAfter: true });
  }, [fetchData]);

  return {
    paceResult,
    loading,
    error,
    refresh,
    forceRefresh,
    qualityFlags,
    lastUpdated,
  };
}

