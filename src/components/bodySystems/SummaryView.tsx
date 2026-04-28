import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import StatusChip from '../functionalHealth/StatusChip';
import StaleBanner from './StaleBanner';
import { colorToStatus } from '../../types/bodySystems';
import type {
  SystemDetailResponse,
  SystemContextSummaryView,
  SystemSymptom,
  AIInsights,
  CacheStatus,
} from '../../types/bodySystems';

interface Props {
  detail: SystemDetailResponse | null;
  hasSystemMetrics: boolean;
  contextSummaryView: SystemContextSummaryView | null;
  symptoms: SystemSymptom[];
  symptomsInsight: string | null;
  symptomSummaryBullets: string[] | null;
  onOpenUpload: () => void;
  onRefreshInsights: () => void;
  refreshingInsights: boolean;
  refreshInsightsError: string | null;
  // Stale banner
  pageStaleStatus: CacheStatus | null;
  onRefreshAll: () => void;
  refreshingAll: boolean;
  refreshAllError: string | null;
}

export default function SummaryView({
  detail,
  hasSystemMetrics,
  contextSummaryView,
  symptoms,
  symptomsInsight,
  symptomSummaryBullets,
  onOpenUpload,
  onRefreshInsights,
  refreshingInsights,
  refreshInsightsError,
  pageStaleStatus,
  onRefreshAll,
  refreshingAll,
  refreshAllError,
}: Props) {
  const insights = detail?.insights as AIInsights | null | undefined;
  const summaryView = insights?.ai_insights_summary_view;
  const status = colorToStatus(detail?.color);

  const topFindings: string[] = summaryView?.top_findings ?? [];
  const actions: string[] = summaryView?.actions ?? [];
  const keyContext: string[] = contextSummaryView?.key_context ?? [];
  const monitoringFocus: string[] = contextSummaryView?.monitoring_focus ?? [];

  const hasSymptomsOrTrends = symptoms.length > 0 || (symptomSummaryBullets?.length ?? 0) > 0;

  return (
    <View style={styles.root}>
      {/* ── Status / CTA ─────────────────────────────────── */}
      {!hasSystemMetrics ? (
        <View style={styles.ctaCard}>
          <Text style={styles.ctaText}>
            Add a lab test to unlock personalized insights
          </Text>
          <TouchableOpacity style={styles.ctaBtn} onPress={onOpenUpload} activeOpacity={0.8}>
            <Text style={styles.ctaBtnText}>Upload labs</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.statusBlock}>
          <StatusChip status={status} size="md" withIcon />
          {!!summaryView?.status_summary?.one_line_summary && (
            <Text style={styles.oneLiner}>
              {summaryView.status_summary.one_line_summary}
            </Text>
          )}
        </View>
      )}

      {/* ── Stale insights banner ────────────────────────── */}
      {hasSystemMetrics && !summaryView && (
        <View style={styles.refreshCard}>
          <Text style={styles.refreshText}>
            Summary not yet generated for this system.
          </Text>
          {refreshInsightsError && (
            <Text style={styles.refreshError}>{refreshInsightsError}</Text>
          )}
          <TouchableOpacity
            style={[styles.ctaBtn, refreshingInsights && styles.ctaBtnDisabled]}
            onPress={onRefreshInsights}
            activeOpacity={0.8}
            disabled={refreshingInsights}
          >
            {refreshingInsights ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.ctaBtnText}>Generate summary</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* ── Top Findings ─────────────────────────────────── */}
      {hasSystemMetrics && topFindings.length > 0 && (
        <Section label="Top Findings">
          {topFindings.map((f, i) => (
            <Bullet key={i} text={f} />
          ))}
        </Section>
      )}

      {/* ── Key Context ──────────────────────────────────── */}
      {keyContext.length > 0 && (
        <Section label="Key Context">
          {keyContext.map((c, i) => (
            <Bullet key={i} text={c} marker="*" />
          ))}
        </Section>
      )}

      {/* ── What to Monitor ──────────────────────────────── */}
      {monitoringFocus.length > 0 && (
        <Section label="What to Monitor">
          {monitoringFocus.map((m, i) => (
            <Bullet key={i} text={m} marker="*" />
          ))}
        </Section>
      )}

      {/* ── Actions ──────────────────────────────────────── */}
      {hasSystemMetrics && actions.length > 0 && (
        <Section label="Actions">
          {actions.map((a, i) => (
            <Bullet key={i} text={a} marker="*" />
          ))}
        </Section>
      )}

      {/* ── Relevant Symptoms & Trends ───────────────────── */}
      {hasSymptomsOrTrends && (
        <Section label="Relevant Symptoms & Trends">
          {(symptomSummaryBullets ?? []).map((b, i) => (
            <Bullet key={`b${i}`} text={b} marker="*" />
          ))}
          {(!symptomSummaryBullets || symptomSummaryBullets.length === 0) && symptoms.map((s, i) => (
            <Bullet key={`s${i}`} text={s.symptom} marker="*" />
          ))}
          {symptoms.length > 0 && (
            <View style={styles.chipRow}>
              {symptoms.map((s, i) => (
                <View key={`sc${i}`} style={styles.chip}>
                  <Text style={styles.chipText} numberOfLines={1}>{s.symptom}</Text>
                </View>
              ))}
            </View>
          )}
        </Section>
      )}

      {/* ── Stale banner ─────────────────────────────────── */}
      {pageStaleStatus && pageStaleStatus !== 'fresh' && (
        <StaleBanner
          status={pageStaleStatus}
          onRefresh={onRefreshAll}
          refreshing={refreshingAll}
          error={refreshAllError}
        />
      )}
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label.toUpperCase()}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Bullet({ text, marker = '-' }: { text: string; marker?: string }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletMarker}>{marker}</Text>
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
    paddingTop: 4,
  },

  // CTA
  ctaCard: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.TILE,
    padding: 18,
    alignItems: 'center',
    gap: 14,
  },
  ctaText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
  ctaBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 20,
    paddingVertical: 9,
  },
  ctaBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },

  // Status
  statusBlock: {
    gap: 8,
  },
  oneLiner: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    lineHeight: 18,
  },

  // Stale insights
  refreshCard: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    gap: 12,
    alignItems: 'flex-start',
  },
  refreshText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    lineHeight: 18,
  },
  refreshError: {
    color: '#f87171',
    fontSize: 12,
  },
  ctaBtnDisabled: {
    opacity: 0.6,
  },

  // Sections
  section: {
    gap: 8,
  },
  sectionLabel: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  sectionBody: {
    gap: 6,
  },

  // Name chips
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  chip: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '500',
  },

  // Insight prose
  insightText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    lineHeight: 20,
  },

  // Bullets
  bulletRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bulletMarker: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    lineHeight: 20,
    width: 10,
  },
  bulletText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    lineHeight: 20,
    flex: 1,
  },
});
