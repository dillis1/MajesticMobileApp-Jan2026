import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { NutritionOption, NutritionTile } from '../../types/dailyPlan';
import WhyPanel from './WhyPanel';

interface Props {
  tile: NutritionTile;
}

export default function MicroActionTileNutrition({ tile }: Props) {
  const options = tile.options ?? [];
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);

  const remaining = useMemo(
    () => options.filter(o => !doneIds.has(o.id)),
    [options, doneIds],
  );

  if (!options.length || remaining.length === 0) return null;

  const sorted = [...remaining].sort((a, b) =>
    a.highlighted === b.highlighted ? 0 : a.highlighted ? -1 : 1,
  );
  const primary = sorted[0];
  const extras = sorted.slice(1);

  const markDone = (id: string) => {
    setDoneIds(prev => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.headerLabel}>{(tile.label || 'Nutrition').toUpperCase()}</Text>

      <OptionRow option={primary} onDone={markDone} highlighted />

      {expanded &&
        extras.map(opt => (
          <OptionRow key={opt.id} option={opt} onDone={markDone} highlighted={false} />
        ))}

      {extras.length > 0 && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setExpanded(v => !v)}
          style={styles.moreBtn}
        >
          <Text style={styles.moreText}>
            {expanded ? `Hide ${extras.length} options ↑` : `+${extras.length} options ↓`}
          </Text>
        </TouchableOpacity>
      )}

      <WhyPanel
        why_intro={tile.why_intro}
        why_bullet_state={tile.why_bullet_state}
        why_bullet_why={tile.why_bullet_why}
        why_bullet_impact={tile.why_bullet_impact}
      />
    </View>
  );
}

interface OptionRowProps {
  option: NutritionOption;
  highlighted: boolean;
  onDone: (id: string) => void;
}

function OptionRow({ option, highlighted, onDone }: OptionRowProps) {
  const [showInfo, setShowInfo] = useState(false);
  const hasInfo =
    (option.short_why && option.short_why.length > 0) ||
    (option.examples && option.examples.length > 0);

  return (
    <View style={styles.optionWrap}>
      <View style={styles.optionRow}>
        <View style={[styles.pill, highlighted ? styles.pillPrimary : styles.pillSecondary]}>
          <Text style={[styles.pillText, highlighted ? styles.pillTextPrimary : styles.pillTextSecondary]}>
            {option.title}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.checkBtn}
          onPress={() => onDone(option.id)}
          activeOpacity={0.7}
        >
          <Text style={styles.checkBtnText}>✓</Text>
        </TouchableOpacity>
        {hasInfo && (
          <TouchableOpacity
            style={styles.infoBtn}
            onPress={() => setShowInfo(v => !v)}
            activeOpacity={0.7}
          >
            <Text style={styles.infoBtnText}>i</Text>
          </TouchableOpacity>
        )}
      </View>
      {showInfo && hasInfo && (
        <View style={styles.infoBox}>
          {option.short_why ? <Text style={styles.infoText}>{option.short_why}</Text> : null}
          {option.examples?.length ? (
            <Text style={styles.infoText}>e.g. {option.examples.join(', ')}</Text>
          ) : null}
          {option.health_driver ? (
            <Text style={styles.driverText}>{option.health_driver}</Text>
          ) : null}
        </View>
      )}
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
  headerLabel: {
    color: Colors.TEXT_TERTIARY,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  optionWrap: { marginBottom: 8 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.PILL,
    alignSelf: 'flex-start',
  },
  pillPrimary: {
    backgroundColor: Colors.BLUE,
  },
  pillSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  pillText: { fontSize: 13 },
  pillTextPrimary: { color: '#fff', fontWeight: '700' },
  pillTextSecondary: { color: Colors.TEXT_SECONDARY, fontWeight: '600' },
  checkBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnText: { color: Colors.TEXT_PRIMARY, fontSize: 13 },
  infoBtn: {
    marginLeft: 'auto',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBtnText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  infoBox: {
    marginTop: 6,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 8,
    gap: 4,
  },
  infoText: { color: Colors.TEXT_PRIMARY, fontSize: 12, lineHeight: 17 },
  driverText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontStyle: 'italic',
  },
  moreBtn: { alignSelf: 'flex-start', paddingVertical: 6 },
  moreText: { color: Colors.BLUE, fontSize: 13, fontWeight: '500' },
});
