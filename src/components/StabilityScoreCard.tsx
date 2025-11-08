import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { StabilityBand } from '../types/health';

interface StabilityScoreCardProps {
  stabilityScore: number;
  stabilityBand: StabilityBand;
  isRealData?: boolean;
  onPress?: () => void;
}

const StabilityScoreCard: React.FC<StabilityScoreCardProps> = memo(({
  stabilityScore,
  stabilityBand,
  isRealData = false,
  onPress,
}) => {
  // Calculate progress percentage (0-100)
  const progressPercentage = useMemo(() => {
    return Math.min(Math.max(stabilityScore, 0), 100);
  }, [stabilityScore]);
  
  // SVG progress ring constants
  const RING_SIZE = 180;
  const STROKE_WIDTH = 12;
  const radius = (RING_SIZE - STROKE_WIDTH) / 2; // 84
  const centerX = RING_SIZE / 2; // 90
  const centerY = RING_SIZE / 2; // 90
  const circumference = 2 * Math.PI * radius;
  
  // Calculate stroke dash offset for progress (starts from top, goes clockwise)
  const strokeDashoffset = useMemo(() => {
    return circumference - (progressPercentage / 100) * circumference;
  }, [progressPercentage, circumference]);

  // Get label, cue, and advice based on score range from table
  const { label, cue, advice } = useMemo(() => {
    if (stabilityScore >= 80) {
      return {
        label: 'Consistent',
        cue: 'System steady.',
        advice: 'Your recovery patterns are stable — keep your rhythm.',
      };
    } else if (stabilityScore >= 60) {
      return {
        label: 'Adjusting',
        cue: 'Body rebalancing.',
        advice: 'Small shifts showing — maintain regular sleep and recovery.',
      };
    } else {
      return {
        label: 'Off-Rhythm',
        cue: 'Patterns uneven.',
        advice: 'Your body needs rest and consistency to regain balance.',
      };
    }
  }, [stabilityScore]);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title and arrow */}
        <View style={styles.header}>
          <Text style={styles.title}>HEALTH STABILITY MONITOR</Text>
          {onPress && (
            <TouchableOpacity onPress={onPress} style={styles.arrowButton}>
              <Text style={styles.arrow}>→</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Circular Progress Ring with Score */}
        <View style={styles.scoreRingContainer}>
          {/* SVG Progress Ring */}
          <Svg width={180} height={180} style={styles.svgContainer}>
            {/* Background circle */}
            <Circle
              cx={centerX}
              cy={centerY}
              r={radius}
              stroke={HEALTH_COLORS.circular.background}
              strokeWidth={12}
              fill="none"
            />
            {/* Progress arc - white, showing percentage */}
            {progressPercentage > 0 && (
              <Circle
                cx={centerX}
                cy={centerY}
                r={radius}
                stroke="#FFFFFF"
                strokeWidth={12}
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform={`rotate(-90 ${centerX} ${centerY})`}
              />
            )}
          </Svg>
          
          {/* Score content in center */}
          <View style={styles.scoreContent}>
            <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.primary }]}>
              {stabilityScore.toFixed(0)}
            </Text>
          </View>
        </View>

        {/* Label */}
        <Text style={styles.label}>{label}</Text>

        {/* Cue */}
        <Text style={styles.cue}>{cue}</Text>

        {/* Advice */}
        <Text style={styles.advice}>{advice}</Text>

        {!isRealData && (
          <Text style={styles.sampleDataText}>Sample Data</Text>
        )}
      </View>
    </View>
  );

  return (
    <TouchableOpacity onPress={onPress} style={styles.touchable} activeOpacity={0.6} disabled={!onPress}>
      <CardContent />
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
  },
  touchable: {
    borderRadius: 16,
  },
  content: {
    padding: 20,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  arrowButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    fontSize: 20,
    color: HEALTH_COLORS.text.secondary,
  },
  scoreRingContainer: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    position: 'relative',
  },
  svgContainer: {
    position: 'absolute',
  },
  scoreContent: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  label: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  cue: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
    textAlign: 'center',
  },
  advice: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  sampleDataText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default StabilityScoreCard;
