import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { usePendingSuggestions } from '../hooks/usePendingSuggestions';
import SuggestionRow from './labs/SuggestionRow';
import MetricMappingModal from './labs/MetricMappingModal';
import { reviewSuggestion, HttpError, resetPendingSuggestionsCache, resetUploadsCache } from '../services/LabResultsService';
import { cacheInvalidate, CACHE_KEYS } from '../services/AppCache';
import {
  CONFIDENCE_AUTO_APPROVE,
  type AISuggestion,
  type ApprovedMapping,
  type PendingSuggestion,
  type RowDecision,
  type RowState,
  type UnmatchedMetric,
} from '../types/labs';

interface Props {
  onBack: () => void;
  onAuthExpired?: () => void;
  tabBarHeight: number;
}

function rowKey(pendingId: number, metricName: string): string {
  return `${pendingId}::${metricName}`;
}

function findSuggestion(
  pending: PendingSuggestion,
  metric: UnmatchedMetric,
): AISuggestion | null {
  const list = pending.ai_suggestions?.suggestions ?? [];
  return list.find(s => s.original_name === metric.name) ?? null;
}

function pickBestMatch(suggestion: AISuggestion | null): string | null {
  if (!suggestion) return null;
  const matches = suggestion.suggested_matches ?? [];
  if (matches.length === 0) return null;
  let bestIdx = 0;
  let bestConf = matches[0]?.confidence ?? 0;
  for (let i = 1; i < matches.length; i++) {
    const c = matches[i]?.confidence ?? 0;
    if (c > bestConf) {
      bestConf = c;
      bestIdx = i;
    }
  }
  return matches[bestIdx]?.standard_name || null;
}

function initialRowState(suggestion: AISuggestion | null): RowState {
  const best = pickBestMatch(suggestion);
  const topConf = suggestion?.suggested_matches?.[0]?.confidence ?? 0;
  if (best && topConf >= CONFIDENCE_AUTO_APPROVE) {
    return { decision: 'approve', approved_standard_name: best };
  }
  return { decision: 'skip', approved_standard_name: best };
}

export default function LabReviewScreen({ onBack, onAuthExpired, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { items, loading, error, refresh } = usePendingSuggestions();
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [modalPendingId, setModalPendingId] = useState<number | null>(null);
  const [modalMetric, setModalMetric] = useState<UnmatchedMetric | null>(null);
  const [modalSuggestion, setModalSuggestion] = useState<AISuggestion | null>(null);

  useEffect(() => {
    if (!items) {
      refresh();
    }
  }, [items, refresh]);

  useEffect(() => {
    if (!items) return;
    setRows(prev => {
      const next: Record<string, RowState> = { ...prev };
      for (const p of items) {
        for (const m of p.unmatched_metrics) {
          const key = rowKey(p.id, m.name);
          if (!next[key]) {
            next[key] = initialRowState(findSuggestion(p, m));
          }
        }
      }
      return next;
    });
  }, [items]);

  const hasAnyApproval = useMemo(
    () => Object.values(rows).some(r => r.decision === 'approve' && r.approved_standard_name),
    [rows],
  );
  const hasAnyDecision = useMemo(
    () => Object.values(rows).some(r => r.decision !== 'skip'),
    [rows],
  );

  const setDecision = (
    pendingId: number,
    metric: UnmatchedMetric,
    decision: RowDecision,
  ) => {
    const key = rowKey(pendingId, metric.name);
    setRows(prev => {
      const existing = prev[key];
      let name = existing?.approved_standard_name ?? null;
      if (decision === 'approve' && !name) {
        const suggestion = items ? findSuggestion(
          items.find(p => p.id === pendingId)!,
          metric,
        ) : null;
        name = pickBestMatch(suggestion);
      }
      return { ...prev, [key]: { decision, approved_standard_name: name } };
    });
  };

  const openMapping = (pendingId: number, metric: UnmatchedMetric) => {
    if (!items) return;
    const pending = items.find(p => p.id === pendingId);
    if (!pending) return;
    setModalPendingId(pendingId);
    setModalMetric(metric);
    setModalSuggestion(findSuggestion(pending, metric));
  };

  const closeMapping = () => {
    setModalPendingId(null);
    setModalMetric(null);
    setModalSuggestion(null);
  };

  const approveInModal = (standardName: string) => {
    if (modalPendingId == null || !modalMetric) return;
    const key = rowKey(modalPendingId, modalMetric.name);
    setRows(prev => ({
      ...prev,
      [key]: { decision: 'approve', approved_standard_name: standardName },
    }));
    closeMapping();
  };

  const rejectInModal = () => {
    if (modalPendingId == null || !modalMetric) return;
    const key = rowKey(modalPendingId, modalMetric.name);
    setRows(prev => ({
      ...prev,
      [key]: { decision: 'reject', approved_standard_name: null },
    }));
    closeMapping();
  };

  const submit = async () => {
    if (!items) return;
    if (!hasAnyDecision) {
      Alert.alert('Nothing to submit', 'Approve or reject at least one metric first.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      for (const p of items) {
        const approved: ApprovedMapping[] = [];
        const rejected: UnmatchedMetric[] = [];
        for (const m of p.unmatched_metrics) {
          const r = rows[rowKey(p.id, m.name)];
          if (!r) continue;
          if (r.decision === 'approve' && r.approved_standard_name) {
            approved.push({
              original_metric: m,
              approved_standard_name: r.approved_standard_name,
            });
          } else if (r.decision === 'reject') {
            rejected.push(m);
          }
        }
        if (approved.length === 0 && rejected.length === 0) continue;
        await reviewSuggestion(p.id, {
          approved_mappings: approved,
          rejected_metrics: rejected,
        });
      }
      // Review submission is the processing-complete signal AND the
      // suggestion accept/dismiss mutation point (Phase 2 discovery items 3 + 4).
      // Approving suggestions writes new metric records server-side; rejecting
      // dismisses pending entries. Both invalidate the same set of caches.
      await cacheInvalidate(
        CACHE_KEYS.METRICS,
        CACHE_KEYS.LAB_UPLOADS,
        CACHE_KEYS.PENDING_SUGGESTIONS,
      ).catch(() => {});
      resetUploadsCache();
      resetPendingSuggestionsCache();
      await refresh();
      onBack();
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 401) {
        onAuthExpired?.();
        return;
      }
      setSubmitError(e?.message ?? 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderBody = () => {
    if (loading && !items) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      );
    }
    if (error && !items) {
      return (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={refresh} activeOpacity={0.8}>
            <Text style={styles.errorRetry}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!items || items.length === 0) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>No metrics waiting for review.</Text>
        </View>
      );
    }
    return items.map(p => (
      <View key={p.id} style={styles.group}>
        <Text style={styles.groupTitle}>Upload #{p.upload_id}</Text>
        {p.unmatched_metrics.map(m => {
          const key = rowKey(p.id, m.name);
          const state = rows[key] ?? { decision: 'skip', approved_standard_name: null };
          const suggestion = findSuggestion(p, m);
          return (
            <SuggestionRow
              key={key}
              metric={m}
              suggestion={suggestion}
              decision={state.decision}
              approvedStandardName={state.approved_standard_name}
              onPressRow={() => openMapping(p.id, m)}
              onSetDecision={d => setDecision(p.id, m, d)}
            />
          );
        })}
      </View>
    ));
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Review Metrics</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 100,
        }}
        showsVerticalScrollIndicator={false}
      >
        {renderBody()}

        {!!submitError && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        )}
      </ScrollView>

      {items && items.length > 0 && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity
            style={[styles.submitBtn, (!hasAnyDecision || submitting) && { opacity: 0.5 }]}
            onPress={submit}
            disabled={!hasAnyDecision || submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitText}>
                {hasAnyApproval ? 'Submit review' : 'Submit rejections'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      <MetricMappingModal
        visible={!!modalMetric}
        metric={modalMetric}
        suggestion={modalSuggestion}
        selected={
          modalMetric && modalPendingId != null
            ? rows[rowKey(modalPendingId, modalMetric.name)]?.approved_standard_name ?? null
            : null
        }
        onClose={closeMapping}
        onApprove={approveInModal}
        onReject={rejectInModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.BG_PRIMARY },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: {
    color: Colors.TEXT_WHITE,
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  centered: { paddingVertical: 60, alignItems: 'center' },
  emptyText: { color: Colors.TEXT_SECONDARY, fontSize: 14 },
  group: { marginBottom: 18 },
  groupTitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  errorCard: {
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.4)',
    backgroundColor: Colors.RED_BG,
    borderRadius: Radii.TILE,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  errorText: { color: Colors.RED, fontSize: 13 },
  errorRetry: { color: Colors.BLUE, fontSize: 13, fontWeight: '700' },
  footer: {
    paddingHorizontal: Spacing.H_MARGIN,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    backgroundColor: Colors.BG_PRIMARY,
  },
  submitBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
