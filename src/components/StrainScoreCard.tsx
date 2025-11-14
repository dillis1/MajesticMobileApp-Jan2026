import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';

interface StrainScoreCardProps {
  strainScore: number;
  onPress?: () => void;
}

const StrainScoreCard: React.FC<StrainScoreCardProps> = memo(({
  strainScore,
  onPress,
}) => {
  const scoreColor = useMemo(() => {
    if (strainScore >= 15) return HEALTH_COLORS.strain.high; // High (Red)
    if (strainScore >= 8) return HEALTH_COLORS.strain.medium; // Moderate (Yellow/Orange)
    return HEALTH_COLORS.strain.low; // Low (Green)
  }, [strainScore]);

  const scoreStatus = useMemo(() => {
    if (strainScore >= 15) return 'High';
    if (strainScore >= 8) return 'Moderate';
    return 'Low';
  }, [strainScore]);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Title */}
        <Text style={styles.title}>Strain Score</Text>
        
        {/* Large Score Display */}
        <View style={styles.scoreRow}>
          <Text style={[styles.scoreValue, { color: scoreColor }]}>
            {strainScore.toFixed(1)}
          </Text>
          <Text style={styles.scoreUnit}>/21</Text>
        </View>
        
        {/* Status Text */}
        <Text style={styles.statusText}>{scoreStatus}</Text>
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} style={styles.touchable} activeOpacity={0.6}>
        <CardContent />
      </TouchableOpacity>
    );
  }

  return <CardContent />;
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    marginVertical: 8,
    overflow: 'hidden',
  },
  touchable: {
    borderRadius: 12,
  },
  content: {
    padding: 20,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  scoreValue: {
    fontSize: 64,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    letterSpacing: -1,
    lineHeight: 72,
  },
  scoreUnit: {
    fontSize: 20,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
    lineHeight: 28,
  },
  statusText: {
    fontSize: 15,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginTop: 4,
  },
});

export default StrainScoreCard;


