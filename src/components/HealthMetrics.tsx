import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useHealthData } from '../hooks';
import { HEALTH_COLORS } from '../constants/healthConstants';
import {
  HealthHeader,
  MetricsGrid,
  ReadinessBreakdown,
  LoadingState,
  ErrorState,
  RefreshButton,
  HealthFooter,
} from './health';

interface HealthMetricsComponentProps {
  onUploadPress?: () => void;
}

const HealthMetricsComponent: React.FC<HealthMetricsComponentProps> = ({ onUploadPress }) => {
  const { metrics, readinessComponents, loading, error, refetch } = useHealthData();

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={refetch} />;
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <HealthHeader />
      <MetricsGrid metrics={metrics} />
      {readinessComponents && metrics?.readiness && (
        <ReadinessBreakdown 
          readinessComponents={readinessComponents}
          readinessScore={metrics.readiness}
        />
      )}
      <RefreshButton onPress={refetch} />
      <HealthFooter onUploadPress={onUploadPress} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
});

export default HealthMetricsComponent;
