import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Spacing } from '../../constants/designTokens';
import StatusChip from '../functionalHealth/StatusChip';
import { colorToStatus, SystemListItem } from '../../types/bodySystems';

interface Props {
  item: SystemListItem;
  isLast: boolean;
  onPress: () => void;
}

export default function SystemListRow({ item, isLast, onPress }: Props) {
  const status = colorToStatus(item.color);
  const isNoData = status === 'No Data';
  const visible = item.symptoms.slice(0, 2);
  const extra = Math.max(0, item.symptomsCount - visible.length);

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.row, !isLast && styles.rowBorder, isNoData && { opacity: 0.5 }]}
    >
      <View style={styles.topRow}>
        <Text style={styles.systemName} numberOfLines={1}>{item.name}</Text>
        <View style={styles.rowRight}>
          <StatusChip status={status} />
          <Text style={styles.chevron}>›</Text>
        </View>
      </View>
      {visible.length > 0 && (
        <View style={styles.bullets}>
          {visible.map(s => (
            <Text key={s} style={styles.bulletLine} numberOfLines={1}>· {s}</Text>
          ))}
          {extra > 0 && (
            <Text style={styles.moreLine} numberOfLines={1}>· +{extra} more</Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: Spacing.ROW_PADDING_V,
    paddingHorizontal: Spacing.ROW_PADDING_H,
  },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  systemName: {
    color: Colors.TEXT_WHITE,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    flex: 1,
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 22, lineHeight: 24 },
  bullets: { marginTop: 6, gap: 2 },
  bulletLine: { color: Colors.TEXT_SECONDARY, fontSize: 12, lineHeight: 17 },
  moreLine: { color: Colors.TEXT_TERTIARY, fontSize: 12, lineHeight: 17 },
});
