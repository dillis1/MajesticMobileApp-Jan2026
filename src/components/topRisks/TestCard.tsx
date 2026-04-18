import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import type { TestRec } from '../../types/topRisks';

interface Props {
  test: TestRec;
  rank: number;
}

export default function TestCard({ test, rank }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.rankBadge}>
        <Text style={styles.rankText}>{rank}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.metric}>{test.metric}</Text>
        {test.diseaseName ? (
          <Text style={styles.disease}>For: {test.diseaseName}</Text>
        ) : null}
        {test.rationale ? (
          <Text style={styles.rationale}>{test.rationale}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: Colors.BLUE, fontSize: 15, fontWeight: '700' },
  body: { flex: 1 },
  metric: { color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '700', marginBottom: 2 },
  disease: { color: Colors.TEXT_SECONDARY, fontSize: 13, marginBottom: 6 },
  rationale: { color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
});
