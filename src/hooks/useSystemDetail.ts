import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchSystemDetail,
  fetchSystemSymptoms,
  fetchSystemContext,
  fetchSystemTrends,
  generateAdditionalInsights,
  refreshSystemInsights,
  refreshSystemContext,
  refreshAdditionalInsights,
  HttpError,
} from '../services/BodySystemsService';
import {
  cacheGet,
  cacheSet,
  CACHE_TTL_MS,
  systemDetailKey,
  systemSymptomsKey,
  systemContextKey,
  systemTrendsKey,
} from '../services/AppCache';
import type {
  SystemDetailResponse,
  SystemContextSummaryView,
  SystemContextResponse,
  SystemSymptom,
  SystemSymptomsResponse,
  TrendMetric,
  CacheStatus,
} from '../types/bodySystems';

const STATUS_RANK: Record<CacheStatus, number> = {
  stale_labs: 2,
  stale_age: 1,
  fresh: 0,
};

interface Result {
  detail: SystemDetailResponse | null;
  detailLoading: boolean;
  detailError: string | null;
  detailErrorStatus: number | null;
  symptoms: SystemSymptom[];
  symptomsInsight: string | null;
  symptomSummaryBullets: string[] | null;
  symptomsLoading: boolean;
  symptomsError: string | null;
  context: string | null;
  contextSummaryView: SystemContextSummaryView | null;
  contextLoading: boolean;
  contextError: string | null;
  trends: TrendMetric[];
  trendsLoading: boolean;
  trendsError: string | null;
  reload: () => void;
  generating: boolean;
  generateError: string | null;
  generate: () => void;
  refreshingInsights: boolean;
  refreshInsightsError: string | null;
  refreshInsights: () => void;
  // Caching
  insightsCacheStatus: CacheStatus | null;
  contextCacheStatus: CacheStatus | null;
  additionalInsightsCacheStatus: CacheStatus | null;
  pageStaleStatus: CacheStatus | null;
  refreshingAll: boolean;
  refreshAllError: string | null;
  refreshAll: () => void;
}

interface LoadOptions {
  useCache?: boolean;
}

export function useSystemDetail(systemId: number): Result {
  const [detail, setDetail] = useState<SystemDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailErrorStatus, setDetailErrorStatus] = useState<number | null>(null);

  const [symptoms, setSymptoms] = useState<SystemSymptom[]>([]);
  const [symptomsInsight, setSymptomsInsight] = useState<string | null>(null);
  const [symptomSummaryBullets, setSymptomSummaryBullets] = useState<string[] | null>(null);
  const [symptomsLoading, setSymptomsLoading] = useState(true);
  const [symptomsError, setSymptomsError] = useState<string | null>(null);

  const [context, setContext] = useState<string | null>(null);
  const [contextSummaryView, setContextSummaryView] = useState<SystemContextSummaryView | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);

  const [trends, setTrends] = useState<TrendMetric[]>([]);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [trendsError, setTrendsError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [refreshingInsights, setRefreshingInsights] = useState(false);
  const [refreshInsightsError, setRefreshInsightsError] = useState<string | null>(null);

  // Cache status state
  const [insightsCacheStatus, setInsightsCacheStatus] = useState<CacheStatus | null>(null);
  const [contextCacheStatus, setContextCacheStatus] = useState<CacheStatus | null>(null);
  const [additionalInsightsCacheStatus, setAdditionalInsightsCacheStatus] = useState<CacheStatus | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshAllError, setRefreshAllError] = useState<string | null>(null);

  const detailCtrl = useRef<AbortController | null>(null);
  const symptomsCtrl = useRef<AbortController | null>(null);
  const contextCtrl = useRef<AbortController | null>(null);
  const trendsCtrl = useRef<AbortController | null>(null);
  const generateCtrl = useRef<AbortController | null>(null);
  const refreshInsightsCtrl = useRef<AbortController | null>(null);
  const refreshAllCtrl = useRef<AbortController | null>(null);

  // Helper: apply detail data to state — used by both cache hits and fresh fetches
  const applyDetail = useCallback((data: SystemDetailResponse) => {
    setDetail(data);
    setInsightsCacheStatus(data.insights_cache_status ?? null);
    setAdditionalInsightsCacheStatus(data.additional_insights_cache_status ?? null);
  }, []);

  const applySymptoms = useCallback((data: SystemSymptomsResponse) => {
    setSymptoms(data.symptoms ?? []);
    setSymptomsInsight(data.insight ?? null);
    setSymptomSummaryBullets(data.symptom_summary_view?.bullets ?? null);
  }, []);

  const applyContext = useCallback((data: SystemContextResponse | null) => {
    setContext(typeof data?.content === 'string' ? data.content : null);
    setContextSummaryView(data?.summary_view ?? null);
    setContextCacheStatus(data?.cache_status ?? null);
  }, []);

  const applyTrends = useCallback((data: TrendMetric[]) => {
    setTrends(Array.isArray(data) ? data : []);
  }, []);

  const loadDetail = useCallback(async (options: LoadOptions = {}) => {
    const { useCache = false } = options;
    detailCtrl.current?.abort();
    const ctrl = new AbortController();
    detailCtrl.current = ctrl;

    setDetailError(null);
    setDetailErrorStatus(null);

    // Cache read on initial mount only
    if (useCache) {
      const cached = await cacheGet<SystemDetailResponse>(systemDetailKey(systemId), CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (cached) {
        applyDetail(cached.data);
        setDetailLoading(false);
        if (!cached.stale) return; // fresh — no network call needed
        // stale: fall through to background refresh (no spinner)
      } else {
        setDetailLoading(true);
      }
    } else {
      setDetailLoading(true);
    }

    try {
      const data = await fetchSystemDetail(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      applyDetail(data);
      await cacheSet(systemDetailKey(systemId), data);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setDetailErrorStatus(e instanceof HttpError ? e.status : null);
      setDetailError(e?.message ?? 'Could not load system');
    } finally {
      if (!ctrl.signal.aborted) setDetailLoading(false);
    }
  }, [systemId, applyDetail]);

  const loadSymptoms = useCallback(async (options: LoadOptions = {}) => {
    const { useCache = false } = options;
    symptomsCtrl.current?.abort();
    const ctrl = new AbortController();
    symptomsCtrl.current = ctrl;

    setSymptomsError(null);

    if (useCache) {
      const cached = await cacheGet<SystemSymptomsResponse>(systemSymptomsKey(systemId), CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (cached) {
        applySymptoms(cached.data);
        setSymptomsLoading(false);
        if (!cached.stale) return;
      } else {
        setSymptomsLoading(true);
      }
    } else {
      setSymptomsLoading(true);
    }

    try {
      const data = await fetchSystemSymptoms(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      applySymptoms(data);
      await cacheSet(systemSymptomsKey(systemId), data);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setSymptomsError(e?.message ?? 'Could not load symptoms');
    } finally {
      if (!ctrl.signal.aborted) setSymptomsLoading(false);
    }
  }, [systemId, applySymptoms]);

  const loadContext = useCallback(async (options: LoadOptions = {}) => {
    const { useCache = false } = options;
    contextCtrl.current?.abort();
    const ctrl = new AbortController();
    contextCtrl.current = ctrl;

    setContextError(null);

    if (useCache) {
      const cached = await cacheGet<SystemContextResponse>(systemContextKey(systemId), CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (cached) {
        applyContext(cached.data);
        setContextLoading(false);
        if (!cached.stale) return;
      } else {
        setContextLoading(true);
      }
    } else {
      setContextLoading(true);
    }

    try {
      const data = await fetchSystemContext(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      applyContext(data);
      await cacheSet(systemContextKey(systemId), data);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setContextError(e?.message ?? 'Could not load context');
    } finally {
      if (!ctrl.signal.aborted) setContextLoading(false);
    }
  }, [systemId, applyContext]);

  const loadTrends = useCallback(async (options: LoadOptions = {}) => {
    const { useCache = false } = options;
    trendsCtrl.current?.abort();
    const ctrl = new AbortController();
    trendsCtrl.current = ctrl;

    setTrendsError(null);

    if (useCache) {
      const cached = await cacheGet<TrendMetric[]>(systemTrendsKey(systemId), CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (cached) {
        applyTrends(cached.data);
        setTrendsLoading(false);
        if (!cached.stale) return;
      } else {
        setTrendsLoading(true);
      }
    } else {
      setTrendsLoading(true);
    }

    try {
      const data = await fetchSystemTrends(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      applyTrends(data);
      await cacheSet(systemTrendsKey(systemId), data);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setTrendsError(e?.message ?? 'Could not load trends');
    } finally {
      if (!ctrl.signal.aborted) setTrendsLoading(false);
    }
  }, [systemId, applyTrends]);

  // reload bypasses cache — explicit user action wants live data
  const reload = useCallback(() => {
    loadDetail();
    loadSymptoms();
    loadContext();
    loadTrends();
  }, [loadDetail, loadSymptoms, loadContext, loadTrends]);

  const generate = useCallback(async () => {
    generateCtrl.current?.abort();
    const ctrl = new AbortController();
    generateCtrl.current = ctrl;

    setGenerating(true);
    setGenerateError(null);

    try {
      await generateAdditionalInsights(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      await loadDetail(); // bypass cache; writes fresh data back to cache
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setGenerateError(e?.message ?? 'Could not generate insights');
    } finally {
      if (!ctrl.signal.aborted) setGenerating(false);
    }
  }, [systemId, loadDetail]);

  const refreshInsights = useCallback(async () => {
    refreshInsightsCtrl.current?.abort();
    const ctrl = new AbortController();
    refreshInsightsCtrl.current = ctrl;

    setRefreshingInsights(true);
    setRefreshInsightsError(null);

    try {
      await refreshSystemInsights(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      await loadDetail(); // bypass cache; writes fresh data back to cache
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setRefreshInsightsError(e?.message ?? 'Could not refresh insights');
    } finally {
      if (!ctrl.signal.aborted) setRefreshingInsights(false);
    }
  }, [systemId, loadDetail]);

  // Derived: worst cache status across the three lab-driven artifacts
  const pageStaleStatus = useMemo((): CacheStatus | null => {
    const statuses = [insightsCacheStatus, contextCacheStatus, additionalInsightsCacheStatus]
      .filter((s): s is CacheStatus => s !== null);
    if (statuses.length === 0) return null;
    return statuses.reduce((worst, s) =>
      STATUS_RANK[s] > STATUS_RANK[worst] ? s : worst
    );
  }, [insightsCacheStatus, contextCacheStatus, additionalInsightsCacheStatus]);

  const refreshAll = useCallback(async () => {
    if (refreshingAll) return; // guard: ignore taps while already in flight

    refreshAllCtrl.current?.abort();
    const ctrl = new AbortController();
    refreshAllCtrl.current = ctrl;

    setRefreshingAll(true);
    setRefreshAllError(null);

    try {
      // Only refresh artifacts that are actually stale — avoids unnecessary OpenAI calls
      const calls: Promise<any>[] = [];

      if (insightsCacheStatus && insightsCacheStatus !== 'fresh') {
        calls.push(refreshSystemInsights(systemId, ctrl.signal));
      }
      if (contextCacheStatus && contextCacheStatus !== 'fresh' && context !== null) {
        calls.push(refreshSystemContext(systemId, ctrl.signal));
      }
      if (
        additionalInsightsCacheStatus &&
        additionalInsightsCacheStatus !== 'fresh' &&
        detail?.additionalInsights !== null
      ) {
        calls.push(refreshAdditionalInsights(systemId, ctrl.signal));
      }

      if (calls.length === 0) return; // nothing stale — banner should not be visible

      const results = await Promise.allSettled(calls);
      if (ctrl.signal.aborted) return;

      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length > 0) {
        setRefreshAllError('Some content could not be refreshed. Try again.');
      }

      // Re-fetch to pull fresh content and updated cache statuses; bypasses
      // cache and writes the freshly refreshed content back to AsyncStorage.
      await Promise.all([loadDetail(), loadContext()]);
    } finally {
      if (!ctrl.signal.aborted) setRefreshingAll(false);
    }
  }, [
    systemId, detail, context,
    insightsCacheStatus, contextCacheStatus, additionalInsightsCacheStatus,
    refreshingAll, loadDetail, loadContext,
  ]);

  useEffect(() => {
    // Initial mount: try cache first for all four endpoints
    loadDetail({ useCache: true });
    loadSymptoms({ useCache: true });
    loadContext({ useCache: true });
    loadTrends({ useCache: true });
    return () => {
      detailCtrl.current?.abort();
      symptomsCtrl.current?.abort();
      contextCtrl.current?.abort();
      trendsCtrl.current?.abort();
      generateCtrl.current?.abort();
      refreshInsightsCtrl.current?.abort();
      refreshAllCtrl.current?.abort();
    };
  }, [loadDetail, loadSymptoms, loadContext, loadTrends]);

  return {
    detail,
    detailLoading,
    detailError,
    detailErrorStatus,
    symptoms,
    symptomsInsight,
    symptomSummaryBullets,
    symptomsLoading,
    symptomsError,
    context,
    contextSummaryView,
    contextLoading,
    contextError,
    trends,
    trendsLoading,
    trendsError,
    reload,
    generating,
    generateError,
    generate,
    refreshingInsights,
    refreshInsightsError,
    refreshInsights,
    insightsCacheStatus,
    contextCacheStatus,
    additionalInsightsCacheStatus,
    pageStaleStatus,
    refreshingAll,
    refreshAllError,
    refreshAll,
  };
}
