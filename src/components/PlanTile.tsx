/**
 * Plan Tile — Collapsed view for home screen
 * Shows four progress bars (Zone 1, Zones 2–3, Zones 4–5, Strength) for today.
 * @see docs/majestic-adaptive-plan-spec-v1.md Section 8
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { CompletedMinutes, DailyTargets } from '../types/plan';

const BAR_LABELS: { key: keyof CompletedMinutes; label: string }[] = [
  { key: 'zone1', label: 'Zone 1' },
  { key: 'zones2to3', label: 'Zones 2–3' },
  { key: 'zones4to5', label: 'Zones 4–5' },
  { key: 'strength', label: 'Strength' },
];

interface PlanTileProps {
  todayPlanned: DailyTargets;
  todayCompleted: CompletedMinutes;
  onPress?: () => void;
  locked?: boolean;
}

const PlanTile: React.FC<PlanTileProps> = memo(({
  todayPlanned,
  todayCompleted,
  onPress,
  locked = false,
}) => {
  if (locked) {
    return (
      <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.8}>
        <View style={styles.header}>
          <Text style={styles.title}>Plan</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>Loading...</Text>
          <Text style={styles.lockedSubtext}>Syncing activity data</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const hasAnyPlanned = BAR_LABELS.some(({ key }) => todayPlanned[key] > 0);

  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.header}>
        <Text style={styles.title}>Plan</Text>
        <Text style={styles.context}>Today</Text>
      </View>
      {hasAnyPlanned ? (
        <View style={styles.bars}>
          {BAR_LABELS.map(({ key, label }) => {
            const planned = todayPlanned[key];
            const completed = todayCompleted[key];
            if (planned <= 0) return null;
            const total = planned;
            const fillPct = total > 0 ? Math.min(100, (completed / total) * 100) : 0;
            return (
              <View key={key} style={styles.barRow}>
                <Text style={styles.barLabel}>{label}</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  <View style={[styles.barRemaining, { width: `${100 - fillPct}%` }]} />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.restDay}>
          <Text style={styles.restDayText}>Rest day — no activity planned</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER.borderColor,
    padding: 16,
    minHeight: 100,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  context: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  bars: {
    gap: 10,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
    width: 70,
  },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: HEALTH_COLORS.readiness.high,
    borderRadius: 3,
  },
  barRemaining: {
    height: '100%',
    backgroundColor: 'transparent',
  },
  restDay: {
    paddingVertical: 12,
  },
  restDayText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
  },
  lockedState: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  lockIcon: {
    fontSize: 24,
    marginBottom: 8,
  },
  lockedTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  lockedSubtext: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 4,
  },
});

export default PlanTile;
