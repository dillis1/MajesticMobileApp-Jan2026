import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  optimal: number;
  moderate: number;
  attention: number;
  unclassified: number;
}

export default function BiomarkerSummaryBar({
  optimal,
  moderate,
  attention,
  unclassified,
}: Props) {
  const classified = optimal + moderate + attention;
  const total = classified;

  const segments: Array<{ flex: number; color: string }> = [];
  if (total === 0) {
    segments.push({ flex: 1, color: Colors.BORDER_DEFAULT });
  } else {
    if (optimal > 0) segments.push({ flex: optimal, color: Colors.GREEN });
    if (moderate > 0) segments.push({ flex: moderate, color: Colors.YELLOW });
    if (attention > 0) segments.push({ flex: attention, color: Colors.RED });
  }

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        {segments.map((s, i) => (
          <View
            key={i}
            style={{ flex: s.flex, backgroundColor: s.color, height: '100%' }}
          />
        ))}
      </View>
      <View style={styles.countsRow}>
        <CountChip label="Optimal" count={optimal} color={Colors.GREEN} />
        <CountChip label="Moderate" count={moderate} color={Colors.YELLOW} />
        <CountChip label="Attention" count={attention} color={Colors.RED} />
      </View>
      {unclassified > 0 && (
        <Text style={styles.footnote}>+{unclassified} unclassified</Text>
      )}
    </View>
  );
}

function CountChip({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.chipCount}>{count}</Text>
      <Text style={styles.chipLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  bar: {
    height: 10,
    borderRadius: Radii.PILL,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: Colors.BORDER_DEFAULT,
  },
  countsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipCount: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '700' },
  chipLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  footnote: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 11,
    fontStyle: 'italic',
  },
});
