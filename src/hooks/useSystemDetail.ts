import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchSystemDetail,
  fetchSystemSymptoms,
  fetchSystemContext,
  fetchSystemTrends,
  generateAdditionalInsights,
  refreshSystemInsights,
  HttpError,
} from '../services/BodySystemsService';
import type {
  SystemDetailResponse,
  SystemContextSummaryView,
  SystemSymptom,
  TrendMetric,
} from '../types/bodySystems';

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

  const detailCtrl = useRef<AbortController | null>(null);
  const symptomsCtrl = useRef<AbortController | null>(null);
  const contextCtrl = useRef<AbortController | null>(null);
  const trendsCtrl = useRef<AbortController | null>(null);
  const generateCtrl = useRef<AbortController | null>(null);
  const refreshInsightsCtrl = useRef<AbortController | null>(null);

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
      // POST does not return content — refetch detail to read the new additionalInsights.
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
  };
}
