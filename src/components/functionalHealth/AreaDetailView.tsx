import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import StatusChip from './StatusChip';
import MicroRangeBar, { parseReferenceRange, formatTestDate } from './MicroRangeBar';
import EvidenceRow from './EvidenceRow';
import AreaSummaryView from './AreaSummaryView';
import {
  fetchHealthAreaDetail,
  generateHealthAreaSummary,
  HttpError,
} from '../../services/FunctionalHealthService';
import {
  cacheGet,
  cacheSet,
  CACHE_TTL_MS,
  healthAreaDetailKey,
} from '../../services/AppCache';
import type { HealthAreaDetail, SupportingEvidence } from '../../types/functionalHealth';

interface Props {
  areaName: string;
  onBack: () => void;
  onNotFound: () => void;
  tabBarHeight: number;
}

export default function AreaDetailView({ areaName, onBack, onNotFound, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<HealthAreaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'summary' | 'detailed'>('summary');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [needsDataOpen, setNeedsDataOpen] = useState(false);
  const [summaryPending, setSummaryPending] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const summaryControllerRef = useRef<AbortController | null>(null);

  const loadDetail = useCallback(async (options: { useCache?: boolean } = {}) => {
    const { useCache = false } = options;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setError(null);
    setErrorStatus(null);

    // Cache read on initial mount only — instant render if hit
    if (useCache) {
      const cached = await cacheGet<HealthAreaDetail>(
        healthAreaDetailKey(areaName),
        CACHE_TTL_MS,
      );
      if (controller.signal.aborted) return;
      if (cached) {
        setDetail(cached.data);
        setLoading(false);
        if (!cached.stale) return; // fresh — no network call needed
        // stale: fall through to background refresh (no spinner)
      } else {
        setLoading(true);
      }
    } else {
      setLoading(true);
    }

    try {
      const data = await fetchHealthAreaDetail(areaName, controller.signal);
      if (controller.signal.aborted) return;
      setDetail(data);
      await cacheSet(healthAreaDetailKey(areaName), data);
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') return;
      if (e instanceof HttpError && e.status === 404) {
        onNotFound();
        return;
      }
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load area');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [areaName, onNotFound]);

  const runGenerateSummary = useCallback(async () => {
    summaryControllerRef.current?.abort();
    const controller = new AbortController();
    summaryControllerRef.current = controller;

    setSummaryPending(true);
    setSummaryError(null);
    try {
      const result = await generateHealthAreaSummary(areaName, controller.signal);
      if (controller.signal.aborted) return;
      setDetail(prev => {
        if (!prev) return prev;
        const next = {
          ...prev,
          ai_summary: result.summary,
          ai_explanation: result.explanation,
          key_drivers: result.key_drivers ?? prev.key_drivers,
          area_summary_view: result.area_summary_view ?? null,
          ai_loading: false,
          ai_generated_at: new Date().toISOString(),
        };
        // Persist the newly-generated summary so the next mount renders instantly
        cacheSet(healthAreaDetailKey(areaName), next).catch(() => {});
        return next;
      });
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') return;
      setSummaryError(e?.message ?? 'Could not generate summary');
    } finally {
      if (!controller.signal.aborted) setSummaryPending(false);
    }
  }, [areaName]);

  useEffect(() => {
    loadDetail({ useCache: true });
    return () => {
      controllerRef.current?.abort();
      summaryControllerRef.current?.abort();
    };
  }, [loadDetail]);

  // Auto-fire summary generation when detail says ai_loading.
  useEffect(() => {
    if (detail?.ai_loading && !summaryPending && !summaryError) {
      runGenerateSummary();
    }
  }, [detail?.ai_loading, summaryPending, summaryError, runGenerateSummary]);

  const toggleRow = (name: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <TouchableOpacity onPress={onBack} style={styles.iconBtn} activeOpacity={0.7}>
        <Text style={styles.backChevron}>‹</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>{areaName}</Text>
      <View style={styles.iconBtn} />
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      </View>
    );
  }

  if (error || !detail) {
    const is401 = errorStatus === 401;
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.centerState}>
          <Text style={styles.errorText}>
            {is401 ? 'Please sign in again to view this area.' : (error ?? 'Could not load area')}
          </Text>
          {!is401 && (
            <TouchableOpacity style={styles.retryBtn} onPress={() => loadDetail()}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const { has_data, key_drivers, supporting_evidence, missing_metrics, ai_summary, ai_explanation } = detail;

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      {renderHeader()}

      {/* Pill toggle — sticky between header and scroll area */}
      <View style={styles.pillRow}>
        <TouchableOpacity
          style={[styles.pill, activeTab === 'summary' && styles.pillActive]}
          onPress={() => setActiveTab('summary')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, activeTab === 'summary' && styles.pillTextActive]}>
            Summary
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pill, activeTab === 'detailed' && styles.pillActive]}
          onPress={() => setActiveTab('detailed')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, activeTab === 'detailed' && styles.pillTextActive]}>
            Detailed
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'summary' ? (
          <AreaSummaryView
            detail={detail}
            summaryPending={summaryPending}
            summaryError={summaryError}
            onRetry={runGenerateSummary}
            expanded={expanded}
            onToggle={name => {
              setExpanded(prev => {
                const next = new Set(prev);
                if (next.has(name)) next.delete(name);
                else next.add(name);
                return next;
              });
            }}
            needsDataOpen={needsDataOpen}
            onToggleNeedsData={() => setNeedsDataOpen(v => !v)}
          />
        ) : (
          <>
        {/* Title + status */}
        <View style={styles.titleRow}>
          <Text style={styles.areaTitle}>{detail.area}</Text>
          <StatusChip status={detail.status} size="md" withIcon />
        </View>

        {/* AI Summary */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardLabel}>AI SUMMARY</Text>
            <TouchableOpacity
              onPress={runGenerateSummary}
              disabled={summaryPending || !has_data}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text
                style={[
                  styles.refreshText,
                  (summaryPending || !has_data) && { opacity: 0.4 },
                ]}
              >
                ↻ {ai_summary ? 'Refresh' : 'Generate'}
              </Text>
            </TouchableOpacity>
          </View>

          {!has_data ? (
            <Text style={styles.mutedText}>No lab data available for this area yet.</Text>
          ) : summaryPending && !ai_summary ? (
            <View style={styles.inlineRow}>
              <ActivityIndicator size="small" color={Colors.TEXT_SECONDARY} />
              <Text style={styles.mutedText}>Generating summary…</Text>
            </View>
          ) : ai_summary ? (
            <>
              <Text style={styles.summaryText}>{ai_summary}</Text>
              {summaryPending && (
                <Text style={[styles.mutedTextSm, { marginTop: 6 }]}>Refreshing…</Text>
              )}
            </>
          ) : (
            <Text style={styles.mutedText}>No summary yet — tap Generate.</Text>
          )}

          {summaryError && (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText}>{summaryError}</Text>
              <TouchableOpacity onPress={runGenerateSummary} activeOpacity={0.7}>
                <Text style={styles.inlineErrorAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Key drivers */}
        {has_data && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>KEY DRIVERS</Text>
            {key_drivers.length > 0 ? (
              key_drivers.map((d, i) => (
                <View key={`${i}-${d}`} style={styles.driverRow}>
                  <Text style={styles.driverBullet}>•</Text>
                  <Text style={styles.driverText}>{d}</Text>
                </View>
              ))
            ) : summaryPending ? (
              <Text style={styles.mutedTextSm}>Analyzing drivers…</Text>
            ) : (
              <Text style={styles.mutedTextSm}>
                No specific concerns — all markers are within normal range.
              </Text>
            )}
          </View>
        )}

        {/* Explanation */}
        {has_data && (ai_explanation || summaryPending) && (
          <View style={styles.section}>
            {ai_explanation ? (
              <Text style={styles.explanationText}>{ai_explanation}</Text>
            ) : (
              <Text style={[styles.mutedTextSm, { opacity: 0.5 }]}>Analyzing…</Text>
            )}
          </View>
        )}

        {/* Supporting Evidence */}
        {supporting_evidence.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>SUPPORTING EVIDENCE</Text>
            <View style={styles.evidenceCard}>
              {supporting_evidence.map((m, i) => (
                <EvidenceRow
                  key={`${m.name}-${i}`}
                  metric={m}
                  expanded={expanded.has(m.name)}
                  isLast={i === supporting_evidence.length - 1}
                  onToggle={() => toggleRow(m.name)}
                />
              ))}
            </View>
          </View>
        )}

        {/* No lab data card */}
        {!has_data && supporting_evidence.length === 0 && (
          <View style={styles.noDataCard}>
            <Text style={styles.noDataTitle}>No lab data recorded for this area yet.</Text>
            <Text style={styles.noDataSub}>
              Upload lab reports to see your {detail.area} metrics here.
            </Text>
          </View>
        )}

        {/* Needs data */}
        {missing_metrics.length > 0 && (
          <View style={styles.section}>
            <TouchableOpacity
              onPress={() => setNeedsDataOpen(v => !v)}
              activeOpacity={0.7}
              style={styles.needsDataHeader}
            >
              <Text style={styles.sectionLabel}>NEEDS DATA</Text>
              <Text style={styles.chevron}>{needsDataOpen ? '⌃' : '⌄'}</Text>
            </TouchableOpacity>
            {needsDataOpen && (
              <View style={styles.evidenceCard}>
                {missing_metrics.map((name, i) => (
                  <View
                    key={name}
                    style={[
                      styles.needsDataRow,
                      i < missing_metrics.length - 1 && styles.rowDivider,
                    ]}
                  >
                    <Text style={styles.needsDataName}>{name}</Text>
                    <Text style={styles.needsDataTag}>No data</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
          </>
        )}
      </ScrollView>
    </View>
  );
}


const styles = StyleSheet.create({
  root: { flex: 1 },

  // Pill toggle
  pillRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  pillActive: {
    backgroundColor: Colors.BLUE,
    borderColor: Colors.BLUE,
  },
  pillText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '500',
  },
  pillTextActive: {
    color: '#fff',
    fontWeight: '600',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1, color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600', textAlign: 'center',
  },
  centerState: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 14, paddingHorizontal: 20,
  },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  areaTitle: { color: Colors.TEXT_WHITE, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  card: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 14,
    backgroundColor: Colors.BG_CARD,
    marginBottom: 16,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardLabel: {
    color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 1.2,
  },
  refreshText: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  summaryText: { color: Colors.TEXT_WHITE, fontSize: 14, lineHeight: 21 },
  mutedText: { color: Colors.TEXT_SECONDARY, fontSize: 13 },
  mutedTextSm: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inlineError: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(248,113,113,0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.3)',
    borderRadius: 10,
    padding: 10,
  },
  inlineErrorText: { color: '#f87171', fontSize: 12, flex: 1 },
  inlineErrorAction: { color: '#f87171', fontSize: 12, fontWeight: '700' },
  section: { marginBottom: 18 },
  sectionLabel: {
    color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 10,
  },
  driverRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 6 },
  driverBullet: { color: '#F59E0B', fontSize: 16, lineHeight: 20 },
  driverText: { color: Colors.TEXT_WHITE, fontSize: 14, flex: 1, lineHeight: 20 },
  explanationText: { color: Colors.TEXT_SECONDARY, fontSize: 13, lineHeight: 20 },
  evidenceCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    overflow: 'hidden',
    backgroundColor: Colors.BG_CARD,
  },
  rowDivider: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  noDataCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    alignItems: 'center',
    gap: 4,
    marginBottom: 16,
  },
  noDataTitle: { color: Colors.TEXT_PRIMARY, fontSize: 14, textAlign: 'center' },
  noDataSub: { color: Colors.TEXT_SECONDARY, fontSize: 12, textAlign: 'center', opacity: 0.7 },
  needsDataHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10,
  },
  chevron: { color: Colors.TEXT_SECONDARY, fontSize: 12, opacity: 0.6 },
  needsDataRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
  },
  needsDataName: { color: Colors.TEXT_SECONDARY, fontSize: 13, opacity: 0.7 },
  needsDataTag: { color: Colors.TEXT_SECONDARY, fontSize: 11, opacity: 0.5, fontWeight: '500' },
});
