import React, { useState } from 'react';
import { ScrollView, StyleSheet, Modal } from 'react-native';
import { useHealthData } from '../hooks';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { sampleDataService } from '../services/SampleDataService';
import {
  HealthHeader,
  MetricsGrid,
  ReadinessBreakdown,
  LoadingState,
  ErrorState,
  RefreshButton,
  HealthFooter,
} from './health';
import ProfileScreen from './ProfileScreen';
import StressScoreDetailsScreen from './StressScoreDetailsScreen';
import ReadinessScoreDetailsScreen from './ReadinessScoreDetailsScreen';
import SleepScoreDetailsScreen from './SleepScoreDetailsScreen';

interface HealthMetricsComponentProps {
  onUploadPress?: () => void;
}

const HealthMetricsComponent: React.FC<HealthMetricsComponentProps> = ({ onUploadPress }) => {
  
  const { metrics, readinessComponents, sleepScoreComponents, stressData, readinessData, loading, error, refetch } = useHealthData();
  const [showProfile, setShowProfile] = useState(false);
  const [showStressDetails, setShowStressDetails] = useState(false);
  const [showReadinessDetails, setShowReadinessDetails] = useState(false);
  const [showSleepDetails, setShowSleepDetails] = useState(false);
  
  // Check if readiness sample data is loaded
  const readinessState = sampleDataService.getReadinessState();
  const isReadinessDataLoaded = readinessState.isReadinessLoaded;

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={refetch} />;
  }

  return (
    <>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <HealthHeader onProfilePress={() => setShowProfile(true)} />
        <MetricsGrid 
          metrics={metrics} 
          onStressPress={() => setShowStressDetails(true)}
          onReadinessPress={() => setShowReadinessDetails(true)}
          onSleepPress={() => setShowSleepDetails(true)}
          isReadinessDataLoaded={isReadinessDataLoaded}
        />
        {readinessComponents && metrics?.readiness && (
          <ReadinessBreakdown 
            readinessComponents={readinessComponents}
            readinessScore={metrics.readiness}
          />
        )}
        <RefreshButton onPress={refetch} />
        <HealthFooter onUploadPress={onUploadPress} />
      </ScrollView>

      <Modal
        visible={showProfile}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <ProfileScreen onClose={() => setShowProfile(false)} />
      </Modal>

      {stressData && (
        <StressScoreDetailsScreen
          stressData={stressData}
          visible={showStressDetails}
          onClose={() => setShowStressDetails(false)}
        />
      )}

      {isReadinessDataLoaded && readinessData && readinessComponents && (
        <ReadinessScoreDetailsScreen
          readinessData={readinessData}
          readinessComponents={readinessComponents}
          visible={showReadinessDetails}
          onClose={() => setShowReadinessDetails(false)}
        />
      )}

      {sleepScoreComponents && (
        <SleepScoreDetailsScreen
          sleepScoreComponents={sleepScoreComponents}
          visible={showSleepDetails}
          onClose={() => setShowSleepDetails(false)}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
});

export default HealthMetricsComponent;
