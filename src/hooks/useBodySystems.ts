import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDashboard } from '../services/BodySystemsService';
import type { SystemListItem } from '../types/bodySystems';

export function useBodySystems() {
  const [systems, setSystems] = useState<SystemListItem[]>([]);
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
      const data = await fetchDashboard(controller.signal);
      if (controller.signal.aborted) return;
      setSystems(data.dashboard ?? []);
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') return;
      setError(e?.message ?? 'Failed to load body systems');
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

  return { systems, loading, refreshing, error, refresh, reload };
}
