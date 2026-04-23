import { useEffect, useState } from 'react';
import { fetchMetricsReference } from '../services/LabResultsService';
import type { MetricReferenceEntry } from '../types/labs';

export interface UseMetricsReferenceResult {
  reference: MetricReferenceEntry[] | null;
  loading: boolean;
  error: string | null;
}

/**
 * Module-cached /api/metrics/reference. Safe to call from multiple screens —
 * they share the same in-flight promise.
 */
export function useMetricsReference(): UseMetricsReferenceResult {
  const [reference, setReference] = useState<MetricReferenceEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchMetricsReference();
        if (cancelled) return;
        setReference(data);
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Could not load metric catalog');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { reference, loading, error };
}
