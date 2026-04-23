import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type {
  AISuggestion,
  AISuggestionMatch,
  UnmatchedMetric,
} from '../../types/labs';

interface Props {
  visible: boolean;
  metric: UnmatchedMetric | null;
  suggestion: AISuggestion | null;
  /** Current choice (standard_name) or null = none selected. */
  selected: string | null;
  onClose: () => void;
  onApprove: (standardName: string) => void;
  onReject: () => void;
}

function confColor(c: number): string {
  if (c >= 0.7) return Colors.GREEN;
  if (c >= 0.4) return Colors.YELLOW;
  return Colors.RED;
}

export default function MetricMappingModal({
  visible,
  metric,
  suggestion,
  selected,
  onClose,
  onApprove,
  onReject,
}: Props) {
  const insets = useSafeAreaInsets();
  const matches: AISuggestionMatch[] = suggestion?.suggested_matches ?? [];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Map metric
          </Text>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView contentContainerStyle={{ padding: Spacing.H_MARGIN, paddingBottom: 40 }}>
          {metric && (
            <View style={styles.originalCard}>
              <Text style={styles.originalLabel}>FROM YOUR LAB</Text>
              <Text style={styles.originalName}>{metric.name}</Text>
              <Text style={styles.originalValue}>
                {metric.value}
                {metric.unit ? ` ${metric.unit}` : ''}
              </Text>
              {!!metric.reference_range && (
                <Text style={styles.originalRef}>Ref: {metric.reference_range}</Text>
              )}
            </View>
          )}

          {suggestion?.clarification_note && (
            <View style={styles.noteCard}>
              <Text style={styles.noteText}>{suggestion.clarification_note}</Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>SUGGESTED MAPPINGS</Text>

          {matches.length === 0 ? (
            <Text style={styles.emptyText}>
              No AI suggestions available. You can still reject this metric.
            </Text>
          ) : (
            matches.map((m, i) => {
              const name = m?.standard_name ?? '';
              if (!name) return null;
              const isSelected = selected === name;
              return (
                <TouchableOpacity
                  key={`${name}-${i}`}
                  style={[styles.matchRow, isSelected && styles.matchRowSelected]}
                  onPress={() => onApprove(name)}
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.matchName}>{name}</Text>
                    {!!m?.reason && (
                      <Text style={styles.matchReason}>{m.reason}</Text>
                    )}
                  </View>
                  <View style={[styles.confPill, { borderColor: confColor(m?.confidence ?? 0) }]}>
                    <Text style={[styles.confText, { color: confColor(m?.confidence ?? 0) }]}>
                      {Math.round((m?.confidence ?? 0) * 100)}%
                    </Text>
                  </View>
                  {isSelected && <Text style={styles.checkMark}>✓</Text>}
                </TouchableOpacity>
              );
            })
          )}

          <TouchableOpacity
            style={styles.rejectBtn}
            onPress={onReject}
            activeOpacity={0.8}
          >
            <Text style={styles.rejectText}>Reject — don't import this metric</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  originalCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 14,
    gap: 4,
    marginBottom: 14,
  },
  originalLabel: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  originalName: { color: Colors.TEXT_WHITE, fontSize: 16, fontWeight: '600', marginTop: 2 },
  originalValue: { color: Colors.TEXT_WHITE, fontSize: 14, marginTop: 2 },
  originalRef: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  noteCard: {
    borderWidth: 0.5,
    borderColor: 'rgba(251,191,36,0.4)',
    backgroundColor: Colors.YELLOW_BG,
    borderRadius: Radii.TILE,
    padding: 12,
    marginBottom: 14,
  },
  noteText: { color: Colors.TEXT_WHITE, fontSize: 13, lineHeight: 18 },
  sectionTitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyText: { color: Colors.TEXT_SECONDARY, fontSize: 13, paddingVertical: 10 },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 12,
    marginBottom: 8,
  },
  matchRowSelected: {
    borderColor: Colors.BLUE,
    borderWidth: 1,
  },
  matchName: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '600' },
  matchReason: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2, lineHeight: 16 },
  confPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.PILL,
    borderWidth: 1,
  },
  confText: { fontSize: 11, fontWeight: '700' },
  checkMark: { color: Colors.BLUE, fontSize: 18, fontWeight: '700', marginLeft: 4 },
  rejectBtn: {
    marginTop: 14,
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.5)',
    backgroundColor: Colors.RED_BG,
    borderRadius: Radii.PILL,
    paddingVertical: 12,
    alignItems: 'center',
  },
  rejectText: { color: Colors.RED, fontSize: 13, fontWeight: '700' },
});
