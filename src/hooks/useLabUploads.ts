import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listUploads,
  getCachedUploads,
  HttpError,
} from '../services/LabResultsService';
import type { UploadRow } from '../types/labs';

export interface UseLabUploadsResult {
  uploads: UploadRow[] | null;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
  refresh: () => void;
}

export function useLabUploads(): UseLabUploadsResult {
  const cached = getCachedUploads();
  const [uploads, setUploads] = useState<UploadRow[] | null>(cached?.uploads ?? null);
  const [loading, setLoading] = useState(cached == null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const ctrlRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;

    setLoading(true);
    setError(null);
    setErrorStatus(null);
    try {
      const data = await listUploads({ page: 1, limit: 20 }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setUploads(data.uploads ?? []);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load uploads');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => ctrlRef.current?.abort();
  }, [load]);

  return { uploads, loading, error, errorStatus, refresh: load };
}
