import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { ReadinessComponents } from '../types/health';

interface ReadinessScoreCardProps {
  readinessComponents: ReadinessComponents;
  isRealData?: boolean;
  onPress?: () => void;
}

// Majestic Readiness Advice Map based on the provided table
const READINESS_ADVICE_MAP = [
  {
    scoreRange: [0, 19],
    label: 'Exhausted / Depleted',
    toneBehaviorGoal: 'Total system overload; low HRV, high RHR, big sleep debt, or fever',
    shortAdvice: 'Full recovery day — rest and hydrate.',
    color: HEALTH_COLORS.error, // Red
  },
  {
    scoreRange: [20, 29],
    label: 'Very Low Readiness',
    toneBehaviorGoal: 'Physiological strain still high',
    shortAdvice: 'Body under stress — skip intense training.',
    color: HEALTH_COLORS.error, // Red
  },
  {
    scoreRange: [30, 39],
    label: 'Low Readiness',
    toneBehaviorGoal: 'Moderate imbalance (poor sleep or high temp)',
    shortAdvice: 'Go easy — focus on light movement.',
    color: HEALTH_COLORS.warning, // Orange
  },
  {
    scoreRange: [40, 49],
    label: 'Below Average',
    toneBehaviorGoal: 'Slight sleep debt or residual fatigue',
    shortAdvice: 'Pace yourself and recover.',
    color: HEALTH_COLORS.warning, // Orange
  },
  {
    scoreRange: [50, 59],
    label: 'Fair / Rebuilding',
    toneBehaviorGoal: 'System stabilizing, but reserves still limited',
    shortAdvice: 'Moderate effort OK — stay mindful.',
    color: '#FFD700', // Yellow
  },
  {
    scoreRange: [60, 69],
    label: 'Balanced / Moderate',
    toneBehaviorGoal: 'Good recovery, maybe minor sleep gap',
    shortAdvice: 'You\'re balanced — listen to your body.',
    color: '#FFD700', // Yellow
  },
  {
    scoreRange: [70, 79],
    label: 'Ready / Solid',
    toneBehaviorGoal: 'Strong HRV, normal RHR, good sleep balance',
    shortAdvice: 'You\'re good to go — maintain routine.',
    color: '#32D74B', // Light Green
  },
  {
    scoreRange: [80, 89],
    label: 'High Readiness',
    toneBehaviorGoal: 'Fully recovered, strong resilience',
    shortAdvice: 'Prime condition — push a bit today.',
    color: HEALTH_COLORS.success, // Green
  },
  {
    scoreRange: [90, 100],
    label: 'Peak / Optimal',
    toneBehaviorGoal: 'Exceptional recovery, ideal sleep & balance',
    shortAdvice: 'Peak zone — go crush your goals.',
    color: HEALTH_COLORS.success, // Green
  },
];

const ReadinessScoreCard: React.FC<ReadinessScoreCardProps> = memo(({
  readinessComponents,
  isRealData = false,
  onPress,
}) => {
  const { final } = readinessComponents;

  // Find the corresponding readiness level from the map
  const readinessLevel = useMemo(() => {
    return READINESS_ADVICE_MAP.find(
      (item) => final >= item.scoreRange[0] && final <= item.scoreRange[1]
    ) || READINESS_ADVICE_MAP[0]; // Default to the lowest if no match
  }, [final]);

  // Calculate progress percentage (0-100)
  const progressPercentage = useMemo(() => {
    return Math.min(Math.max(final, 0), 100);
  }, [final]);
  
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

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title and arrow */}
        <View style={styles.header}>
          <Text style={styles.title}>READINESS</Text>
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
              {final.toFixed(0)}
            </Text>
          </View>
        </View>

        {/* Primary Label */}
        <Text style={styles.primaryLabel}>{readinessLevel.label}</Text>

        {/* Secondary Label (Tone & Behavior Goal) */}
        <Text style={styles.secondaryLabel}>{readinessLevel.toneBehaviorGoal}</Text>

        {/* Short Advice */}
        <Text style={styles.shortAdvice}>{readinessLevel.shortAdvice}</Text>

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
  primaryLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  secondaryLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  shortAdvice: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 8,
    paddingHorizontal: 10,
  },
  sampleDataText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default ReadinessScoreCard;
