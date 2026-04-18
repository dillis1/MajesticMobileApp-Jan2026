import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { DiseaseEducation } from '../../types/topRisks';

interface Props {
  education?: DiseaseEducation;
}

export default function EducationDrawer({ education }: Props) {
  const [expanded, setExpanded] = useState(false);

  if (!education) return null;

  const rows = [
    { label: 'What It Is', text: education.what_it_is },
    { label: 'What Causes It', text: education.what_causes_it },
    { label: 'Most Impactful Actions', text: education.most_impactful_actions },
  ].filter(r => r.text && r.text.trim().length > 0);

  if (!rows.length) return null;

  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={styles.toggle}
        activeOpacity={0.75}
        onPress={() => setExpanded(v => !v)}
      >
        <Text style={styles.toggleText}>Learn more</Text>
        <Text style={styles.arrow}>{expanded ? '↑' : '↓'}</Text>
      </TouchableOpacity>
      {expanded && (
        <View style={styles.body}>
          {rows.map(r => (
            <View key={r.label} style={styles.section}>
              <Text style={styles.label}>{r.label}</Text>
              <Text style={styles.text}>{r.text}</Text>
            </View>
          ))}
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
  toggleText: { color: Colors.TEXT_PRIMARY, fontSize: 13, fontWeight: '500' },
  arrow: { color: Colors.TEXT_SECONDARY, fontSize: 11 },
  body: {
    marginTop: 10,
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: Radii.WHY,
    gap: 12,
  },
  section: { gap: 4 },
  label: {
    color: Colors.BLUE,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  text: { color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18 },
});
