import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

type ProgressiveStage = 1 | 2 | 3;

interface Props {
  stage: ProgressiveStage;
  onPress: () => void;
}

const LABELS: Record<ProgressiveStage, string> = {
  1: 'Find your top health risks',
  2: 'Make your insights more accurate',
  3: 'Unlock deeper health insights',
};

export default function ProgressiveTile({ stage, onPress }: Props) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      <Text style={styles.label}>{LABELS[stage]}</Text>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0e1a2e',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    flex: 1,
  },
  chevron: {
    fontSize: 22,
    color: '#3b8af5',
    fontWeight: '300',
    marginLeft: 8,
  },
});
