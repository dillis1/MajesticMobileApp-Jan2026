import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { TrainingLoadMetrics } from '../types/trainingLoad';

interface TrainingLoadScoreCardProps {
  trainingLoadMetrics: TrainingLoadMetrics | null;
  onPress?: () => void;
  locked?: boolean;
}

// Training Load Level Mapping and Advice
interface TrainingLoadLevelInfo {
  label: string;
  cue: string;
  advice: string;
}

const getTrainingLoadLevel = (loadRatio: number): TrainingLoadLevelInfo => {
  if (loadRatio < 0.70) {
    return {
      label: 'Under-training',
      cue: 'Below recent norm — ideal for light recovery.',
      advice: 'Active recovery week — maintain mobility and hydration.',
    };
  } else if (loadRatio <= 1.30) {
    return {
      label: 'Optimal Load',
      cue: 'Effort and recovery are in sync — ideal adaptation zone.',
      advice: 'Keep your rhythm steady; this is your ideal training window.',
    };
  } else if (loadRatio <= 1.60) {
    return {
      label: 'Elevated Load',
      cue: 'Training harder than usual — support with rest and nutrition.',
      advice: 'Prioritize sleep and fueling to recover fully.',
    };
  } else {
    return {
      label: 'Overreaching',
      cue: 'Body strain rising — plan lighter days to reset.',
      advice: 'High strain detected — schedule a rest day soon.',
    };
  }
};

// Calculate Training Load Score (0-100) from loadRatio - used for display
const calculateTrainingLoadScore = (loadRatio: number): number => {
  if (loadRatio < 0.70) {
    // Under-training: score decreases as ratio decreases
    return Math.max(20, Math.min(60, 20 + (loadRatio / 0.70) * 40));
  } else if (loadRatio <= 1.30) {
    // Optimal zone: score peaks here (70-100)
    const optimalRange = 1.30 - 0.70; // 0.60
    const position = (loadRatio - 0.70) / optimalRange; // 0-1 within optimal zone
    return 70 + position * 30; // 70-100
  } else if (loadRatio <= 1.60) {
    // Elevated: score decreases (50-70)
    const elevatedRange = 1.60 - 1.30; // 0.30
    const position = (loadRatio - 1.30) / elevatedRange; // 0-1 within elevated zone
    return 70 - position * 20; // 70-50
  } else {
    // Overreaching: score decreases further (20-50)
    const overreachingRange = 2.0 - 1.60; // 0.40 (assuming max ratio of 2.0)
    const position = Math.min(1, (loadRatio - 1.60) / overreachingRange);
    return 50 - position * 30; // 50-20
  }
};

// Calculate Training Load Ring Fill (0-100) from loadRatio - used for ring visualization
// Piecewise linear function peaking at 1.3 (optimal ratio)
export const calculateTrainingLoadRingFill = (ratio: number): number => {
  if (ratio <= 0.5) return 40;
  if (ratio <= 0.7) return 40 + (ratio - 0.5) * 125;      // 40→65
  if (ratio <= 1.0) return 65 + (ratio - 0.7) * 66.67;    // 65→85
  if (ratio <= 1.3) return 85 + (ratio - 1.0) * 50;       // 85→100
  if (ratio <= 1.6) return 100 - (ratio - 1.3) * 50;      // 100→85
  if (ratio <= 2.0) return 85 - (ratio - 1.6) * 37.5;     // 85→70
  return Math.max(50, 70 - (ratio - 2.0) * 10);           // 70→50 floor
};

const TrainingLoadScoreCard: React.FC<TrainingLoadScoreCardProps> = memo(({
  trainingLoadMetrics,
  onPress,
  locked = false,
}) => {
  // Locked state - show placeholder
  if (locked || !trainingLoadMetrics) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Training Load</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>No workout data</Text>
          <Text style={styles.lockedSubtext}>Sync workouts from Apple Watch</Text>
        </View>
      </View>
    );
  }
  
  const { loadRatio, acuteLoad, chronicLoad } = trainingLoadMetrics;

  // Check for empty state (no qualifying workouts)
  const isEmpty = acuteLoad === 0 && chronicLoad === 0;

  // Calculate training load score (0-100) for display
  const trainingLoadScore = useMemo(() => {
    if (isEmpty) return 0;
    return calculateTrainingLoadScore(loadRatio);
  }, [loadRatio, isEmpty]);

  // Calculate ring fill percentage (0-100) for visualization
  const ringFillPercent = useMemo(() => {
    if (isEmpty) return 0;
    return calculateTrainingLoadRingFill(loadRatio);
  }, [loadRatio, isEmpty]);

  // Get level info
  const loadLevel = useMemo(() => {
    return getTrainingLoadLevel(loadRatio);
  }, [loadRatio]);

  // Calculate trend vs 4-week average (using chronicLoad as proxy)
  const trend = useMemo(() => {
    if (isEmpty) return '--';
    // For now, we'll use a simple comparison. In a full implementation,
    // this would compare against a 4-week average
    const avgLoad = chronicLoad; // This is already a 28-day EWMA
    const currentLoad = acuteLoad;
    if (currentLoad > avgLoad * 1.05) return '↑';
    if (currentLoad < avgLoad * 0.95) return '↓';
    return '→';
  }, [acuteLoad, chronicLoad, isEmpty]);

  // SVG progress ring constants
  const RING_SIZE = 180;
  const STROKE_WIDTH = 12;
  const radius = (RING_SIZE - STROKE_WIDTH) / 2; // 84
  const centerX = RING_SIZE / 2; // 90
  const centerY = RING_SIZE / 2; // 90
  const circumference = 2 * Math.PI * radius;
  
  // Calculate stroke dash offset for progress (starts from top, goes clockwise)
  const strokeDashoffset = useMemo(() => {
    return circumference - (ringFillPercent / 100) * circumference;
  }, [ringFillPercent, circumference]);

  // Calculate EPOC total (sum of acute load represents recent EPOC)
  const epocTotal = Math.round(acuteLoad);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title */}
        <View style={styles.header}>
          <Text style={styles.title}>TRAINING LOAD</Text>
        </View>

        {/* Circular Progress Ring with Training Load Score */}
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
            {/* Progress arc - white, showing percentage (hidden when empty) */}
            {!isEmpty && ringFillPercent > 0 && (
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
              {isEmpty ? '-' : Math.round(ringFillPercent)}
            </Text>
          </View>
        </View>

        {/* Load State Label - show empty state message OR chip when data exists */}
        {isEmpty ? (
          <Text style={styles.emptyLabel}>Ready when you are</Text>
        ) : (
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>{loadLevel.label}</Text>
          </View>
        )}
        
        {/* Cue - show empty state subtitle when no data */}
        <Text style={styles.secondaryLabel}>
          {isEmpty 
            ? 'Training Load appears after a moderate-intensity or higher workout.' 
            : loadLevel.cue}
        </Text>
        
        {/* Advice - hide when empty */}
        {!isEmpty && <Text style={styles.shortAdvice}>{loadLevel.advice}</Text>}

        {/* Bottom Metrics: EPOC total, Load ratio, Trend */}
        <View style={styles.bottomMetrics}>
          <View style={styles.metricItem}>
            <Text style={styles.metricValue}>{isEmpty ? '-' : epocTotal}</Text>
            <Text style={styles.metricLabel}>EPOC Total</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricValue}>{isEmpty ? '-' : loadRatio.toFixed(2)}</Text>
            <Text style={styles.metricLabel}>Load Ratio</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricValue}>{isEmpty ? '-' : trend}</Text>
            <Text style={styles.metricLabel}>Trend</Text>
          </View>
        </View>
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
  emptyLabel: {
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
    textAlign: 'center',
  },
  shortAdvice: {
    fontSize: 13,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  bottomMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    width: '100%',
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: HEALTH_COLORS.circular.background,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: HEALTH_COLORS.circular.background,
    marginHorizontal: 8,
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

export default TrainingLoadScoreCard;

