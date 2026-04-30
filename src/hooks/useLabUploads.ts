import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listUploads,
  getCachedUploads,
  setCachedUploads,
  HttpError,
} from '../services/LabResultsService';
import {
  cacheGet,
  cacheSet,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../services/AppCache';
import type { UploadRow, UploadListResponse } from '../types/labs';

export interface UseLabUploadsResult {
  uploads: UploadRow[] | null;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
  refresh: () => void;
}

export function useLabUploads(): UseLabUploadsResult {
  // Module cache (same-session accelerator).
  const cached = getCachedUploads();
  const [uploads, setUploads] = useState<UploadRow[] | null>(cached?.uploads ?? null);
  const [loading, setLoading] = useState(cached == null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const ctrlRef = useRef<AbortController | null>(null);

  const load = useCallback(async (options: { useCache?: boolean } = {}) => {
    const { useCache = false } = options;
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;

    setError(null);
    setErrorStatus(null);

    // ── AsyncStorage cache read on initial mount only ────────────────────
    // Only consult AsyncStorage if module cache didn't already seed state.
    if (useCache && cached == null) {
      const hit = await cacheGet<UploadListResponse>(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (hit) {
        setUploads(hit.data.uploads ?? []);
        setCachedUploads(hit.data); // populate module cache for same-session accelerator
        setLoading(false);
        if (!hit.stale) return; // fresh — no network call needed
      }
    }

    try {
      // Page-1-only by design — caching paginated lists is out of scope.
      const data = await listUploads({ page: 1, limit: 20 }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setUploads(data.uploads ?? []);
      // Write order: AsyncStorage first (durable), then module cache only if
      // AsyncStorage write succeeded — keeps the two layers consistent.
      try {
        await cacheSet(CACHE_KEYS.LAB_UPLOADS, data);
        setCachedUploads(data);
      } catch {
        // Module cache untouched if AsyncStorage failed.
      }
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load uploads');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load({ useCache: true });
    return () => ctrlRef.current?.abort();
  }, [load]);

  // refresh always bypasses cache — user explicitly asked for live data
  return { uploads, loading, error, errorStatus, refresh: () => load({}) };
}
