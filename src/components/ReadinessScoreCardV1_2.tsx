import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { ReadinessComponents, ReadinessData } from '../types/health';
import { clamp } from '../services/ReadinessService';

interface ReadinessScoreCardV1_2Props {
  readinessComponents: ReadinessComponents | null;
  readinessData?: ReadinessData | null;
  isRealData?: boolean;
  onPress?: () => void;
  locked?: boolean;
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

const ReadinessScoreCardV1_2: React.FC<ReadinessScoreCardV1_2Props> = memo(({
  readinessComponents,
  readinessData,
  isRealData = false,
  onPress,
  locked = false,
}) => {
  // Locked state - show placeholder
  if (locked || !readinessComponents || readinessComponents.final === undefined || readinessComponents.final === 0 || (typeof readinessComponents.final === 'number' && isNaN(readinessComponents.final))) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Readiness</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>Calculating readiness</Text>
          <Text style={styles.lockedSubtext}>Needs sleep & HR data</Text>
        </View>
      </View>
    );
  }
  
  // Calculate v1.3 readiness score
  const readinessScoreV1_3 = useMemo(() => {
    if (!readinessData) {
      // Fallback to old score if no detailed data
      const fallbackScore = readinessComponents.final || 0;
      // If fallback is NaN, return 0 to trigger locked state
      return (typeof fallbackScore === 'number' && isNaN(fallbackScore)) ? 0 : fallbackScore;
    }

    const data = readinessData;
    
    // Recovery Pillar (50%)
    const u = (data.RHR_min - data.RHR_min_base) / (0.08 * data.RHR_min_base);
    const RHR_score = clamp(80 - 40 * Math.tanh(u), 0, 100);
    
    const z = Math.log(data.RMSSD / data.RMSSD_base);
    const HRV_score = clamp(80 + 40 * Math.tanh(z / 0.25), 0, 100);
    
    const HRV_14w = data.RMSSD; // Approximation
    const r_h = HRV_14w / data.RMSSD_base;
    let HRVBalance_score = 0;
    if (r_h >= 1.10) HRVBalance_score = 100;
    else if (r_h >= 1.00) HRVBalance_score = 80 + 200 * (r_h - 1.00);
    else if (r_h >= 0.95) HRVBalance_score = 65 + 300 * (r_h - 0.95);
    else if (r_h >= 0.90) HRVBalance_score = 40 + 500 * (r_h - 0.90);
    else if (r_h >= 0.80) HRVBalance_score = 10 + 300 * (r_h - 0.80);
    HRVBalance_score = clamp(HRVBalance_score, 0, 100);
    
    const TST_night = data.sleep14; // Approximation
    const RI_hours = Math.max(TST_night - data.TTN, 0);
    let RecoveryIndex_score = 0;
    if (RI_hours >= 6.0) RecoveryIndex_score = 100;
    else if (RI_hours >= 4.0) RecoveryIndex_score = 60 + 20 * (RI_hours - 4.0);
    else if (RI_hours >= 2.0) RecoveryIndex_score = 20 + 20 * (RI_hours - 2.0);
    RecoveryIndex_score = clamp(RecoveryIndex_score, 0, 100);
    
    const Recovery_sub = clamp(
      0.40 * RHR_score +
      0.20 * HRV_score +
      0.20 * HRVBalance_score +
      0.20 * RecoveryIndex_score,
      0, 100
    );
    
    // Sleep Pillar (30%)
    const Need_base = clamp(data.sleep60_median, 7.0, 8.5);
    const r_load7 = (data.load7 / 7) / data.load60_avg;
    const Need = clamp(Need_base + 0.10 * data.debt7 + 0.25 * (r_load7 - 1.0), 7.0, 9.0);
    
    const TST_24h = data.sleep14; // Approximation
    const r_ss = TST_24h / Need;
    let Sleep_short_score = 0;
    if (r_ss >= 1.05) Sleep_short_score = 100;
    else if (r_ss >= 1.00) Sleep_short_score = 80 + 400 * (r_ss - 1.00);
    else if (r_ss >= 0.95) Sleep_short_score = 65 + 300 * (r_ss - 0.95);
    else if (r_ss >= 0.85) Sleep_short_score = 30 + 350 * (r_ss - 0.85);
    else if (r_ss >= 0.70) Sleep_short_score = 5 + 166.67 * (r_ss - 0.70);
    Sleep_short_score = clamp(Sleep_short_score, 0, 100);
    
    const TS_14w = data.sleep14; // Approximation
    const r_s = TS_14w / Need;
    let SleepBalance_score = 0;
    if (r_s >= 1.05) SleepBalance_score = 100;
    else if (r_s >= 1.00) SleepBalance_score = 80 + 500 * (r_s - 1.00);
    else if (r_s >= 0.95) SleepBalance_score = 65 + 300 * (r_s - 0.95);
    else if (r_s >= 0.90) SleepBalance_score = 30 + 600 * (r_s - 0.90);
    else if (r_s >= 0.80) SleepBalance_score = 10 + 200 * (r_s - 0.80);
    SleepBalance_score = clamp(SleepBalance_score, 0, 100);
    
    const SleepRegularity_score = 95; // Default approximation
    const Sleep_sub = clamp(
      0.45 * Sleep_short_score +
      0.35 * SleepBalance_score +
      0.20 * SleepRegularity_score,
      0, 100
    );
    
    // Activity Pillar (15%)
    const Load_14w = data.load14 / 14;
    const r_a = Load_14w / data.load60_avg;
    const ActivityBalance_score = clamp(
      80 * Math.exp(-Math.pow(Math.log(r_a), 2) / (2 * Math.pow(0.25, 2))),
      0, 100
    );
    
    const r_py = data.metYesterday / data.load60_avg;
    const LoadScore = 100 * Math.exp(-Math.pow(Math.log(r_py), 2) / (2 * Math.pow(0.35, 2)));
    const estimatedSedHours = data.metYesterday < data.load60_avg * 0.5 ? 10 : 7;
    let SedScore = 100;
    if (estimatedSedHours <= 7) SedScore = 100;
    else if (estimatedSedHours <= 9) SedScore = 100 - 25 * (estimatedSedHours - 7) / 2;
    else if (estimatedSedHours <= 12) SedScore = 75 - 25 * (estimatedSedHours - 9) / 3;
    else if (estimatedSedHours <= 14) SedScore = 50 - 25 * (estimatedSedHours - 12) / 2;
    else SedScore = 25 - 25 * Math.min(estimatedSedHours - 14, 4) / 4;
    SedScore = clamp(SedScore, 0, 100);
    
    const PreviousDayActivity_score = clamp(Math.min(LoadScore, SedScore), 0, 100);
    const Activity_sub = clamp(
      0.65 * ActivityBalance_score +
      0.35 * PreviousDayActivity_score,
      0, 100
    );
    
    // Temperature (5%)
    const DeltaT = data.tempNight - data.tempBase;
    const d = Math.abs(DeltaT);
    let Temp_score = 0;
    if (d <= 0.10) Temp_score = 90;
    else if (d <= 0.30) Temp_score = 90 - 125 * (d - 0.10);
    else if (d <= 0.70) Temp_score = 65 - 162.5 * (d - 0.30);
    Temp_score = clamp(Temp_score, 0, 100);
    
    // Final composite
    const RawReadiness = clamp(
      0.50 * Recovery_sub +
      0.30 * Sleep_sub +
      0.15 * Activity_sub +
      0.05 * Temp_score,
      0, 100
    );
    
    // Linear calibration
    const calibration_a = 1.05;
    const calibration_b = 3;
    const finalScore = Math.round(clamp(calibration_a * RawReadiness + calibration_b, 0, 100));
    // If calculation resulted in NaN, return 0 to trigger locked state
    return (typeof finalScore === 'number' && isNaN(finalScore)) ? 0 : finalScore;
  }, [readinessData, readinessComponents.final]);

  // Check if calculated score is valid - if not, show locked state
  const isValidScore = useMemo(() => {
    return typeof readinessScoreV1_3 === 'number' && !isNaN(readinessScoreV1_3) && readinessScoreV1_3 > 0;
  }, [readinessScoreV1_3]);

  // If score is invalid, show locked state
  if (!isValidScore) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Readiness</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>Calculating readiness</Text>
          <Text style={styles.lockedSubtext}>Needs sleep & HR data</Text>
        </View>
      </View>
    );
  }

  // Find the corresponding readiness level from the map
  const readinessLevel = useMemo(() => {
    return READINESS_ADVICE_MAP.find(
      (item) => readinessScoreV1_3 >= item.scoreRange[0] && readinessScoreV1_3 <= item.scoreRange[1]
    ) || READINESS_ADVICE_MAP[0]; // Default to the lowest if no match
  }, [readinessScoreV1_3]);

  // Calculate progress percentage (0-100)
  const progressPercentage = useMemo(() => {
    return Math.min(Math.max(readinessScoreV1_3, 0), 100);
  }, [readinessScoreV1_3]);
  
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
              {readinessScoreV1_3.toFixed(0)}
            </Text>
          </View>
        </View>

        {/* Primary Label in Chip */}
        <View style={styles.statusChip}>
          <Text style={styles.statusChipText}>{readinessLevel.label}</Text>
        </View>

        {/* Secondary Label (Tone & Behavior Goal) */}
        <Text style={styles.secondaryLabel}>{readinessLevel.toneBehaviorGoal}</Text>

        {/* Short Advice */}
        <Text style={styles.shortAdvice}>{readinessLevel.shortAdvice}</Text>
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

export default ReadinessScoreCardV1_2;


