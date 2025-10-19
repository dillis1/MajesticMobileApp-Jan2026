import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { FitnessBand, FitnessStatus } from '../types/health';

interface FitnessCardProps {
  fitnessScore: number;
  fitnessBand: FitnessBand;
  fitnessStatus: FitnessStatus;
  vo2MaxValue: number;
  isProvisional: boolean;
  isRealData: boolean;
  onPress?: () => void;
}

const FitnessCard: React.FC<FitnessCardProps> = memo(({
  fitnessScore,
  fitnessBand,
  fitnessStatus,
  vo2MaxValue,
  isProvisional,
  isRealData,
  onPress,
}) => {
  const statusColor = useMemo(() => {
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

  const statusMessage = useMemo(() => {
    switch (fitnessStatus) {
      case 'collecting':
        return 'Collecting Data';
      case 'provisional':
        return 'Provisional Score';
      case 'stable':
        return 'Stable Score';
      case 'frozen_due_to_gap':
        return 'Score Frozen';
      default:
        return 'Collecting Data';
    }
  }, [fitnessStatus]);

  const bandMessage = useMemo(() => {
    switch (fitnessBand) {
      case 'Low':
        return 'Build aerobic base.';
      case 'Fair':
        return 'Developing endurance — keep consistent.';
      case 'Good':
        return 'Solid fitness foundation.';
      case 'Excellent':
        return 'Strong cardiovascular health.';
      default:
        return 'Build aerobic base.';
    }
  }, [fitnessBand]);

  const CardContent = () => (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Fitness</Text>
        <Text style={styles.subtitle}>Your aerobic capacity and endurance potential</Text>
      </View>

      {/* Main Score Display */}
      <View style={styles.scoreContainer}>
        <View style={styles.circularScore}>
          {/* Background circle */}
          <View style={styles.circleBackground} />
          
          {/* Progress indicator */}
          <View style={[styles.progressIndicator, { 
            borderColor: statusColor,
            borderWidth: fitnessScore > 0 ? 4 : 0,
          }]} />
          
          {/* Content overlay */}
          <View style={styles.scoreContent}>
            <Text style={styles.icon}>🏃</Text>
            <Text style={styles.scoreValue}>{Math.round(fitnessScore)}</Text>
            <Text style={styles.scoreUnit}>%</Text>
          </View>
        </View>

        {/* Band and Status */}
        <View style={styles.bandContainer}>
          <View style={[styles.bandBadge, { backgroundColor: statusColor }]}>
            <Text style={styles.bandText}>{fitnessBand}</Text>
          </View>
          <Text style={styles.bandMessage}>{bandMessage}</Text>
        </View>
      </View>

      {/* Status and Data Info */}
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Text style={[styles.statusText, { color: isProvisional ? HEALTH_COLORS.warning : HEALTH_COLORS.success }]}>
            {statusMessage}
          </Text>
          {!isRealData && (
            <Text style={styles.sampleDataText}>Sample Data</Text>
          )}
        </View>
        
        {vo2MaxValue > 0 && (
          <Text style={styles.vo2MaxText}>
            VO₂ max: {vo2MaxValue.toFixed(1)} ml/kg/min
          </Text>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} style={styles.touchable}>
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
    padding: 20,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  touchable: {
    borderRadius: 16,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  circularScore: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  circleBackground: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 8,
    borderColor: HEALTH_COLORS.circular.background,
  },
  progressIndicator: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
  },
  scoreContent: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  icon: {
    fontSize: 20,
    marginBottom: 4,
  },
  scoreValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 2,
  },
  scoreUnit: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  bandContainer: {
    alignItems: 'center',
  },
  bandBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 8,
  },
  bandText: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  bandMessage: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  statusContainer: {
    borderTopWidth: 1,
    borderTopColor: HEALTH_COLORS.cardBorder,
    paddingTop: 16,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  sampleDataText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    fontStyle: 'italic',
  },
  vo2MaxText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
});

export default FitnessCard;
