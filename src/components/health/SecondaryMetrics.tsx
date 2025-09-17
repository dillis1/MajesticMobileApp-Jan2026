import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import MetricCard from './MetricCard';

interface SecondaryMetricsProps {
  heartRate: number;
  steps: number;
  calories: number;
}

const SecondaryMetrics: React.FC<SecondaryMetricsProps> = ({ heartRate, steps, calories }) => {
  const formatNumber = (num: number): string => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'k';
    }
    return num.toString();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Activity</Text>
      
      <View style={styles.metricsGrid}>
        <MetricCard
          title="Heart Rate"
          value={heartRate.toString()}
          unit="bpm"
          icon="❤️"
          type="card"
          color="heart"
        />
        
        <MetricCard
          title="Steps"
          value={formatNumber(steps)}
          unit="steps"
          icon="👟"
          type="card"
          color="activity"
        />
        
        <MetricCard
          title="Calories"
          value={formatNumber(calories)}
          unit="kcal"
          icon="🔥"
          type="card"
          color="energy"
        />
      </View>
    </View>
  );
};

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
