import { useCallback, useEffect, useRef, useState } from 'react';
import type { HealthAreaSummary } from '../types/functionalHealth';
import { fetchHealthAreas } from '../services/FunctionalHealthService';

export function useFunctionalHealth() {
  const [areas, setAreas] = useState<HealthAreaSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async (isRefresh: boolean) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await fetchHealthAreas(controller.signal);
      if (controller.signal.aborted) return;
      setAreas(data.areas ?? []);
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') return;
      setError(e?.message ?? 'Failed to load health areas');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    load(false);
    return () => {
      controllerRef.current?.abort();
    };
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);
  const reload = useCallback(() => load(false), [load]);

  return { areas, loading, refreshing, error, refresh, reload };
}
