import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import type { ConditionStatus } from '../../types/healthProfile';

export default function ConditionStatusPill({ status }: { status: ConditionStatus }) {
  const active = status === 'Active';
  return (
    <View style={[styles.pill, active ? styles.pillActive : styles.pillRemission]}>
      <Text style={[styles.text, active ? styles.textActive : styles.textRemission]}>
        {status}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: Radii.PILL,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 0.5,
  },
  pillActive: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderColor: 'rgba(245,158,11,0.35)',
  },
  pillRemission: {
    backgroundColor: 'rgba(74,222,128,0.10)',
    borderColor: 'rgba(74,222,128,0.30)',
  },
  text: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  textActive: { color: '#F59E0B' },
  textRemission: { color: Colors.GREEN },
});
