import { useCallback, useEffect, useState } from 'react';
import type { OngoingSymptom } from '../types/symptoms';
import { listSymptoms, deleteSymptom } from '../services/SymptomsService';
import {
  cacheGet,
  cacheSet,
  cacheInvalidatePrefix,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../services/AppCache';

export function useSymptoms() {
  const [symptoms, setSymptoms] = useState<OngoingSymptom[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (options: { isRefresh?: boolean; useCache?: boolean } = {}) => {
    const { isRefresh = false, useCache = false } = options;

    setError(null);

    // ── Cache read (initial mount only) ──────────────────────────────────
    if (useCache) {
      const cached = await cacheGet<OngoingSymptom[]>(CACHE_KEYS.SYMPTOMS, CACHE_TTL_MS);
      if (cached) {
        setSymptoms(cached.data);
        setLoading(false);
        if (!cached.stale) return; // fresh — no network call needed
        // stale: fall through to background refresh (no spinner)
      }
    }

    // ── Network fetch ────────────────────────────────────────────────────
    if (!isRefresh) setLoading(true);
    else setRefreshing(true);

    try {
      const list = await listSymptoms();
      setSymptoms(list);
      await cacheSet(CACHE_KEYS.SYMPTOMS, list);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load symptoms');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load({ useCache: true }); // initial mount → try cache first
  }, [load]);

  // refresh and reload bypass cache — user explicitly wants live data
  const refresh = useCallback(() => load({ isRefresh: true }), [load]);

  const remove = useCallback(async (id: number) => {
    await deleteSymptom(id);
    // Update local state and write back to cache — keeps them in sync
    // so the next mount shows the correct list without a network round-trip.
    setSymptoms(prev => {
      const next = prev.filter(s => s.id !== id);
      cacheSet(CACHE_KEYS.SYMPTOMS, next).catch(() => {});
      return next;
    });
    // Per-system symptoms caches may now be stale (a deleted symptom can
    // belong to one or more systems). Invalidate all; cheaper than tracking
    // which system(s) the symptom mapped to.
    cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX).catch(() => {});
  }, []);

  return {
    symptoms,
    loading,
    refreshing,
    error,
    refresh,
    remove,
    reload: () => load({}), // bypass cache
  };
}
