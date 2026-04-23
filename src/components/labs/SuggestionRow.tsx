import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import type {
  AISuggestion,
  RowDecision,
  UnmatchedMetric,
} from '../../types/labs';
import { CONFIDENCE_SHOW_WARNING } from '../../types/labs';

interface Props {
  metric: UnmatchedMetric;
  suggestion: AISuggestion | null;
  decision: RowDecision;
  approvedStandardName: string | null;
  onPressRow: () => void;
  onSetDecision: (d: RowDecision) => void;
}

export default function SuggestionRow({
  metric,
  suggestion,
  decision,
  approvedStandardName,
  onPressRow,
  onSetDecision,
}: Props) {
  const topMatch = suggestion?.suggested_matches?.[0];
  const topConfidence = topMatch?.confidence ?? 0;
  const showWarning = !!topMatch && topConfidence < CONFIDENCE_SHOW_WARNING;
  const needsClarification = suggestion?.needs_clarification === true;

  const approveLabel =
    approvedStandardName || topMatch?.standard_name || 'Choose mapping';

  return (
    <View style={styles.root}>
      <TouchableOpacity onPress={onPressRow} activeOpacity={0.75} style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.metricName} numberOfLines={1}>
            {metric.name}
          </Text>
          <Text style={styles.metricValue}>
            {metric.value}
            {metric.unit ? ` ${metric.unit}` : ''}
          </Text>
        </View>
        {(showWarning || needsClarification) && (
          <View style={styles.warnPill}>
            <Text style={styles.warnText}>
              {needsClarification ? 'Needs review' : 'Low confidence'}
            </Text>
          </View>
        )}
        <Text style={styles.chevron}>›</Text>
      </TouchableOpacity>

      <View style={styles.decisionRow}>
        <DecisionBtn
          label={approveLabel}
          active={decision === 'approve'}
          color={Colors.GREEN}
          onPress={() => onSetDecision('approve')}
          long
        />
        <DecisionBtn
          label="Reject"
          active={decision === 'reject'}
          color={Colors.RED}
          onPress={() => onSetDecision('reject')}
        />
        <DecisionBtn
          label="Skip"
          active={decision === 'skip'}
          color={Colors.TEXT_TERTIARY}
          onPress={() => onSetDecision('skip')}
        />
      </View>
    </View>
  );
}

function DecisionBtn({
  label,
  active,
  color,
  onPress,
  long,
}: {
  label: string;
  active: boolean;
  color: string;
  onPress: () => void;
  long?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        styles.btn,
        long && { flex: 2 },
        active && { backgroundColor: color + '22', borderColor: color },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.btnText, active && { color, fontWeight: '700' }]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 12,
    marginBottom: 10,
    gap: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metricName: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '600' },
  metricValue: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  warnPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.PILL,
    backgroundColor: Colors.YELLOW_BG,
  },
  warnText: { color: Colors.YELLOW, fontSize: 11, fontWeight: '700' },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 20 },
  decisionRow: { flexDirection: 'row', gap: 6 },
  btn: {
    flex: 1,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.PILL,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  btnText: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
});
