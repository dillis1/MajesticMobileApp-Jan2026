import React from 'react';
import { View, StyleSheet } from 'react-native';
import { HealthMetrics } from '../../types/health';
import MainMetrics from './MainMetrics';
import SecondaryMetrics from './SecondaryMetrics';

interface MetricsGridProps {
  metrics: HealthMetrics | null;
  onStressPress?: () => void;
  onReadinessPress?: () => void;
  onSleepPress?: () => void;
  isReadinessDataLoaded?: boolean;
}

const MetricsGrid: React.FC<MetricsGridProps> = ({ metrics, onStressPress, onReadinessPress, onSleepPress, isReadinessDataLoaded = false }) => {
  // Use real data from metrics, fallback to 0 if not available
  const recovery = metrics?.recovery || 0;
  const strain = metrics?.strain || 0;
  const sleep = metrics?.sleep || 0;
  const readiness = metrics?.readiness || 0;
  const stressScore = metrics?.stressScore || 0;
  const heartRate = metrics?.heartRate || 0;
  const steps = metrics?.steps || 0;
  const calories = metrics?.calories || 0;

  return (
    <View style={styles.container}>
      <MainMetrics 
        recovery={recovery}
        strain={strain}
        sleep={sleep}
        readiness={readiness}
        stressScore={stressScore}
        onStressPress={onStressPress}
        onReadinessPress={onReadinessPress}
        onSleepPress={onSleepPress}
        isReadinessDataLoaded={isReadinessDataLoaded}
      />
      <SecondaryMetrics
        heartRate={heartRate}
        steps={steps}
        calories={calories}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default MetricsGrid;
