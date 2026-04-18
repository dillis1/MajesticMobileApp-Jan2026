import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { Exercise, ExerciseTile, ZoneBreakdown } from '../../types/dailyPlan';
import WhyPanel from './WhyPanel';

interface Props {
  tile: ExerciseTile;
}

type WeekTab = 'this' | 'last';

const EMPTY_BREAKDOWN: ZoneBreakdown = {
  zone1: 0,
  zones2to3: 0,
  zones4to5: 0,
  strength: 0,
  steps: 0,
};

export default function MicroActionTileExercise({ tile }: Props) {
  const exercises = useMemo(
    () => [...(tile.exercises ?? [])].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99)),
    [tile.exercises],
  );

  const [levels, setLevels] = useState<number[]>(() => exercises.map(() => 0));
  const [done, setDone] = useState<boolean[]>(() => exercises.map(() => false));
  const [current, setCurrent] = useState<number>(0);
  const [weekTab, setWeekTab] = useState<WeekTab>('this');

  if (!exercises.length) return null;

  const allDone = done.every(Boolean);

  const rotate = () => {
    for (let i = 1; i <= exercises.length; i++) {
      const next = (current + i) % exercises.length;
      if (!done[next]) {
        setCurrent(next);
        return;
      }
    }
  };

  const handleComplete = () => {
    if (allDone) return;
    if (levels[current] < 2) {
      setLevels(prev => prev.map((l, i) => (i === current ? l + 1 : l)));
    } else {
      const nextDone = done.map((d, i) => (i === current ? true : d));
      setDone(nextDone);
      if (!nextDone.every(Boolean)) rotate();
    }
  };

  const handleSkip = () => {
    if (allDone) return;
    rotate();
  };

  if (allDone) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>{tile.label || 'Exercise'}</Text>
        <Text style={styles.allDoneText}>All exercises completed ✓</Text>
        <ActivityBreakdown
          tile={tile}
          weekTab={weekTab}
          onChangeTab={setWeekTab}
        />
        <WhyPanel
          why_intro={tile.why_intro}
          why_bullet_state={tile.why_bullet_state}
          why_bullet_why={tile.why_bullet_why}
          why_bullet_impact={tile.why_bullet_impact}
        />
      </View>
    );
  }

  const ex: Exercise = exercises[current];
  const level = ex.levels?.[levels[current]];
  const levelNum = (levels[current] ?? 0) + 1;
  const remaining = done.filter(d => !d).length;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.headerLabel}>
          {(tile.label || 'Exercise').toUpperCase()} · L{levelNum}
        </Text>
        <Text style={styles.headerCount}>
          {remaining}/{exercises.length}
        </Text>
      </View>

      <Text style={styles.exerciseName}>{ex.name}</Text>
      {level?.action_text ? (
        <Text style={styles.actionText}>{level.action_text}</Text>
      ) : null}
      {level?.fallback ? (
        <Text style={styles.fallback}>{level.fallback}</Text>
      ) : null}
      {level?.short_why ? (
        <Text style={styles.shortWhy}>{level.short_why}</Text>
      ) : null}
      {ex.health_driver ? (
        <Text style={styles.driver}>{ex.health_driver}</Text>
      ) : null}

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.button, styles.completeButton]}
          activeOpacity={0.8}
          onPress={handleComplete}
        >
          <Text style={styles.completeText}>Mark done ✓</Text>
        </TouchableOpacity>
        {exercises.length > 1 && (
          <TouchableOpacity
            style={[styles.button, styles.skipButton]}
            activeOpacity={0.8}
            onPress={handleSkip}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>

      <ActivityBreakdown tile={tile} weekTab={weekTab} onChangeTab={setWeekTab} />
      <WhyPanel
        why_intro={tile.why_intro}
        why_bullet_state={tile.why_bullet_state}
        why_bullet_why={tile.why_bullet_why}
        why_bullet_impact={tile.why_bullet_impact}
      />
    </View>
  );
}

interface BreakdownProps {
  tile: ExerciseTile;
  weekTab: WeekTab;
  onChangeTab: (tab: WeekTab) => void;
}

function ActivityBreakdown({ tile, weekTab, onChangeTab }: BreakdownProps) {
  const thisWeek = tile.breakdown_this_week ?? EMPTY_BREAKDOWN;
  const lastWeek = tile.breakdown_last_week ?? EMPTY_BREAKDOWN;
  const data = weekTab === 'this' ? thisWeek : lastWeek;
  const comparison = weekTab === 'this' ? lastWeek : thisWeek;
  const comparisonLabel = weekTab === 'this' ? 'last week' : 'this week';

  const rows: {
    label: string;
    sub: string | null;
    key: keyof ZoneBreakdown;
    unit: 'min' | 'steps';
    floor: number;
  }[] = [
    { label: 'Light', sub: 'Zone 1', key: 'zone1', unit: 'min', floor: 30 },
    { label: 'Moderate', sub: 'Zones 2–3', key: 'zones2to3', unit: 'min', floor: 30 },
    { label: 'Vigorous', sub: 'Zones 4–5', key: 'zones4to5', unit: 'min', floor: 30 },
    { label: 'Strength', sub: null, key: 'strength', unit: 'min', floor: 30 },
    { label: 'Steps', sub: null, key: 'steps', unit: 'steps', floor: 5000 },
  ];

  const num = (v: number) => (v != null && !isNaN(v) ? Math.round(v) : 0);

  return (
    <View style={styles.breakdown}>
      <Text style={styles.breakdownTitle}>Activity breakdown</Text>
      <View style={styles.tabSwitch}>
        <TouchableOpacity
          style={[styles.tabBtn, weekTab === 'this' && styles.tabBtnActive]}
          onPress={() => onChangeTab('this')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, weekTab === 'this' && styles.tabTextActive]}>
            This week
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, weekTab === 'last' && styles.tabBtnActive]}
          onPress={() => onChangeTab('last')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, weekTab === 'last' && styles.tabTextActive]}>
            Last week
          </Text>
        </TouchableOpacity>
      </View>

      {rows.map(r => {
        const thisVal = num(data[r.key]);
        const otherVal = num(comparison[r.key]);
        const rawMax = Math.max(thisVal, otherVal);
        const maxValue = rawMax < r.floor ? r.floor : rawMax;
        const pct = maxValue > 0 ? Math.min(100, Math.round((thisVal / maxValue) * 100)) : 0;
        const delta = otherVal > 0 ? Math.round(((thisVal - otherVal) / otherVal) * 100) : null;
        const deltaStr =
          delta !== null ? ` (${delta >= 0 ? '+' : ''}${delta}% vs ${comparisonLabel})` : '';
        const valueLabel =
          r.unit === 'steps'
            ? `${thisVal.toLocaleString()} steps${deltaStr}`
            : `${thisVal} min${deltaStr}`;
        return (
          <View key={r.key} style={styles.rowWrap}>
            <View style={styles.rowHeader}>
              <View style={styles.rowLabelWrap}>
                <Text style={styles.rowLabel}>{r.label}</Text>
                {r.sub ? <Text style={styles.rowSub}>{r.sub}</Text> : null}
              </View>
              <Text style={styles.rowValue}>{valueLabel}</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${pct}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerLabel: {
    color: Colors.TEXT_TERTIARY,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  headerCount: {
    color: Colors.TEXT_TERTIARY,
    fontSize: Typography.FONT_SMALL,
  },
  label: {
    color: Colors.TEXT_WHITE,
    fontSize: Typography.FONT_ITEM_TITLE,
    fontWeight: '600',
    marginBottom: 6,
  },
  exerciseName: {
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  actionText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 14,
    marginBottom: 4,
  },
  fallback: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 6,
  },
  shortWhy: {
    color: Colors.TEXT_FEATURED_SUB,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 6,
  },
  driver: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  button: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radii.PILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeButton: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    flex: 1,
  },
  completeText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  skipButton: {
    backgroundColor: 'transparent',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  skipText: { color: Colors.TEXT_SECONDARY, fontSize: 13, fontWeight: '500' },
  allDoneText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    marginBottom: 14,
  },
  breakdown: {
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    paddingTop: 14,
  },
  breakdownTitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: Typography.FONT_SECTION,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  tabSwitch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  tabBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  tabText: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '500' },
  tabTextActive: { color: Colors.TEXT_WHITE, fontWeight: '600' },
  rowWrap: { marginBottom: 12 },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 5,
  },
  rowLabelWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  rowLabel: { color: Colors.TEXT_PRIMARY, fontSize: 13, fontWeight: '500' },
  rowSub: { color: Colors.TEXT_TERTIARY, fontSize: 11 },
  rowValue: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  barTrack: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 4,
    height: 4,
    overflow: 'hidden',
  },
  barFill: {
    backgroundColor: Colors.BLUE,
    height: 4,
    borderRadius: 4,
  },
});
