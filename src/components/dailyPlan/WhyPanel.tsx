import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';

interface Props {
  why_intro?: string;
  why_bullet_state?: string;
  why_bullet_why?: string;
  why_bullet_impact?: string;
}

export default function WhyPanel({
  why_intro,
  why_bullet_state,
  why_bullet_why,
  why_bullet_impact,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  const hasAny = [why_intro, why_bullet_state, why_bullet_why, why_bullet_impact].some(
    s => s && s.trim().length > 0,
  );
  if (!hasAny) return null;

  const bullets: { label: string; text?: string }[] = [
    { label: 'State', text: why_bullet_state },
    { label: 'Why', text: why_bullet_why },
    { label: 'Impact', text: why_bullet_impact },
  ];

  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={styles.toggle}
        activeOpacity={0.75}
        onPress={() => setExpanded(v => !v)}
      >
        <Text style={styles.toggleText}>Why this matters</Text>
        <Text style={styles.arrow}>{expanded ? '↑' : '↓'}</Text>
      </TouchableOpacity>
      {expanded && (
        <View style={styles.body}>
          {why_intro ? <Text style={styles.intro}>{why_intro}</Text> : null}
          {bullets.map(b =>
            b.text ? (
              <View key={b.label} style={styles.bulletRow}>
                <Text style={styles.bulletLabel}>{b.label}</Text>
                <Text style={styles.bulletText}>{b.text}</Text>
              </View>
            ) : null,
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  toggleText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: '500',
  },
  arrow: { color: Colors.TEXT_SECONDARY, fontSize: 11 },
  body: {
    marginTop: 10,
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: Radii.WHY,
    gap: 8,
  },
  intro: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 4,
  },
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bulletLabel: {
    color: Colors.BLUE,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    minWidth: 50,
    marginTop: 2,
  },
  bulletText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
});
