/**
 * Training Load Card Component
 * Displays current training load metrics with visual indicators
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TrainingLoadMetrics, LoadRatioStatus } from '../../types/trainingLoad';
import { DEFAULT_TRAINING_LOAD_CONFIG } from '../../types/trainingLoad';

interface TrainingLoadCardProps {
  metrics: TrainingLoadMetrics;
}

export const TrainingLoadCard: React.FC<TrainingLoadCardProps> = ({ metrics }) => {
  const loadRatioStatus = getLoadRatioStatus(metrics.loadRatio);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Training Load</Text>
      
      {/* Load Ratio with Traffic Light */}
      <View style={styles.loadRatioContainer}>
        <View style={[styles.indicator, { backgroundColor: loadRatioStatus.color }]} />
        <View style={styles.loadRatioContent}>
          <Text style={styles.loadRatioValue}>{metrics.loadRatio.toFixed(2)}</Text>
          <Text style={styles.loadRatioLabel}>Load Ratio</Text>
          <Text style={styles.loadRatioStatus}>{loadRatioStatus.status.toUpperCase()}</Text>
        </View>
      </View>

      {/* Acute and Chronic Load */}
      <View style={styles.loadsContainer}>
        <View style={styles.loadItem}>
          <Text style={styles.loadValue}>{Math.round(metrics.acuteLoad)}</Text>
          <Text style={styles.loadLabel}>Acute Load (7d)</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.loadItem}>
          <Text style={styles.loadValue}>{Math.round(metrics.chronicLoad)}</Text>
          <Text style={styles.loadLabel}>Chronic Load (28d)</Text>
        </View>
      </View>

      {/* Status Message */}
      <View style={styles.messageContainer}>
        <Text style={styles.message}>{loadRatioStatus.message}</Text>
      </View>

      {/* Workout Summary */}
      <View style={styles.summaryContainer}>
        <Text style={styles.summaryText}>
          {metrics.totalWorkouts7d} workouts in last 7 days
        </Text>
        <Text style={styles.summaryText}>
          Last workout: {Math.round(metrics.lastWorkoutEPOC)} EPOC
        </Text>
      </View>
    </View>
  );
};

const getLoadRatioStatus = (ratio: number): LoadRatioStatus => {
  const config = DEFAULT_TRAINING_LOAD_CONFIG;

  if (ratio < config.loadRatioUnderThreshold) {
    return {
      ratio,
      status: 'under',
      color: '#3B82F6',
      message: 'Training load is low. Consider increasing activity.',
    };
  } else if (ratio >= config.loadRatioOptimalMin && ratio <= config.loadRatioOptimalMax) {
    return {
      ratio,
      status: 'optimal',
      color: '#10B981',
      message: 'Training load is optimal. Maintain current intensity.',
    };
  } else if (ratio > config.loadRatioOptimalMax && ratio <= config.loadRatioOverreachingThreshold) {
    return {
      ratio,
      status: 'overreaching',
      color: '#F59E0B',
      message: 'Training load is high. Consider recovery.',
    };
  } else {
    return {
      ratio,
      status: 'extreme',
      color: '#EF4444',
      message: 'Training load is very high. Rest and recovery needed.',
    };
  }
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 16,
  },
  loadRatioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    padding: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
  },
  indicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 16,
  },
  loadRatioContent: {
    flex: 1,
  },
  loadRatioValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1F2937',
  },
  loadRatioLabel: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  loadRatioStatus: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    marginTop: 4,
  },
  loadsContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  loadItem: {
    flex: 1,
    alignItems: 'center',
  },
  loadValue: {
    fontSize: 24,
    fontWeight: '600',
    color: '#1F2937',
  },
  loadLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
  },
  divider: {
    width: 1,
    backgroundColor: '#E5E7EB',
    marginHorizontal: 16,
  },
  messageContainer: {
    padding: 12,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    marginBottom: 16,
  },
  message: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
  },
  summaryContainer: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 12,
  },
  summaryText: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 4,
  },
});

export default TrainingLoadCard;

