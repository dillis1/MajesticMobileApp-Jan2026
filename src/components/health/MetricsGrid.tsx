import React from 'react';
import { View, StyleSheet } from 'react-native';
import { HealthMetrics } from '../../types/health';
import MainMetrics from './MainMetrics';
import SecondaryMetrics from './SecondaryMetrics';

interface MetricsGridProps {
  metrics: HealthMetrics | null;
}

const MetricsGrid: React.FC<MetricsGridProps> = ({ metrics }) => {
  // Generate sample data for demonstration
  const getSampleData = (key: string): number => {
    if (metrics?.[key as keyof HealthMetrics]) {
      return metrics[key as keyof HealthMetrics] || 0;
    }
    
    // Sample data for Whoop-style metrics
    switch (key) {
      case 'recovery': return Math.floor(Math.random() * 100);
      case 'strain': return Math.floor(Math.random() * 21);
      case 'sleep': return 7.5 + Math.random() * 2;
      case 'heartRate': return 65 + Math.floor(Math.random() * 30);
      case 'steps': return 8000 + Math.floor(Math.random() * 5000);
      case 'calories': return 2000 + Math.floor(Math.random() * 500);
      default: return 0;
    }
  };

  const recovery = getSampleData('recovery');
  const strain = getSampleData('strain');
  const sleep = getSampleData('sleep');
  const readiness = getSampleData('readiness');
  const heartRate = getSampleData('heartRate');
  const steps = getSampleData('steps');
  const calories = getSampleData('calories');

  return (
    <View style={styles.container}>
      <MainMetrics 
        recovery={recovery}
        strain={strain}
        sleep={sleep}
        readiness={readiness}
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
