import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/designTokens';

export function parseReferenceRange(range: string | null | undefined): { min: number; max: number } | null {
  if (!range) return null;
  const m = range.match(/(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const min = parseFloat(m[1]);
  const max = parseFloat(m[2]);
  if (Number.isNaN(min) || Number.isNaN(max) || max <= min) return null;
  return { min, max };
}

export function formatTestDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

interface Props {
  value: number | string | null;
  min: number;
  max: number;
  outOfRange: boolean;
}

export default function MicroRangeBar({ value, min, max, outOfRange }: Props) {
  const num = typeof value === 'number' ? value : value !== null ? parseFloat(String(value)) : NaN;
  const hasValue = !Number.isNaN(num);
  const span = max - min;
  const raw = hasValue ? (num - min) / span : 0.5;
  const clamped = Math.max(0, Math.min(1, raw));
  const isClamped = hasValue && (raw < 0 || raw > 1);
  const dotColor = outOfRange || isClamped ? '#F59E0B' : '#22C55E';

  return (
    <View style={styles.container}>
      <View style={styles.track}>
        <View style={[styles.tick, { left: 0 }]} />
        <View style={[styles.tick, { right: 0 }]} />
        {hasValue && (
          <View
            style={[
              styles.dot,
              {
                left: `${clamped * 100}%`,
                backgroundColor: dotColor,
              },
            ]}
          />
        )}
      </View>
      <View style={styles.labelRow}>
        <Text style={styles.edgeLabel}>{min}</Text>
        <Text style={styles.edgeLabel}>{max}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: 180, alignItems: 'stretch' },
  track: {
    position: 'relative',
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(34,197,94,0.18)',
    marginTop: 2,
  },
  tick: {
    position: 'absolute',
    top: -2,
    width: 1.5,
    height: 10,
    backgroundColor: Colors.BORDER_DEFAULT,
  },
  dot: {
    position: 'absolute',
    top: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    borderWidth: 1.5,
    borderColor: '#0a0a14',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  edgeLabel: { color: Colors.TEXT_TERTIARY, fontSize: 10 },
});
