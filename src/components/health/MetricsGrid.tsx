import React, { memo, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { HealthMetrics } from '../../types/health';
import { TrainingLoadMetrics } from '../../types/trainingLoad';
import { getSafeMetricValue } from '../../types/healthValidators';
import MainMetrics from './MainMetrics';
import SecondaryMetrics from './SecondaryMetrics';

interface MetricsGridProps {
  metrics: HealthMetrics | null;
  trainingLoadMetrics?: TrainingLoadMetrics | null;
  majesticAge?: number | null;
  chronologicalAge?: number | null;
  onStressPress?: () => void;
  onReadinessPress?: () => void;
  onSleepPress?: () => void;
  onStabilityPress?: () => void;
  onTrainingLoadPress?: () => void;
  onFitnessPress?: () => void;
  onMajesticAgePress?: () => void;
  isReadinessDataLoaded?: boolean;
}

const MetricsGrid: React.FC<MetricsGridProps> = memo(({ metrics, trainingLoadMetrics, majesticAge, chronologicalAge, onStressPress, onReadinessPress, onSleepPress, onStabilityPress, onTrainingLoadPress, onFitnessPress, onMajesticAgePress, isReadinessDataLoaded = false }) => {
  // Memoize metric values with type-safe validation
  const metricValues = useMemo(() => ({
    recovery: getSafeMetricValue(metrics, 'recovery', 0),
    strain: getSafeMetricValue(metrics, 'strain', 0),
    sleep: getSafeMetricValue(metrics, 'sleep', 0),
    readiness: getSafeMetricValue(metrics, 'readiness', 0),
    stressScore: getSafeMetricValue(metrics, 'stressScore', 0),
    stabilityScore: getSafeMetricValue(metrics, 'stabilityScore', 0),
    fitnessScore: getSafeMetricValue(metrics, 'fitnessScore', undefined),
    heartRate: getSafeMetricValue(metrics, 'heartRate', 0),
    steps: getSafeMetricValue(metrics, 'steps', 0),
    calories: getSafeMetricValue(metrics, 'calories', 0),
  }), [metrics]);

  const { recovery, strain, sleep, readiness, stressScore, stabilityScore, fitnessScore, heartRate, steps, calories } = metricValues;

  return (
    <View style={styles.container}>
      <MainMetrics 
        recovery={recovery}
        strain={strain}
        sleep={sleep}
        readiness={readiness}
        stressScore={stressScore}
        stabilityScore={stabilityScore}
        fitnessScore={fitnessScore}
        trainingLoadMetrics={trainingLoadMetrics}
        majesticAge={majesticAge}
        chronologicalAge={chronologicalAge}
        onStressPress={onStressPress}
        onReadinessPress={onReadinessPress}
        onSleepPress={onSleepPress}
        onStabilityPress={onStabilityPress}
        onTrainingLoadPress={onTrainingLoadPress}
        onFitnessPress={onFitnessPress}
        onMajesticAgePress={onMajesticAgePress}
        isReadinessDataLoaded={isReadinessDataLoaded}
      />
      <SecondaryMetrics
        heartRate={heartRate}
        steps={steps}
        calories={calories}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default MetricsGrid;
