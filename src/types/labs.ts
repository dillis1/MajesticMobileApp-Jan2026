/**
 * Types mirror the web server response shapes verbatim (snake_case on the
 * wire, preserved here — no camelCase rewrap). Do not rename fields. If the
 * server column shape changes, update here in lockstep.
 */

// ---------- uploads ----------

export type UploadProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

// Per-file status from POST /api/uploads response body (uploads[].status).
// Distinct from DB column processing_status — see plan §2 "three layers".
export type PostUploadStatus = 'processed' | 'queued' | 'error';

export interface MetricRow {
  id: number;
  metric_name: string;
  // Server returns DB-column names: metric_value / metric_unit. Older callers
  // used `value` / `unit`; keep both optional so a single shape works.
  metric_value?: number | string | null;
  metric_unit?: string | null;
  value?: number | string | null;
  unit?: string | null;
  reference_range: string | null;
  test_date: string | null;
  category: string | null;
  system_id: number | null;
  source: string | null;
  standard_name?: string | null;
}

export interface UploadRow {
  id: number;
  filename: string;
  lab_test_name: string | null;
  test_date: string | null;
  upload_type: string | null;
  processing_status: UploadProcessingStatus;
  processing_error: string | null;
  created_at: string;
  updated_at: string | null;
  metrics?: MetricRow[];
  processing_result?: unknown;
}

export interface UploadListResponse {
  success: true;
  uploads: UploadRow[];
  pagination?: { page: number; limit: number; total: number; totalPages: number };
}

export interface UploadDetailResponse {
  success: true;
  upload: UploadRow;
}

export interface UploadPostResponsePerFile {
  id: number;
  filename: string;
  status: PostUploadStatus;
  processing_result?: { error?: string } | unknown;
}

export interface UploadPostResponse {
  success: true;
  uploads: UploadPostResponsePerFile[];
  message?: string;
}

export interface UploadRetryResponse {
  success: true;
  upload: UploadRow;
}

// ---------- pending metric suggestions ----------

// Inner fields of a single suggested match are NOT server-normalized. The
// model usually returns them, but defensive defaults are required on read.
export interface AISuggestionMatch {
  standard_name: string;
  confidence: number; // 0.0–1.0
  reason: string;
}

// Outer fields ARE server-normalized (metricSuggestionService.js:94-97):
//   - suggested_matches guaranteed array
//   - needs_clarification guaranteed boolean
//   - original_name guaranteed string
export interface AISuggestion {
  original_name: string;
  suggested_matches: AISuggestionMatch[];
  needs_clarification: boolean;
  clarification_note?: string;
}

export interface AISuggestionsEnvelope {
  suggestions: AISuggestion[];
}

export interface UnmatchedMetric {
  name: string;
  value: number | string;
  unit: string | null;
  category: string | null;
  reference_range: string | null;
}

export type PendingSuggestionStatus = 'pending' | 'processed';

export interface PendingSuggestion {
  id: number;
  upload_id: number;
  status: PendingSuggestionStatus;
  // Can arrive as JSON string OR parsed value. Always normalize via parseJsonb.
  unmatched_metrics: UnmatchedMetric[];
  // Can arrive as JSON string, parsed object, or null. Normalize to envelope on read.
  ai_suggestions: AISuggestionsEnvelope;
  created_at: string;
}

export interface PendingSuggestionsResponse {
  success: true;
  pending_suggestions: PendingSuggestion[];
}

export interface SuggestionStatsResponse {
  success: true;
  stats: { total_pending: number; processed: number; recent?: number };
}

export interface ApprovedMapping {
  original_metric: UnmatchedMetric;
  approved_standard_name: string;
}

export interface ReviewPayload {
  approved_mappings: ApprovedMapping[];
  rejected_metrics: UnmatchedMetric[];
}

export interface ReviewResponse {
  success: true;
  inserted?: number;
  rejected?: number;
  message?: string;
}

// ---------- metrics & reference ----------

export interface MetricsResponse {
  metrics: MetricRow[];
  count: number;
}

export interface MetricReferenceEntry {
  metric: string;
  units?: string[] | string;
  system?: string;
  system_id?: number;
  // Current server shape (shared/metricsCatalog.js getAllMetrics):
  normalRangeMin?: number | null;
  normalRangeMax?: number | null;
  // Legacy/alternate shape kept optional for forward-compat:
  optimal?: { min?: number | null; max?: number | null };
  normal?: { min?: number | null; max?: number | null };
  unit?: string;
  description?: string;
}

// ---------- UX constants (Screen C) ----------

/** ≥ 0.7 → row pre-checked as Approve with the AI suggestion. */
export const CONFIDENCE_AUTO_APPROVE = 0.7;
/** < 0.4 → show a warning icon on the row; still selectable. */
export const CONFIDENCE_SHOW_WARNING = 0.4;

// ---------- row decision state (client-only) ----------

export type RowDecision = 'approve' | 'reject' | 'skip';

export interface RowState {
  decision: RowDecision;
  /** Canonical mapping used when decision === 'approve'. */
  approved_standard_name: string | null;
}
