import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { FitnessBand } from '../types/health';

interface FitnessScoreCardProps {
  fitnessScore: number;
  fitnessBand: FitnessBand;
  vo2Max?: number; // VO2 max value in ml/kg/min
  isRealData?: boolean;
  onPress?: () => void;
}

// VO2 Max Level Mapping and Advice
interface VO2MaxLevelInfo {
  label: string;
  cue: string;
  advice: string;
}

const VO2MAX_ADVICE_MAP: Record<FitnessBand, VO2MaxLevelInfo> = {
  Excellent: {
    label: 'Excellent',
    cue: 'Peak aerobic form.',
    advice: "You're in exceptional shape — keep training varied and balanced.",
  },
  Good: {
    label: 'Good',
    cue: 'Strong endurance base.',
    advice: 'Your steady effort is paying off — maintain your rhythm of activity and rest.',
  },
  Fair: {
    label: 'Fair',
    cue: 'Building conditioning.',
    advice: 'Gradual, consistent training will lift your aerobic capacity over time.',
  },
  Low: {
    label: 'Developing',
    cue: 'Early stage of improvement.',
    advice: 'Focus on regular movement and recovery — fitness builds through steady habits.',
  },
};

const FitnessScoreCard: React.FC<FitnessScoreCardProps> = memo(({
  fitnessScore,
  fitnessBand,
  vo2Max,
  isRealData = false,
  onPress,
}) => {
  // Calculate progress percentage for VO2 max (0-100)
  // VO2 max typically ranges from 20-70 ml/kg/min, we'll normalize to 0-100 for display
  const progressPercentage = useMemo(() => {
    if (!vo2Max || vo2Max === 0) {
      // If no VO2 max, use fitness score percentage
      return Math.min(Math.max(fitnessScore, 0), 100);
    }
    // Normalize VO2 max to 0-100 range (assuming 20-70 range)
    const normalized = ((vo2Max - 20) / (70 - 20)) * 100;
    return Math.min(Math.max(normalized, 0), 100);
  }, [vo2Max, fitnessScore]);
  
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
  const scoreColor = useMemo(() => {
    switch (fitnessBand) {
      case 'Excellent':
        return HEALTH_COLORS.fitness.excellent;
      case 'Good':
        return HEALTH_COLORS.fitness.good;
      case 'Fair':
        return HEALTH_COLORS.fitness.fair;
      case 'Low':
        return HEALTH_COLORS.fitness.low;
      default:
        return HEALTH_COLORS.fitness.low;
    }
  }, [fitnessBand]);

  const scoreStatus = useMemo(() => {
    return fitnessBand;
  }, [fitnessBand]);

  // Get VO2 max level info based on fitness band
  const vo2MaxLevel = useMemo(() => {
    return VO2MAX_ADVICE_MAP[fitnessBand] || VO2MAX_ADVICE_MAP.Low;
  }, [fitnessBand]);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title */}
        <View style={styles.header}>
          <Text style={styles.title}>FITNESS</Text>
        </View>

        {/* Circular Progress Ring with VO2 Max Score */}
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
                strokeLinecap="butt"
                transform={`rotate(-90 ${centerX} ${centerY})`}
              />
            )}
          </Svg>
          
          {/* Score content in center */}
          <View style={styles.scoreContent}>
            <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.primary }]}>
              {vo2Max ? vo2Max.toFixed(1) : fitnessScore.toFixed(1)}
            </Text>
            <Text style={styles.scoreUnit}>{vo2Max ? 'ml/kg/min' : '%'}</Text>
          </View>
        </View>

        {/* VO2 Max Level Info */}
        <View style={styles.levelInfo}>
          <Text style={styles.primaryLabel}>{vo2MaxLevel.label}</Text>
          <Text style={styles.secondaryLabel}>{vo2MaxLevel.cue}</Text>
          <Text style={styles.shortAdvice}>{vo2MaxLevel.advice}</Text>
        </View>

        {/* Sample Data Indicator */}
        {!isRealData && (
          <Text style={styles.sampleDataText}>Sample Data</Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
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
    marginBottom: 4,
  },
  scoreUnit: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
  },
  levelInfo: {
    alignItems: 'center',
    marginTop: 8,
  },
  primaryLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  secondaryLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
  },
  shortAdvice: {
    fontSize: 13,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  sampleDataText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default FitnessScoreCard;

