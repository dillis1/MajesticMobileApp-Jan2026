import React, { memo, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useMetricCalculations } from '../../hooks/useMetricCalculations';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import { TrainingLoadMetrics } from '../../types/trainingLoad';
import CircularMetric from './CircularMetric';

interface MainMetricsProps {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  stressScore?: number;
  stabilityScore?: number;
  fitnessScore?: number;
  trainingLoadMetrics?: TrainingLoadMetrics | null;
  onStressPress?: () => void;
  onReadinessPress?: () => void;
  onSleepPress?: () => void;
  onStabilityPress?: () => void;
  onTrainingLoadPress?: () => void;
  onFitnessPress?: () => void;
  isReadinessDataLoaded?: boolean;
}

const MainMetrics: React.FC<MainMetricsProps> = memo(({ recovery, strain, sleep, readiness, stressScore, stabilityScore, fitnessScore, trainingLoadMetrics, onStressPress, onReadinessPress, onSleepPress, onStabilityPress, onTrainingLoadPress, onFitnessPress, isReadinessDataLoaded = false }) => {
  const { calculations, strainProgress, sleepProgress } = useMetricCalculations({
    recovery,
    strain,
    sleep,
    readiness,
    stressScore
  });

  const handleReadinessPress = useCallback(() => {
    onReadinessPress?.();
  }, [onReadinessPress]);

  const handleSleepPress = useCallback(() => {
    onSleepPress?.();
  }, [onSleepPress]);

  const handleStressPress = useCallback(() => {
    onStressPress?.();
  }, [onStressPress]);

  const handleTrainingLoadPress = useCallback(() => {
    onTrainingLoadPress?.();
  }, [onTrainingLoadPress]);

  const handleFitnessPress = useCallback(() => {
    onFitnessPress?.();
  }, [onFitnessPress]);

  // Training load helper functions
  const getTrainingLoadColor = useCallback((ratio: number) => {
    if (ratio < 0.7) return HEALTH_COLORS.readiness.poor; // Under-training
    if (ratio <= 1.3) return HEALTH_COLORS.readiness.high; // Optimal
    if (ratio <= 1.5) return HEALTH_COLORS.readiness.medium; // Overreaching
    return HEALTH_COLORS.readiness.poor; // Overtraining
  }, []);

  const getTrainingLoadStatus = useCallback((ratio: number) => {
    if (ratio < 0.7) return 'UNDER-TRAINING';
    if (ratio <= 1.3) return 'OPTIMAL';
    if (ratio <= 1.5) return 'OVERREACHING';
    return 'OVERTRAINING';
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Today's Metrics</Text>
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
      >
        <TouchableOpacity 
          style={styles.metricContainer}
          onPress={handleReadinessPress}
          activeOpacity={0.7}
        >
          <CircularMetric
            title="Readiness"
            value={readiness.toString()}
            unit="%"
            icon="🎯"
            progress={readiness}
            color="readiness"
            size={160}
          />
          <Text style={[styles.statusText, { color: calculations.readiness.color }]}>
            {calculations.readiness.status}
          </Text>
        </TouchableOpacity>

        <View style={styles.metricContainer}>
          <CircularMetric
            title="Recovery"
            value={recovery.toString()}
            unit="%"
            icon="🔄"
            progress={recovery}
            color="recovery"
            size={160}
          />
          <Text style={[styles.statusText, { color: calculations.recovery.color }]}>
            {calculations.recovery.status}
          </Text>
        </View>

        <View style={styles.metricContainer}>
          <CircularMetric
            title="Strain"
            value={strain.toString()}
            unit="/21"
            icon="⚡"
            progress={strainProgress}
            color="strain"
            size={160}
          />
          <Text style={[styles.statusText, { color: calculations.strain.color }]}>
            {calculations.strain.status}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.metricContainer}
          onPress={handleSleepPress}
          activeOpacity={0.7}
        >
          <CircularMetric
            title="Sleep"
            value={sleep.toFixed(1)}
            unit="hrs"
            icon="😴"
            progress={sleepProgress}
            color="sleep"
            size={160}
          />
          <Text style={[styles.statusText, { color: calculations.sleep.color }]}>
            {calculations.sleep.status}
          </Text>
        </TouchableOpacity>

        {stressScore !== undefined && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleStressPress}
            activeOpacity={0.7}
          >
            <CircularMetric
              title="Stress"
              value={stressScore.toString()}
              unit="%"
              icon="🧠"
              progress={stressScore}
              color="stress"
              size={160}
            />
            <Text style={[styles.statusText, { color: calculations.stress.color }]}>
              {calculations.stress.status}
            </Text>
          </TouchableOpacity>
        )}

        {stabilityScore !== undefined && stabilityScore > 0 && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={() => {
              console.log('🔍 Stability card pressed, score:', stabilityScore);
              onStabilityPress?.();
            }}
            activeOpacity={0.7}
          >
            <CircularMetric
              title="Stability"
              value={stabilityScore.toString()}
              unit="%"
              icon="📊"
              progress={stabilityScore}
              color="stability"
              size={160}
            />
            <Text style={[styles.statusText, { color: HEALTH_COLORS.stability.stable }]}>
              Stable
            </Text>
          </TouchableOpacity>
        )}

        {trainingLoadMetrics && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleTrainingLoadPress}
            activeOpacity={0.7}
          >
            <CircularMetric
              title="Training Load"
              value={trainingLoadMetrics.loadRatio.toFixed(1)}
              unit="ratio"
              icon="💪"
              progress={Math.min(trainingLoadMetrics.loadRatio * 50, 100)}
              color="training"
              size={160}
            />
            <Text style={[styles.statusText, { color: getTrainingLoadColor(trainingLoadMetrics.loadRatio) }]}>
              {getTrainingLoadStatus(trainingLoadMetrics.loadRatio)}
            </Text>
          </TouchableOpacity>
        )}

        {fitnessScore !== undefined && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleFitnessPress}
            activeOpacity={0.7}
          >
            <CircularMetric
              title="Fitness"
              value={fitnessScore.toFixed(1)}
              unit="%"
              icon="🏃"
              progress={fitnessScore}
              color="fitness"
              size={160}
            />
            <Text style={[styles.statusText, { color: HEALTH_COLORS.fitness.good }]}>
              Good
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 24,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  scrollView: {
    height: 200,
  },
  scrollContent: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  metricContainer: {
    alignItems: 'center',
    marginHorizontal: 20,
    minWidth: 160,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

export default MainMetrics;
