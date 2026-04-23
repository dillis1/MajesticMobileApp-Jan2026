import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUpload, retryUpload, HttpError } from '../services/LabResultsService';
import type { UploadRow, UploadProcessingStatus } from '../types/labs';

const STORAGE_KEY = '@majestic_pending_upload';
/** Stepped backoff: sequence plateaus at 5s. Bail after 90s of active polling. */
const POLL_STEPS_MS = [1000, 2000, 3000, 5000];
const POLL_PLATEAU_MS = 5000;
const ACTIVE_POLL_CAP_MS = 90_000;

export interface UsePendingLabUploadResult {
  uploadId: number | null;
  status: UploadProcessingStatus | null;
  upload: UploadRow | null;
  activePolling: boolean;
  /** User-facing error (network / 5xx chain). 401 / 404 clear state silently. */
  error: string | null;
  /** Called by LabUploadScreen after POST /api/uploads returns. */
  startPolling: (id: number) => void;
  /** Clear all state (e.g., after success or after the user dismisses). */
  clear: () => void;
  /** Retry a failed upload: POST /api/uploads/:id/retry then resume polling. */
  retry: (id: number) => Promise<void>;
  /** Called when poll hits 401 — lets the screen route to sign-in. */
  onAuthExpired?: () => void;
}

export interface UsePendingLabUploadOptions {
  /** Fires when the poll sees a terminal status. Screen A uses this to refresh. */
  onTerminal?: (upload: UploadRow) => void;
  /** Fires when the poll hits 401. Screen should route to sign-in. */
  onAuthExpired?: () => void;
}

export function usePendingLabUpload(
  opts: UsePendingLabUploadOptions = {},
): UsePendingLabUploadResult {
  const [uploadId, setUploadId] = useState<number | null>(null);
  const [status, setStatus] = useState<UploadProcessingStatus | null>(null);
  const [upload, setUpload] = useState<UploadRow | null>(null);
  const [activePolling, setActivePolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const stepIdxRef = useRef(0);
  const onTerminalRef = useRef(opts.onTerminal);
  const onAuthExpiredRef = useRef(opts.onAuthExpired);

  useEffect(() => {
    onTerminalRef.current = opts.onTerminal;
    onAuthExpiredRef.current = opts.onAuthExpired;
  });

  // Restore from AsyncStorage on mount.
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const n = Number(raw);
        if (Number.isFinite(n) && n > 0) {
          setUploadId(n);
          kickoff(n);
        }
      } catch {
        /* noop */
      }
    })();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = async (id: number | null) => {
    try {
      if (id == null) await AsyncStorage.removeItem(STORAGE_KEY);
      else await AsyncStorage.setItem(STORAGE_KEY, String(id));
    } catch {
      /* noop */
    }
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const clear = useCallback(() => {
    stopTimer();
    setUploadId(null);
    setStatus(null);
    setUpload(null);
    setActivePolling(false);
    setError(null);
    void persist(null);
  }, []);

  const tick = useCallback(async (id: number) => {
    if (inFlightRef.current) {
      scheduleNext(id);
      return;
    }
    inFlightRef.current = true;
    try {
      const res = await getUpload(id);
      const u = res.upload;
      setUpload(u);
      setStatus(u.processing_status);
      setError(null);
      if (u.processing_status === 'completed' || u.processing_status === 'failed') {
        stopTimer();
        setActivePolling(false);
        void persist(null);
        setUploadId(null);
        onTerminalRef.current?.(u);
        return;
      }
      scheduleNext(id);
    } catch (e: any) {
      if (e instanceof HttpError) {
        if (e.status === 401) {
          stopTimer();
          setActivePolling(false);
          void persist(null);
          setUploadId(null);
          setStatus(null);
          setError(null);
          onAuthExpiredRef.current?.();
          return;
        }
        if (e.status === 404) {
          stopTimer();
          setActivePolling(false);
          void persist(null);
          setUploadId(null);
          setStatus(null);
          setError('Upload record not found — please re-upload.');
          return;
        }
      }
      // 5xx / network — keep polling until cap.
      setError(null);
      scheduleNext(id);
    } finally {
      inFlightRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleNext = (id: number) => {
    const elapsed = Date.now() - startedAtRef.current;
    if (elapsed >= ACTIVE_POLL_CAP_MS) {
      setActivePolling(false);
      return;
    }
    const step = POLL_STEPS_MS[stepIdxRef.current] ?? POLL_PLATEAU_MS;
    stepIdxRef.current = Math.min(stepIdxRef.current + 1, POLL_STEPS_MS.length);
    timerRef.current = setTimeout(() => tick(id), step);
  };

  const kickoff = useCallback((id: number) => {
    stopTimer();
    startedAtRef.current = Date.now();
    stepIdxRef.current = 0;
    setActivePolling(true);
    setError(null);
    // First tick runs immediately.
    void tick(id);
  }, [tick]);

  const startPolling = useCallback((id: number) => {
    setUploadId(id);
    setStatus('pending');
    void persist(id);
    kickoff(id);
  }, [kickoff]);

  const retry = useCallback(async (id: number) => {
    try {
      await retryUpload(id);
      setUploadId(id);
      setStatus('pending');
      void persist(id);
      kickoff(id);
    } catch (e: any) {
      setError(e?.message ?? 'Retry failed');
    }
  }, [kickoff]);

  // Resume on foreground if we still have an in-flight job and haven't hit cap.
  useEffect(() => {
    const handler = (next: AppStateStatus) => {
      if (next !== 'active') return;
      if (uploadId == null) return;
      const elapsed = Date.now() - startedAtRef.current;
      if (elapsed < ACTIVE_POLL_CAP_MS) {
        // Resume active poll.
        if (!timerRef.current && !inFlightRef.current) {
          void tick(uploadId);
        }
      } else {
        // Past cap: do a single focus-triggered re-poll.
        void tick(uploadId);
      }
    };
    const sub = AppState.addEventListener('change', handler);
    return () => sub.remove();
  }, [uploadId, tick]);

  return {
    uploadId,
    status,
    upload,
    activePolling,
    error,
    startPolling,
    clear,
    retry,
  };
}
