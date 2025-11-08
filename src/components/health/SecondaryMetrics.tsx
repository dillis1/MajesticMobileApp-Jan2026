import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import { MetricCalculationService } from '../../services/MetricCalculationService';
import MetricCard from './MetricCard';
import SFIcon from '../ui/SFIcon';

interface SecondaryMetricsProps {
  heartRate: number;
  steps: number;
  calories: number;
}

const SecondaryMetrics: React.FC<SecondaryMetricsProps> = memo(({ heartRate, steps, calories }) => {

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Activity</Text>
      
      <View style={styles.metricsGrid}>
        <MetricCard
          title="Heart Rate"
          value={heartRate.toString()}
          unit="bpm"
          icon="heart.fill"
          type="card"
          color="heart"
        />
        
        <MetricCard
          title="Steps"
          value={MetricCalculationService.formatLargeNumber(steps)}
          unit="steps"
          icon="shoe.fill"
          type="card"
          color="activity"
        />
        
        <MetricCard
          title="Calories"
          value={MetricCalculationService.formatLargeNumber(calories)}
          unit="kcal"
          icon="flame.fill"
          type="card"
          color="energy"
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    textAlign: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});

export default SecondaryMetrics;
