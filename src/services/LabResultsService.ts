import { authedFetch, HttpError, parseErrorAndThrow } from './authedFetch';
import { authedMultipart } from './authedMultipart';
import type { PreparedFile } from './labs/fileUpload';
import { PENDING_SUGGESTIONS_FIXTURE } from '../content/__fixtures__/pendingSuggestions.fixture';
import type {
  UploadListResponse,
  UploadDetailResponse,
  UploadPostResponse,
  UploadRetryResponse,
  PendingSuggestionsResponse,
  SuggestionStatsResponse,
  ReviewPayload,
  ReviewResponse,
  MetricsResponse,
  MetricReferenceEntry,
  PendingSuggestion,
  AISuggestionsEnvelope,
  UnmatchedMetric,
} from '../types/labs';

export { HttpError };

// ---------- module-level SWR caches ----------
let LAST_UPLOADS: UploadListResponse | null = null;
let LAST_PENDING: PendingSuggestionsResponse | null = null;
let METRICS_REFERENCE_PROMISE: Promise<MetricReferenceEntry[]> | null = null;

export function getCachedUploads(): UploadListResponse | null {
  return LAST_UPLOADS;
}
export function getCachedPending(): PendingSuggestionsResponse | null {
  return LAST_PENDING;
}
export function clearCaches() {
  LAST_UPLOADS = null;
  LAST_PENDING = null;
  METRICS_REFERENCE_PROMISE = null;
}

// ---------- defensive JSONB parse ----------

/**
 * pg JSONB columns can arrive as JSON string OR parsed object. Apply to
 * ai_suggestions AND unmatched_metrics before reading. Returns fallback on
 * null, undefined, or malformed JSON.
 */
export function parseJsonb<T>(v: unknown, fallback: T): T {
  if (v == null) return fallback;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
}

function normalizePending(raw: any): PendingSuggestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(row => ({
    id: row.id,
    upload_id: row.upload_id,
    status: row.status ?? 'pending',
    unmatched_metrics: parseJsonb<UnmatchedMetric[]>(row.unmatched_metrics, []),
    ai_suggestions: parseJsonb<AISuggestionsEnvelope>(row.ai_suggestions, { suggestions: [] }),
    created_at: row.created_at,
  }));
}

// ---------- uploads ----------

/** POST /api/uploads — multipart. Returns the POST response (uploads[].id etc). */
export async function uploadLab(args: {
  file: PreparedFile;
  labTestName: string;
  testDate: string; // ISO YYYY-MM-DD
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<UploadPostResponse> {
  const fd = new FormData();
  // Server field name is `files` (plural); keep verbatim.
  fd.append('files', {
    uri: args.file.uri,
    name: args.file.name,
    type: args.file.mime,
  } as any);
  fd.append('lab_test_name', args.labTestName);
  fd.append('test_date', args.testDate);
  fd.append('upload_type', 'mobile');

  const { body } = await authedMultipart<UploadPostResponse>({
    path: '/api/uploads',
    formData: fd,
    onProgress: args.onProgress,
    signal: args.signal,
  });
  return body;
}

export async function getUpload(id: number, signal?: AbortSignal): Promise<UploadDetailResponse> {
  const res = await authedFetch(`/api/uploads/${id}`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load upload (${res.status})`);
  return res.json();
}

export async function listUploads(
  args: { page?: number; limit?: number } = {},
  signal?: AbortSignal,
): Promise<UploadListResponse> {
  const page = args.page ?? 1;
  const limit = args.limit ?? 20;
  const res = await authedFetch(`/api/uploads?page=${page}&limit=${limit}`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load uploads (${res.status})`);
  const data = (await res.json()) as UploadListResponse;
  if (page === 1) LAST_UPLOADS = data;
  return data;
}

export async function retryUpload(id: number, signal?: AbortSignal): Promise<UploadRetryResponse> {
  const res = await authedFetch(`/api/uploads/${id}/retry`, { method: 'POST', signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to retry upload (${res.status})`);
  return res.json();
}

// ---------- pending metric suggestions ----------

export async function getPendingSuggestionsCount(signal?: AbortSignal): Promise<number> {
  try {
    const res = await authedFetch('/api/metric-suggestions/stats', { signal });
    if (!res.ok) throw new HttpError(res.status, `stats ${res.status}`);
    const body = (await res.json()) as SuggestionStatsResponse;
    return Number(body?.stats?.total_pending ?? 0);
  } catch {
    // Fallback per plan: fire the full list once and count. If that fails too,
    // caller will suppress the banner.
    try {
      const list = await listPendingSuggestions(signal);
      return list.pending_suggestions.length;
    } catch {
      return 0;
    }
  }
}

export async function listPendingSuggestions(
  signal?: AbortSignal,
): Promise<PendingSuggestionsResponse> {
  // Dev-only fixture gate. Set LABS_FIXTURES=1 in Metro env to use fixture.
  if (__DEV__ && (globalThis as any)?.process?.env?.LABS_FIXTURES === '1') {
    LAST_PENDING = PENDING_SUGGESTIONS_FIXTURE;
    return PENDING_SUGGESTIONS_FIXTURE;
  }
  const res = await authedFetch('/api/metric-suggestions/pending', { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load pending suggestions (${res.status})`);
  const raw = await res.json();
  const data: PendingSuggestionsResponse = {
    success: true,
    pending_suggestions: normalizePending(raw?.pending_suggestions ?? []),
  };
  LAST_PENDING = data;
  return data;
}

export async function reviewSuggestion(
  id: number,
  payload: ReviewPayload,
  signal?: AbortSignal,
): Promise<ReviewResponse> {
  const res = await authedFetch(`/api/metric-suggestions/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to submit review (${res.status})`);
  return res.json();
}

// ---------- metrics ----------

export async function listMetrics(
  args: { key_metrics_only?: boolean; system_id?: number; metric_name?: string } = {},
  signal?: AbortSignal,
): Promise<MetricsResponse> {
  const parts: string[] = [];
  if (args.key_metrics_only) parts.push('key_metrics_only=true');
  if (args.system_id != null) parts.push(`system_id=${encodeURIComponent(String(args.system_id))}`);
  if (args.metric_name) parts.push(`metric_name=${encodeURIComponent(args.metric_name)}`);
  const qs = parts.join('&');
  const res = await authedFetch(`/api/metrics${qs ? `?${qs}` : ''}`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load metrics (${res.status})`);
  return res.json();
}

/**
 * Module-cached (per-session) /api/metrics/reference fetch. The catalog is
 * static per deploy — no reason to refetch within a session.
 */
export function fetchMetricsReference(signal?: AbortSignal): Promise<MetricReferenceEntry[]> {
  if (signal?.aborted) {
    return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  }
  if (!METRICS_REFERENCE_PROMISE) {
    METRICS_REFERENCE_PROMISE = (async () => {
      const res = await authedFetch('/api/metrics/reference');
      if (!res.ok) await parseErrorAndThrow(res, `Failed to load reference (${res.status})`);
      const body = await res.json();
      const list: MetricReferenceEntry[] = Array.isArray(body)
        ? body
        : Array.isArray(body?.metrics)
        ? body.metrics
        : Array.isArray(body?.reference)
        ? body.reference
        : Array.isArray(body?.catalog)
        ? body.catalog
        : [];
      return list;
    })().catch(e => {
      if (e?.name !== 'AbortError') METRICS_REFERENCE_PROMISE = null;
      throw e;
    });
  }
  return METRICS_REFERENCE_PROMISE;
}
