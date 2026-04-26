import React from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import StatusChip from './StatusChip';
import EvidenceRow from './EvidenceRow';
import type { HealthAreaDetail } from '../../types/functionalHealth';

interface Props {
  detail: HealthAreaDetail;
  summaryPending: boolean;
  summaryError: string | null;
  onRetry: () => void;
  expanded: Set<string>;
  onToggle: (name: string) => void;
  needsDataOpen: boolean;
  onToggleNeedsData: () => void;
}

export default function AreaSummaryView({
  detail,
  summaryPending,
  summaryError,
  onRetry,
  expanded,
  onToggle,
  needsDataOpen,
  onToggleNeedsData,
}: Props) {
  const { has_data, area_summary_view, supporting_evidence, missing_metrics, status } = detail;

  return (
    <View style={styles.root}>

      {/* ── No-data CTA ──────────────────────────────────── */}
      {!has_data && (
        <View style={styles.noDataCard}>
          <Text style={styles.noDataTitle}>No lab data recorded for this area yet.</Text>
          <Text style={styles.noDataSub}>
            Upload lab reports to see your {detail.area} metrics here.
          </Text>
        </View>
      )}

      {/* ── AI sections (only when has_data) ─────────────── */}
      {has_data && (
        <>
          {summaryPending && !area_summary_view ? (
            <View style={styles.pendingRow}>
              <ActivityIndicator size="small" color={Colors.TEXT_SECONDARY} />
              <Text style={styles.mutedText}>Generating summary…</Text>
            </View>
          ) : area_summary_view ? (
            <>
              {/* Status + one-liner */}
              <View style={styles.statusBlock}>
                <StatusChip status={status} size="md" withIcon />
                {!!area_summary_view.one_line_summary && (
                  <Text style={styles.oneLiner}>{area_summary_view.one_line_summary}</Text>
                )}
              </View>

              {/* Key Drivers */}
              {area_summary_view.key_drivers_short.filter(Boolean).length > 0 && (
                <Section label="Key Drivers">
                  {area_summary_view.key_drivers_short.filter(Boolean).map((d, i) => (
                    <Bullet key={i} text={d} />
                  ))}
                </Section>
              )}

              {/* Actions */}
              {area_summary_view.actions.filter(Boolean).length > 0 && (
                <Section label="Actions">
                  {area_summary_view.actions.filter(Boolean).map((a, i) => (
                    <Bullet key={i} text={a} marker="*" />
                  ))}
                </Section>
              )}
            </>
          ) : !summaryPending ? (
            <Text style={styles.mutedText}>No summary yet — tap Refresh in Detailed view.</Text>
          ) : null}

          {summaryError && (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText}>{summaryError}</Text>
              <TouchableOpacity onPress={onRetry} activeOpacity={0.7}>
                <Text style={styles.inlineErrorAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      {/* ── Supporting Evidence ───────────────────────────── */}
      {supporting_evidence.length > 0 && (
        <Section label="Supporting Evidence">
          <View style={styles.evidenceCard}>
            {supporting_evidence.map((m, i) => (
              <EvidenceRow
                key={`${m.name}-${i}`}
                metric={m}
                expanded={expanded.has(m.name)}
                isLast={i === supporting_evidence.length - 1}
                onToggle={() => onToggle(m.name)}
              />
            ))}
          </View>
        </Section>
      )}

      {/* ── Needs Data ────────────────────────────────────── */}
      {missing_metrics.length > 0 && (
        <View style={styles.section}>
          <TouchableOpacity
            onPress={onToggleNeedsData}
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
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function Bullet({ text, marker = '•' }: { text: string; marker?: string }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletMarker}>{marker}</Text>
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16, paddingTop: 4 },

  // No-data
  noDataCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  noDataTitle: { color: Colors.TEXT_PRIMARY, fontSize: 14, textAlign: 'center' },
  noDataSub: { color: Colors.TEXT_SECONDARY, fontSize: 12, textAlign: 'center', opacity: 0.7 },

  // Status
  statusBlock: { gap: 8 },
  oneLiner: { color: Colors.TEXT_SECONDARY, fontSize: 13, lineHeight: 18 },

  // Pending / error
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mutedText: { color: Colors.TEXT_SECONDARY, fontSize: 13 },
  inlineError: {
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

  // Sections
  section: { gap: 8 },
  sectionLabel: { color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },

  // Bullets
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bulletMarker: { color: '#F59E0B', fontSize: 16, lineHeight: 20, width: 12 },
  bulletText: { color: Colors.TEXT_WHITE, fontSize: 14, lineHeight: 20, flex: 1 },

  // Evidence card wrapper
  evidenceCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    overflow: 'hidden',
    backgroundColor: Colors.BG_CARD,
  },

  // Needs Data
  needsDataHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chevron: { color: Colors.TEXT_SECONDARY, fontSize: 12, opacity: 0.6 },
  needsDataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowDivider: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  needsDataName: { color: Colors.TEXT_SECONDARY, fontSize: 13, opacity: 0.7 },
  needsDataTag: { color: Colors.TEXT_SECONDARY, fontSize: 11, opacity: 0.5, fontWeight: '500' },
});
