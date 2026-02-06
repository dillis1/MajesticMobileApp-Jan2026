import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { FitnessBand } from '../types/health';

interface FitnessScoreCardProps {
  fitnessScore?: number;
  fitnessBand?: FitnessBand;
  vo2Max?: number; // VO2 max value in ml/kg/min
  isRealData?: boolean;
  loading?: boolean;
  error?: string | null;
  onPress?: () => void;
  locked?: boolean;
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
  fitnessBand = 'Low',
  vo2Max,
  isRealData = false,
  loading = false,
  error = null,
  onPress,
  locked = false,
}) => {
  // Locked state - show placeholder
  if (locked) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Fitness</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>No fitness data</Text>
          <Text style={styles.lockedSubtext}>Complete workouts to calculate VO2 max</Text>
        </View>
      </View>
    );
  }

  // Use fitness score (0-100) for progress percentage
  const progressPercentage = useMemo(() => {
    const score = fitnessScore ?? 0;
    return Math.min(Math.max(score, 0), 100);
  }, [fitnessScore]);
  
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

  // Get VO2 max level info based on fitness band
  const vo2MaxLevel = useMemo(() => {
    return VO2MAX_ADVICE_MAP[fitnessBand] || VO2MAX_ADVICE_MAP.Low;
  }, [fitnessBand]);

  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <View style={styles.content}>
        {/* Header with title */}
        <View style={styles.header}>
          <Text style={styles.title}>FITNESS</Text>
        </View>

        {/* Circular Progress Ring with Fitness Score */}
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
            {loading ? (
              <>
                <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.secondary }]}>
                  ...
                </Text>
                <Text style={styles.scoreUnit}>Loading</Text>
              </>
            ) : error ? (
              <>
                <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.secondary, fontSize: 32 }]}>
                  —
                </Text>
                <Text style={styles.scoreUnit}>No Data</Text>
              </>
            ) : (
              <>
                <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.primary }]}>
                  {Math.round(fitnessScore ?? 0)}
                </Text>
                <Text style={styles.scoreUnit}>percentile</Text>
              </>
            )}
          </View>
        </View>

        {/* VO2 Max Level Info or Error Message */}
        {error ? (
          <View style={styles.levelInfo}>
            <Text style={styles.errorLabel}>No Fitness Data</Text>
            <Text style={styles.secondaryLabel}>Unable to calculate score</Text>
            <Text style={styles.shortAdvice}>{error}</Text>
          </View>
        ) : loading ? (
          <View style={styles.levelInfo}>
            <Text style={styles.loadingLabel}>Loading...</Text>
            <Text style={styles.secondaryLabel}>Fetching fitness data</Text>
          </View>
        ) : (
          <View style={styles.levelInfo}>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>{vo2MaxLevel.label}</Text>
            </View>
            <Text style={styles.secondaryLabel}>{vo2MaxLevel.cue}</Text>
            <Text style={styles.shortAdvice}>{vo2MaxLevel.advice}</Text>
          </View>
        )}

      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
    ...CARD_BORDER,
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
    fontWeight: '400',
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
  statusChip: {
    backgroundColor: '#0A84FF',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 8,
  },
  statusChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  loadingLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  errorLabel: {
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
  lockedState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  lockIcon: {
    fontSize: 32,
    marginBottom: 12,
    opacity: 0.5,
  },
  lockedTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
    textAlign: 'center',
  },
  lockedSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
});

export default FitnessScoreCard;

