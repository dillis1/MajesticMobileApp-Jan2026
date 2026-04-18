import { useCallback, useEffect, useState } from 'react';
import type { OngoingSymptom } from '../types/symptoms';
import { listSymptoms, deleteSymptom } from '../services/SymptomsService';

export function useSymptoms() {
  const [symptoms, setSymptoms] = useState<OngoingSymptom[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const list = await listSymptoms();
      setSymptoms(list);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load symptoms');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  const remove = useCallback(async (id: number) => {
    await deleteSymptom(id);
    setSymptoms(prev => prev.filter(s => s.id !== id));
  }, []);

  return { symptoms, loading, refreshing, error, refresh, remove, reload: () => load(false) };
}
