import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import MicroRangeBar, { parseReferenceRange, formatTestDate } from './MicroRangeBar';
import type { SupportingEvidence } from '../../types/functionalHealth';

interface Props {
  metric: SupportingEvidence;
  expanded: boolean;
  isLast: boolean;
  onToggle: () => void;
}

export default function EvidenceRow({ metric, expanded, isLast, onToggle }: Props) {
  const oor = metric.status === 'out_of_range';
  const parsedRange = parseReferenceRange(metric.reference_range);
  const canExpand = parsedRange !== null;
  const valueStr = metric.value !== null && metric.value !== undefined
    ? `${metric.value}${metric.unit ? ` ${metric.unit}` : ''}`
    : '—';

  return (
    <TouchableOpacity
      style={[
        styles.evidenceRow,
        !isLast && styles.rowDivider,
        oor && styles.evidenceRowOor,
      ]}
      activeOpacity={canExpand ? 0.7 : 1}
      onPress={() => { if (canExpand) onToggle(); }}
    >
      <View style={styles.evidenceTopRow}>
        <View style={styles.evidenceNameBox}>
          {metric.is_key && <View style={styles.keyDot} />}
          <Text style={styles.evidenceName}>{metric.name}</Text>
        </View>
        <View style={styles.evidenceRightBox}>
          <Text style={[styles.evidenceValue, oor && styles.evidenceValueOor]}>
            {valueStr}
          </Text>
          {oor ? (
            <View style={styles.oorChip}>
              <Text style={styles.oorChipText}>Out of range</Text>
            </View>
          ) : (
            <Text style={styles.normalText}>Normal</Text>
          )}
          {canExpand && (
            <Text style={styles.infoIcon}>{expanded ? '✕' : 'ⓘ'}</Text>
          )}
        </View>
      </View>

      {expanded && parsedRange && (
        <View style={styles.expandedPanel}>
          <View style={styles.expandedMetaRow}>
            <View style={styles.expandedMetaCol}>
              <Text style={styles.expandedLabel}>VALUE</Text>
              <Text style={[styles.expandedValue, oor && styles.evidenceValueOor]}>
                {valueStr}
              </Text>
            </View>
            <View style={styles.expandedMetaCol}>
              <Text style={styles.expandedLabel}>DATE</Text>
              <Text style={styles.expandedMuted}>{formatTestDate(metric.test_date)}</Text>
            </View>
          </View>
          <View style={styles.expandedBarWrap}>
            <MicroRangeBar
              value={metric.value as any}
              min={parsedRange.min}
              max={parsedRange.max}
              outOfRange={oor}
            />
            <Text style={styles.expandedMuted}>
              Normal Range: {parsedRange.min}–{parsedRange.max}
              {metric.unit ? ` ${metric.unit}` : ''}
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  evidenceRow: { paddingHorizontal: 14, paddingVertical: 10 },
  evidenceRowOor: { backgroundColor: 'rgba(245,158,11,0.05)' },
  rowDivider: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  evidenceTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  evidenceNameBox: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: 10 },
  keyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.TEXT_SECONDARY, opacity: 0.5 },
  evidenceName: { color: Colors.TEXT_WHITE, fontSize: 13, flex: 1 },
  evidenceRightBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  evidenceValue: { color: Colors.TEXT_WHITE, fontSize: 13 },
  evidenceValueOor: { color: '#F59E0B', fontWeight: '600' },
  oorChip: {
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  oorChipText: { color: '#F59E0B', fontSize: 11, fontWeight: '600' },
  normalText: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  infoIcon: { color: Colors.TEXT_SECONDARY, fontSize: 14, opacity: 0.7 },
  expandedPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    gap: 12,
  },
  expandedMetaRow: { flexDirection: 'row', gap: 24 },
  expandedMetaCol: { gap: 3 },
  expandedLabel: { color: Colors.TEXT_SECONDARY, fontSize: 10, fontWeight: '700', letterSpacing: 0.6, opacity: 0.6 },
  expandedValue: { color: Colors.TEXT_WHITE, fontSize: 13 },
  expandedMuted: { color: Colors.TEXT_SECONDARY, fontSize: 11 },
  expandedBarWrap: { alignItems: 'flex-start', gap: 8 },
});
