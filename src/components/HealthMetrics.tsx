import React, { useState, useEffect, useCallback } from 'react';
import { ScrollView, StyleSheet, Modal, TouchableOpacity, Text, View } from 'react-native';
import { useHealthDataConsolidated } from '../hooks/useHealthDataConsolidated';
import { useTrainingLoad } from '../hooks/useTrainingLoad';
import { useHealthStability } from '../hooks/useHealthStability';
import { useFitnessData } from '../hooks/useFitnessData';
import { useMajesticAge } from '../hooks/useMajesticAge';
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
import TrainingLoadScoreDetailsScreen from './TrainingLoadScoreDetailsScreen';
import StabilityMetricScreen from './StabilityMetricScreen';
import FitnessDetailsScreen from './FitnessDetailsScreen';
import { MajesticAgeBreakdownScreen } from './MajesticAgeBreakdownScreen';

interface HealthMetricsComponentProps {
  onUploadPress?: () => void;
}

const HealthMetricsComponent: React.FC<HealthMetricsComponentProps> = ({ onUploadPress }) => {
  
  const { metrics, readinessComponents, sleepScoreComponents, stressData, readinessData, loading, error, refetch } = useHealthDataConsolidated();
  const { metrics: trainingLoadMetrics, initialize: initializeTrainingLoad, initialized: trainingLoadInitialized, forceRefresh: forceRefreshTrainingLoad, refresh: refreshTrainingLoad } = useTrainingLoad();
  const { 
    stabilityState, 
    stabilityScore, 
    stabilityBand, 
    stabilityStatus, 
    isProvisional, 
    validNights30d, 
    validNights90d, 
    missingNights, 
    trend30d, 
    trend90d, 
    instabilityScores, 
    instabilityIndex, 
    ewmaInstability, 
    loading: stabilityLoading, 
    error: stabilityError, 
    refreshStabilityData 
  } = useHealthStability();
  
  const {
    fitnessData,
    fitnessScore,
    fitnessBand,
    fitnessStatus,
    vo2MaxValue,
    loading: fitnessLoading,
    error: fitnessError,
    isProvisional: fitnessIsProvisional,
    isRealData: fitnessIsRealData,
    refreshFitnessData
  } = useFitnessData();
  
  const {
    majesticAge,
    chronologicalAge,
    paceOfAging,
    bai,
    validNights,
    loading: majesticAgeLoading,
    error: majesticAgeError,
    statusMessage: majesticAgeStatusMessage,
    dataQuality: majesticAgeDataQuality,
    majesticAgeData,
    calculateMajesticAge,
    refresh: refreshMajesticAge
  } = useMajesticAge();
  
  // Create enhanced metrics with stability and fitness scores
  const enhancedMetrics = metrics ? {
    ...metrics,
    stabilityScore: stabilityScore || 0,
    fitnessScore: fitnessScore, // Don't convert undefined to 0
  } : null;
  
  // Create stability components object for the modal
  const stabilityComponents = stabilityState.components;
  
  // Debug logging
  console.log('🔍 Stability Debug:', {
    hasStabilityComponents: !!stabilityComponents,
    stabilityScore: stabilityScore,
    enhancedMetricsStabilityScore: enhancedMetrics?.stabilityScore,
    showStabilityDetails,
    stabilityStateLoading: stabilityLoading,
    stabilityStateError: stabilityError,
  });
  const [showProfile, setShowProfile] = useState(false);
  const [showStressDetails, setShowStressDetails] = useState(false);
  const [showReadinessDetails, setShowReadinessDetails] = useState(false);
  const [showSleepDetails, setShowSleepDetails] = useState(false);
  const [showStabilityDetails, setShowStabilityDetails] = useState(false);
  const [showTrainingLoadDetails, setShowTrainingLoadDetails] = useState(false);
  const [showFitnessDetails, setShowFitnessDetails] = useState(false);
  const [showMajesticAgeDetails, setShowMajesticAgeDetails] = useState(false);
  const [testMajesticAge, setTestMajesticAge] = useState(false);
  
  // Check if readiness sample data is loaded
  const readinessState = sampleDataService.getReadinessState();
  const isReadinessDataLoaded = readinessState.isReadinessLoaded;

  // Initialize training load when component mounts
  useEffect(() => {
    if (!trainingLoadInitialized) {
      initializeTrainingLoad({
        age: 30, // Default age, could be made dynamic
        sex: 'male', // Default sex, could be made dynamic
      });
    }
  }, [trainingLoadInitialized, initializeTrainingLoad]);

  // Combined refresh function that refreshes health data, training load, stability, and fitness data
  const handleRefresh = useCallback(async () => {
    try {
      // Refresh all data sources in parallel
      await Promise.all([
        refetch(),
        trainingLoadInitialized ? refreshTrainingLoad() : Promise.resolve(),
        refreshStabilityData(),
        refreshFitnessData()
      ]);
    } catch (error) {
      console.error('Error refreshing health data:', error);
    }
  }, [refetch, refreshTrainingLoad, trainingLoadInitialized, refreshStabilityData, refreshFitnessData]);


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
          metrics={enhancedMetrics} 
          trainingLoadMetrics={trainingLoadMetrics}
          majesticAge={majesticAge}
          chronologicalAge={chronologicalAge}
          onStressPress={() => setShowStressDetails(true)}
          onReadinessPress={() => setShowReadinessDetails(true)}
          onSleepPress={() => setShowSleepDetails(true)}
          onStabilityPress={() => {
            console.log('🔍 Setting showStabilityDetails to true');
            setShowStabilityDetails(true);
          }}
          onTrainingLoadPress={() => setShowTrainingLoadDetails(true)}
          onFitnessPress={() => setShowFitnessDetails(true)}
          onMajesticAgePress={async () => {
            if (majesticAge === null || chronologicalAge === null) {
              // Calculate Majestic Age if not already calculated
              try {
                await calculateMajesticAge(35, 'male'); // Test with sample data
              } catch (error) {
                console.error('Failed to calculate Majestic Age:', error);
              }
            } else {
              // Show breakdown screen if already calculated
              setShowMajesticAgeDetails(true);
            }
          }}
          isReadinessDataLoaded={isReadinessDataLoaded}
        />
        {readinessComponents && metrics?.readiness && (
          <ReadinessBreakdown 
            readinessComponents={readinessComponents}
            readinessScore={metrics.readiness}
          />
        )}
        
        <RefreshButton onPress={handleRefresh} />
        
        {/* Test Majestic Age Button */}
        {!majesticAge && !majesticAgeLoading && (
          <View style={styles.testButtonContainer}>
            <TouchableOpacity 
              style={styles.testButton}
              onPress={async () => {
                setTestMajesticAge(true);
                try {
                  await calculateMajesticAge(35, 'male'); // Test with sample data
                } catch (error) {
                  console.error('Failed to calculate Majestic Age:', error);
                } finally {
                  setTestMajesticAge(false);
                }
              }}
            >
              <Text style={styles.testButtonText}>
                {testMajesticAge ? 'Calculating...' : 'Test Majestic Age (35, Male)'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
        
        <HealthFooter onUploadPress={onUploadPress} />
      </ScrollView>

      <Modal
        visible={showProfile}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <ProfileScreen 
          onClose={() => setShowProfile(false)} 
          onTrainingLoadStateChange={forceRefreshTrainingLoad}
        />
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

      {trainingLoadMetrics && (
        <TrainingLoadScoreDetailsScreen
          trainingLoadMetrics={trainingLoadMetrics}
          visible={showTrainingLoadDetails}
          onClose={() => setShowTrainingLoadDetails(false)}
        />
      )}

      {stabilityComponents && (
        <StabilityMetricScreen
          stabilityComponents={stabilityComponents}
          visible={showStabilityDetails}
          onClose={() => setShowStabilityDetails(false)}
        />
      )}

      {fitnessData && (
        <FitnessDetailsScreen
          fitnessData={fitnessData}
          visible={showFitnessDetails}
          onClose={() => setShowFitnessDetails(false)}
          isRealData={fitnessIsRealData}
        />
      )}

      {majesticAge !== null && chronologicalAge !== null && (
        <Modal
          visible={showMajesticAgeDetails}
          animationType="slide"
          presentationStyle="pageSheet"
        >
          <MajesticAgeBreakdownScreen
            chronologicalAge={chronologicalAge}
            sex="male" // TODO: Get from user profile
            onBack={() => setShowMajesticAgeDetails(false)}
            majesticAgeData={majesticAgeData}
          />
        </Modal>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  testButtonContainer: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
  },
  testButton: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 200,
    alignItems: 'center',
  },
  testButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default HealthMetricsComponent;
