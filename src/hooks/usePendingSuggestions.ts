import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getPendingSuggestionsCount,
  listPendingSuggestions,
  getCachedPending,
  setCachedPending,
  HttpError,
} from '../services/LabResultsService';
import {
  cacheGet,
  cacheSet,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../services/AppCache';
import type { PendingSuggestion, PendingSuggestionsResponse } from '../types/labs';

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
 *
 * Phase 2: layered with AsyncStorage so cache survives app restarts.
 * Read order: module cache → AsyncStorage → network.
 * Write order: AsyncStorage first; only update module cache if AsyncStorage
 *   write succeeds. AsyncStorage is the durable source of truth.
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

  // Seed from AsyncStorage on mount if module cache was empty.
  // This lets the LabReviewScreen / Summary badge paint instantly across
  // app restarts (module cache dies on restart; AsyncStorage survives).
  useEffect(() => {
    if (cached != null) return; // module cache already populated state
    let cancelled = false;
    (async () => {
      const hit = await cacheGet<PendingSuggestionsResponse>(
        CACHE_KEYS.PENDING_SUGGESTIONS,
        CACHE_TTL_MS,
      );
      if (cancelled || !hit) return;
      setItems(hit.data.pending_suggestions);
      setCount(hit.data.pending_suggestions.length);
      setLoading(false);
      setCachedPending(hit.data); // populate module cache
      // Stale or fresh: caller can decide to refresh; we don't auto-fetch
      // because this hook is opt-in (callers explicitly invoke refresh).
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      // Write order: AsyncStorage first, then module cache only if it succeeds.
      try {
        await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, data);
        setCachedPending(data);
      } catch {
        // Module cache untouched; next read picks up old data still consistent.
      }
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
