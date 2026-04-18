import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { DiseaseEducation, Risk } from '../../types/topRisks';
import EducationDrawer from './EducationDrawer';

interface Props {
  risk: Risk;
  education?: DiseaseEducation;
}

export default function RiskCard({ risk, education }: Props) {
  const drivers = risk.drivers ?? [];
  const chipDrivers = drivers.filter(d => d.factor !== 'AI Analysis');
  const aiDriver = drivers.find(d => d.factor === 'AI Analysis' && d.explanation);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.rankBox}>
          <Text style={styles.rankText}>{risk.rank}</Text>
        </View>
        <Text style={styles.name}>{risk.diseaseName}</Text>
      </View>

      {chipDrivers.length > 0 && (
        <View style={styles.chipRow}>
          {chipDrivers.map((d, i) => (
            <View key={`${d.factor}-${i}`} style={styles.chip}>
              <Text style={styles.chipText}>
                {d.effect ? `${d.effect} ` : ''}
                {d.factor}
              </Text>
            </View>
          ))}
        </View>
      )}

      {aiDriver?.explanation && (
        <View style={styles.aiBox}>
          <Text style={styles.aiLabel}>AI Analysis</Text>
          <Text style={styles.aiText}>{aiDriver.explanation}</Text>
        </View>
      )}

      <EducationDrawer education={education} />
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
    marginBottom: 10,
  },
  rankBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: Colors.TEXT_SECONDARY, fontSize: 13, fontWeight: '600' },
  name: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '700',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  chip: {
    backgroundColor: 'rgba(120,140,255,0.14)',
    borderWidth: 0.5,
    borderColor: 'rgba(120,140,255,0.30)',
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { color: 'rgba(190,200,255,0.95)', fontSize: 12, fontWeight: '500' },
  aiBox: {
    marginTop: 10,
    padding: 12,
    backgroundColor: 'rgba(59,138,245,0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(59,138,245,0.20)',
    borderRadius: 10,
  },
  aiLabel: {
    color: Colors.BLUE,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  aiText: { color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18 },
});
