import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  /** 0..1 */
  progress: number;
  label?: string;
}

export default function UploadProgressBar({ progress, label }: Props) {
  const pct = Math.max(0, Math.min(1, progress));
  return (
    <View style={styles.root}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label ?? 'Uploading…'}</Text>
        <Text style={styles.pct}>{Math.round(pct * 100)}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  track: {
    height: 6,
    borderRadius: Radii.PILL,
    backgroundColor: Colors.BORDER_DEFAULT,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
  },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  pct: { color: Colors.TEXT_WHITE, fontSize: 12, fontWeight: '600' },
});
