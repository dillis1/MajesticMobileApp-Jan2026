import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Spacing, Typography } from '../../constants/designTokens';
import type { GenericTile } from '../../types/dailyPlan';
import WhyPanel from './WhyPanel';

const TYPE_ICONS: Record<string, string> = {
  sleep: '🌙',
  stress: '🧘',
  supplement: '💊',
  breathing: '🌬️',
  recovery: '♻️',
  hydration: '💧',
  mindfulness: '🧠',
  lifestyle: '✨',
};

interface Props {
  tile: GenericTile;
}

export default function MicroActionTileGeneric({ tile }: Props) {
  const [index, setIndex] = useState(0);
  const [doneIds, setDoneIds] = useState<Set<number>>(new Set());
  const actions = tile.actions ?? [];
  const current = actions[index];

  if (!current) return null;

  const handleComplete = () => {
    setDoneIds(prev => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    if (actions.length > 1) {
      setIndex((index + 1) % actions.length);
    }
  };

  const handleSkip = () => {
    if (actions.length > 1) setIndex((index + 1) % actions.length);
  };

  const icon = TYPE_ICONS[tile.type] || '•';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconBox}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{tile.label}</Text>
          {tile.health_driver ? (
            <Text style={styles.driver}>{tile.health_driver}</Text>
          ) : null}
        </View>
      </View>

      <Text style={styles.actionText}>{current.action_text}</Text>
      {current.fallback ? (
        <Text style={styles.fallback}>{current.fallback}</Text>
      ) : null}
      {current.short_why ? (
        <Text style={styles.shortWhy}>{current.short_why}</Text>
      ) : null}

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.button, styles.completeButton]}
          activeOpacity={0.8}
          onPress={handleComplete}
        >
          <Text style={styles.completeText}>
            {doneIds.has(index) ? 'Done ✓' : 'Mark done'}
          </Text>
        </TouchableOpacity>
        {actions.length > 1 && (
          <TouchableOpacity
            style={[styles.button, styles.skipButton]}
            activeOpacity={0.8}
            onPress={handleSkip}
          >
            <Text style={styles.skipText}>Next</Text>
          </TouchableOpacity>
        )}
      </View>

      <WhyPanel
        why_intro={tile.why_intro}
        why_bullet_state={tile.why_bullet_state}
        why_bullet_why={tile.why_bullet_why}
        why_bullet_impact={tile.why_bullet_impact}
      />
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
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#141428',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 18 },
  label: {
    fontSize: Typography.FONT_ITEM_TITLE,
    color: Colors.TEXT_PRIMARY,
    fontWeight: '600',
  },
  driver: {
    fontSize: Typography.FONT_ITEM_DESC,
    color: Colors.TEXT_SECONDARY,
    marginTop: 2,
  },
  actionText: {
    fontSize: 16,
    color: Colors.TEXT_WHITE,
    fontWeight: '600',
    marginBottom: 6,
  },
  fallback: {
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    fontStyle: 'italic',
    marginBottom: 8,
  },
  shortWhy: {
    fontSize: 13,
    color: Colors.TEXT_FEATURED_SUB,
    marginBottom: 14,
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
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
  completeText: {
    color: Colors.BLUE,
    fontSize: 13,
    fontWeight: '600',
  },
  skipButton: {
    backgroundColor: 'transparent',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  skipText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '500',
  },
});
