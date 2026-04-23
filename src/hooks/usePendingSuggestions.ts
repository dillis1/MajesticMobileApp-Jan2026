import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getPendingSuggestionsCount,
  listPendingSuggestions,
  getCachedPending,
  HttpError,
} from '../services/LabResultsService';
import type { PendingSuggestion } from '../types/labs';

export interface UsePendingSuggestionsResult {
  count: number | null;
  items: PendingSuggestion[] | null;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
  refresh: () => void;
  refreshCount: () => void;
}

/**
 * Screen A uses {count, refreshCount}; Screen C uses {items, refresh}.
 * Both share the module-level cache so transitions between them paint instantly.
 */
export function usePendingSuggestions(): UsePendingSuggestionsResult {
  const cached = getCachedPending();
  const [items, setItems] = useState<PendingSuggestion[] | null>(
    cached?.pending_suggestions ?? null,
  );
  const [count, setCount] = useState<number | null>(
    cached ? cached.pending_suggestions.length : null,
  );
  const [loading, setLoading] = useState(cached == null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const listCtrlRef = useRef<AbortController | null>(null);
  const countCtrlRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    listCtrlRef.current?.abort();
    const ctrl = new AbortController();
    listCtrlRef.current = ctrl;
    setLoading(true);
    setError(null);
    setErrorStatus(null);
    try {
      const data = await listPendingSuggestions(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setItems(data.pending_suggestions);
      setCount(data.pending_suggestions.length);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load suggestions');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, []);

  const refreshCount = useCallback(async () => {
    countCtrlRef.current?.abort();
    const ctrl = new AbortController();
    countCtrlRef.current = ctrl;
    try {
      const n = await getPendingSuggestionsCount(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setCount(n);
    } catch {
      // Suppress — banner hides on failure per plan.
    }
  }, []);

  useEffect(() => {
    return () => {
      listCtrlRef.current?.abort();
      countCtrlRef.current?.abort();
    };
  }, []);

  return { count, items, loading, error, errorStatus, refresh, refreshCount };
}
