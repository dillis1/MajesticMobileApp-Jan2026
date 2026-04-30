import { useEffect, useMemo, useState } from 'react';
import { listMetrics } from '../services/LabResultsService';
import { useMetricsReference } from './useMetricsReference';
import {
  cacheGet,
  cacheSet,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../services/AppCache';
import type { MetricReferenceEntry, MetricRow, MetricsResponse } from '../types/labs';

export type BiomarkerBucket = 'optimal' | 'moderate' | 'attention' | 'unclassified';

export interface BiomarkerClassification {
  optimal: number;
  moderate: number;
  attention: number;
  unclassified: number;
  total: number;
  perMetric: Array<{ metric: MetricRow; bucket: BiomarkerBucket }>;
}

export interface UseBiomarkerClassificationResult {
  classification: BiomarkerClassification | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

function parseNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

// Normalize for lookup so "ALT (SGPT)" matches "ALT" / "alt sgpt", and
// "Vitamin D, 25-OH" matches "vitamin d". Both sides get the same treatment.
function normalizeName(s: string): string {
  return s
    .toLowerCase()
    // Drop common lab suffixes that vary between PDFs but mean the same test.
    .replace(/,\s*(total|free|serum|plasma|whole blood|25[- ]?oh|direct|indirect)\b/g, '')
    // Parens: "ALT (SGPT)" → "ALT SGPT"
    .replace(/[()[\]]/g, ' ')
    // Any remaining punctuation → space
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function findEntry(
  reference: MetricReferenceEntry[],
  metric: MetricRow,
): MetricReferenceEntry | null {
  const raw = metric.standard_name || metric.metric_name || '';
  if (!raw) return null;
  const norm = normalizeName(raw);
  if (!norm) return null;
  // 1. Exact normalized match.
  const exact = reference.find(e => normalizeName(e.metric || '') === norm);
  if (exact) return exact;
  // 2. Token-subset: catalog entry's tokens all appear in the metric's tokens
  //    (e.g. catalog "alt" matches metric "alt sgpt"). Prefer longest match.
  const metricTokens = new Set(norm.split(' '));
  let best: MetricReferenceEntry | null = null;
  let bestLen = 0;
  for (const e of reference) {
    const entryNorm = normalizeName(e.metric || '');
    if (!entryNorm) continue;
    const entryTokens = entryNorm.split(' ');
    if (entryTokens.every(t => metricTokens.has(t)) && entryTokens.length > bestLen) {
      best = e;
      bestLen = entryTokens.length;
    }
  }
  return best;
}

export function classifyMetric(
  metric: MetricRow,
  reference: MetricReferenceEntry[],
): BiomarkerBucket {
  const entry = findEntry(reference, metric);
  if (!entry) return 'unclassified';
  const value = parseNumber(metric.metric_value ?? metric.value);
  if (value == null) return 'unclassified';

  // Read ranges from either the current server shape (normalRangeMin/Max) or
  // the legacy nested { normal: { min, max } } / { optimal: { min, max } }.
  const normalMin = entry.normal?.min ?? entry.normalRangeMin ?? null;
  const normalMax = entry.normal?.max ?? entry.normalRangeMax ?? null;
  const optimalMin = entry.optimal?.min ?? null;
  const optimalMax = entry.optimal?.max ?? null;

  const inRange = (min: number | null, max: number | null) => {
    if (min != null && value < min) return false;
    if (max != null && value > max) return false;
    return true;
  };

  const hasOptimal = optimalMin != null || optimalMax != null;
  const hasNormal = normalMin != null || normalMax != null;

  if (hasOptimal) {
    if (inRange(optimalMin, optimalMax)) return 'optimal';
    if (hasNormal) return inRange(normalMin, normalMax) ? 'moderate' : 'attention';
    return 'moderate';
  }
  if (hasNormal) {
    return inRange(normalMin, normalMax) ? 'optimal' : 'attention';
  }
  return 'unclassified';
}

export function useBiomarkerClassification(): UseBiomarkerClassificationResult {
  const { reference, loading: refLoading, error: refError } = useMetricsReference();
  const [metrics, setMetrics] = useState<MetricRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshIdx, setRefreshIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // refreshIdx > 0 indicates an explicit user refresh; bypass cache.
    const useCache = refreshIdx === 0;

    (async () => {
      // ── AsyncStorage cache read on initial mount only ────────────────
      let hadCacheHit = false;
      if (useCache) {
        const hit = await cacheGet<MetricsResponse>(CACHE_KEYS.METRICS, CACHE_TTL_MS);
        if (cancelled) return;
        if (hit) {
          setMetrics(hit.data.metrics ?? []);
          setLoading(false);
          hadCacheHit = true;
          if (!hit.stale) return; // fresh — no network call needed
          // stale: fall through to background refresh (no spinner)
        }
      }

      if (!hadCacheHit) setLoading(true);

      try {
        // Classify across ALL metrics, not just server-flagged "key" ones.
        // The Summary card is supposed to reflect everything the user uploaded.
        const data = await listMetrics({});
        if (cancelled) return;
        setMetrics(data.metrics ?? []);
        await cacheSet(CACHE_KEYS.METRICS, data).catch(() => {});
      } catch (e: any) {
        if (cancelled) return;
        // Don't surface error if we already showed cached data successfully
        if (!hadCacheHit) setError(e?.message ?? 'Could not load metrics');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshIdx]);

  const classification = useMemo<BiomarkerClassification | null>(() => {
    if (!metrics || !reference) return null;
    const perMetric = metrics.map(m => ({ metric: m, bucket: classifyMetric(m, reference) }));
    let optimal = 0, moderate = 0, attention = 0, unclassified = 0;
    for (const p of perMetric) {
      if (p.bucket === 'optimal') optimal++;
      else if (p.bucket === 'moderate') moderate++;
      else if (p.bucket === 'attention') attention++;
      else unclassified++;
    }
    return {
      optimal,
      moderate,
      attention,
      unclassified,
      total: perMetric.length,
      perMetric,
    };
  }, [metrics, reference]);

  return {
    classification,
    loading: loading || refLoading,
    error: error || refError,
    refresh: () => setRefreshIdx(i => i + 1),
  };
}
