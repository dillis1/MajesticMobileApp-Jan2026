import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Radii } from '../../constants/designTokens';
import { HealthAreaStatus, STATUS_COLORS } from '../../types/functionalHealth';

interface Props {
  status: HealthAreaStatus;
  size?: 'sm' | 'md';
  withIcon?: boolean;
}

function labelFor(status: HealthAreaStatus): string {
  if (status === 'No Data') return 'Needs Data';
  return status;
}

function iconFor(status: HealthAreaStatus): string {
  if (status === 'Attention') return '⚠';
  if (status === 'Good') return '✓';
  return '';
}

export default function StatusChip({ status, size = 'sm', withIcon = false }: Props) {
  const c = STATUS_COLORS[status];
  const label = labelFor(status);
  const icon = withIcon ? iconFor(status) : '';
  return (
    <View
      style={[
        styles.chip,
        size === 'md' && styles.chipMd,
        { backgroundColor: c.bg, borderColor: c.border },
      ]}
    >
      <Text
        style={[
          styles.text,
          size === 'md' && styles.textMd,
          { color: c.fg },
        ]}
      >
        {icon ? `${icon} ${label}` : label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    alignSelf: 'flex-start',
  },
  chipMd: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  text: { fontSize: 11, fontWeight: '600' },
  textMd: { fontSize: 13 },
});
