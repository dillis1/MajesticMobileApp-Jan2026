import { useCallback, useEffect, useRef, useState } from 'react';
import type { HealthAreaSummary } from '../types/functionalHealth';
import { fetchHealthAreas } from '../services/FunctionalHealthService';
import { cacheGet, cacheSet, CACHE_KEYS, CACHE_TTL_MS } from '../services/AppCache';

export function useFunctionalHealth() {
  const [areas, setAreas] = useState<HealthAreaSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async (options: { isRefresh?: boolean; useCache?: boolean } = {}) => {
    const { isRefresh = false, useCache = false } = options;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setError(null);

    // ── Cache read (initial mount only) ──────────────────────────────────
    if (useCache) {
      const cached = await cacheGet<HealthAreaSummary[]>(CACHE_KEYS.HEALTH_AREAS, CACHE_TTL_MS);
      if (cached) {
        setAreas(cached.data);
        setLoading(false);
        if (!cached.stale) return; // fresh — no network call needed
        // stale: fall through to background refresh (no spinner)
      }
    }

    // ── Network fetch ────────────────────────────────────────────────────
    if (!isRefresh && areas.length === 0) setLoading(true);
    if (isRefresh) setRefreshing(true);

    try {
      const data = await fetchHealthAreas(controller.signal);
      if (controller.signal.aborted) return;
      const list = data.areas ?? [];
      setAreas(list);
      await cacheSet(CACHE_KEYS.HEALTH_AREAS, list);
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') return;
      setError(e?.message ?? 'Failed to load health areas');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load({ useCache: true }); // initial mount → try cache first
    return () => {
      controllerRef.current?.abort();
    };
  }, [load]);

  // refresh and reload bypass cache — user explicitly wants live data
  const refresh = useCallback(() => load({ isRefresh: true }), [load]);
  const reload = useCallback(() => load({}), [load]);

  return { areas, loading, refreshing, error, refresh, reload };
}
