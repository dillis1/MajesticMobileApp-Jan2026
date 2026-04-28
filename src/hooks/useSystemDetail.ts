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
import type {
  SystemDetailResponse,
  SystemContextSummaryView,
  SystemSymptom,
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

  const loadDetail = useCallback(async () => {
    detailCtrl.current?.abort();
    const ctrl = new AbortController();
    detailCtrl.current = ctrl;

    setDetailLoading(true);
    setDetailError(null);
    setDetailErrorStatus(null);

    try {
      const data = await fetchSystemDetail(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setDetail(data);
      setInsightsCacheStatus(data.insights_cache_status ?? null);
      setAdditionalInsightsCacheStatus(data.additional_insights_cache_status ?? null);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setDetailErrorStatus(e instanceof HttpError ? e.status : null);
      setDetailError(e?.message ?? 'Could not load system');
    } finally {
      if (!ctrl.signal.aborted) setDetailLoading(false);
    }
  }, [systemId]);

  const loadSymptoms = useCallback(async () => {
    symptomsCtrl.current?.abort();
    const ctrl = new AbortController();
    symptomsCtrl.current = ctrl;

    setSymptomsLoading(true);
    setSymptomsError(null);

    try {
      const data = await fetchSystemSymptoms(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setSymptoms(data.symptoms ?? []);
      setSymptomsInsight(data.insight ?? null);
      setSymptomSummaryBullets(data.symptom_summary_view?.bullets ?? null);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setSymptomsError(e?.message ?? 'Could not load symptoms');
    } finally {
      if (!ctrl.signal.aborted) setSymptomsLoading(false);
    }
  }, [systemId]);

  const loadContext = useCallback(async () => {
    contextCtrl.current?.abort();
    const ctrl = new AbortController();
    contextCtrl.current = ctrl;

    setContextLoading(true);
    setContextError(null);

    try {
      const data = await fetchSystemContext(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setContext(typeof data?.content === 'string' ? data.content : null);
      setContextSummaryView(data?.summary_view ?? null);
      setContextCacheStatus(data?.cache_status ?? null);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setContextError(e?.message ?? 'Could not load context');
    } finally {
      if (!ctrl.signal.aborted) setContextLoading(false);
    }
  }, [systemId]);

  const loadTrends = useCallback(async () => {
    trendsCtrl.current?.abort();
    const ctrl = new AbortController();
    trendsCtrl.current = ctrl;

    setTrendsLoading(true);
    setTrendsError(null);

    try {
      const data = await fetchSystemTrends(systemId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setTrends(Array.isArray(data) ? data : []);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setTrendsError(e?.message ?? 'Could not load trends');
    } finally {
      if (!ctrl.signal.aborted) setTrendsLoading(false);
    }
  }, [systemId]);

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
      await loadDetail();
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
      await loadDetail();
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

      // Re-fetch to pull fresh content and updated cache statuses into state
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
    loadDetail();
    loadSymptoms();
    loadContext();
    loadTrends();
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
