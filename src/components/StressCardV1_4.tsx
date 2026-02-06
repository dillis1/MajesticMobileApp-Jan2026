import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';

interface StressCardV1_4Props {
  stressScore: number | undefined | null;
  timestamp?: number | null;  // windowStart timestamp from last valid HRV window
  isRealData?: boolean;
  onPress?: () => void;
  locked?: boolean;
}

// Format timestamp for display (e.g., "3:53 pm")
const formatStressTime = (windowStart: number): string => {
  const d = new Date(windowStart);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
};

// Majestic Momentary Stress Advice Map
const STRESS_ADVICE_MAP = [
  {
    scoreRange: [0, 24],
    band: 'Recovered',
    label: 'Fully relaxed.',
    shortAdvice: 'Body and mind are in recovery mode.',
  },
  {
    scoreRange: [25, 49],
    band: 'Calm',
    label: 'Steady and balanced.',
    shortAdvice: 'You\'re at your baseline — maintain the flow.',
  },
  {
    scoreRange: [50, 74],
    band: 'Engaged',
    label: 'Focused energy.',
    shortAdvice: 'You\'re alert — stay mindful of your pace.',
  },
  {
    scoreRange: [75, 100],
    band: 'Stressed',
    label: 'Tension rising.',
    shortAdvice: 'Pause and breathe — give yourself a short reset.',
  },
];

const StressCardV1_4: React.FC<StressCardV1_4Props> = memo(({
  stressScore,
  timestamp,
  isRealData = false,
  onPress,
  locked = false,
}) => {
  // Locked state - show placeholder
  if (locked || stressScore === undefined || stressScore === null) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Stress</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>No stress data</Text>
          <Text style={styles.lockedSubtext}>Requires HRV data</Text>
        </View>
      </View>
    );
  }
  
  // Find the corresponding stress level from the map
  const stressLevel = useMemo(() => {
    return STRESS_ADVICE_MAP.find(
      (item) => stressScore >= item.scoreRange[0] && stressScore <= item.scoreRange[1]
    ) || STRESS_ADVICE_MAP[0]; // Default to the lowest if no match
  }, [stressScore]);

  // Calculate progress percentage (0-100)
  const progressPercentage = useMemo(() => {
    return Math.min(Math.max(stressScore, 0), 100);
  }, [stressScore]);
  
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
          <Text style={styles.title}>STRESS</Text>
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
                strokeLinecap="butt"
                transform={`rotate(-90 ${centerX} ${centerY})`}
              />
            )}
          </Svg>
          
          {/* Score content in center */}
          <View style={styles.scoreContent}>
            <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.primary }]}>
              {stressScore.toFixed(0)}
            </Text>
            {/* Timestamp inside ring, below score */}
            {timestamp && (
              <Text style={styles.timestampText}>{formatStressTime(timestamp)}</Text>
            )}
          </View>
        </View>

        {/* Primary Label in Chip */}
        <View style={styles.statusChip}>
          <Text style={styles.statusChipText}>{stressLevel.band}</Text>
        </View>

        {/* Secondary Label (short cue) */}
        <Text style={styles.secondaryLabel}>{stressLevel.label}</Text>

        {/* Short Advice */}
        <Text style={styles.shortAdvice}>{stressLevel.shortAdvice}</Text>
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
    ...CARD_BORDER,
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
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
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
  timestampText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 2,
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

export default StressCardV1_4;



