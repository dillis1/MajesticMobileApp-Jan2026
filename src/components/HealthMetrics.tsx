import React, { useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { ScrollView, StyleSheet, Modal, TouchableOpacity, Text, View, Animated, Alert } from 'react-native';
import { useHealthDataConsolidated } from '../hooks/useHealthDataConsolidated';
import { useTrainingLoad } from '../hooks/useTrainingLoad';
import { useHealthStability } from '../hooks/useHealthStability';
import { useFitnessData } from '../hooks/useFitnessData';
import { useMajesticAge } from '../hooks/useMajesticAge';
import { useUserProfile } from '../hooks/useUserProfile';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { sampleDataService } from '../services/SampleDataService';
import {
  HealthHeader,
  MetricsGrid,
  LoadingState,
  ErrorState,
  RefreshButton,
  HealthFooter,
} from './health';
import MainMetrics from './health/MainMetrics';
import SecondaryMetrics from './health/SecondaryMetrics';
import ProfileScreen from './ProfileScreen';
import StressScoreDetailsScreen from './StressScoreDetailsScreen';
import ReadinessScoreDetailsScreen from './ReadinessScoreDetailsScreen';
import SleepScoreDetailsScreen from './SleepScoreDetailsScreen';
import TrainingLoadScoreDetailsScreen from './TrainingLoadScoreDetailsScreen';
import StabilityScoreDetailsScreen from './StabilityScoreDetailsScreen';
import FitnessDetailsScreen from './FitnessDetailsScreen';
import { MajesticAgeBreakdownScreen } from './MajesticAgeBreakdownScreen';
import SleepScoreCard from './SleepScoreCard';
import ReadinessScoreCard from './ReadinessScoreCard';
import FitnessScoreCard from './FitnessScoreCard';
import TrainingLoadScoreCard from './TrainingLoadScoreCard';
import StressScoreCard from './StressScoreCard';
import StrainScoreCard from './StrainScoreCard';
import StabilityScoreCard from './StabilityScoreCard';
import MajesticAgeScoreCard from './MajesticAgeScoreCard';

interface HealthMetricsComponentProps {
  onUploadPress?: () => void;
}

let reportedRawTextMessage: string | null = null;

const reportRawText = (message: string) => {
  if (!__DEV__) {
    return;
  }
  if (reportedRawTextMessage === message) {
    return;
  }
  reportedRawTextMessage = message;
  setTimeout(() => {
    reportedRawTextMessage = null;
    throw new Error(message);
  }, 0);
};

const logRawTextNodes = (children: ReactNode, path: string) => {
  React.Children.forEach(children, (child, index) => {
    const typeOfChild = typeof child;
    if (typeOfChild === 'string' || typeOfChild === 'number') {
      const text = String(child);
      if (text.trim().length > 0) {
        const message = `[raw-text] ${path}[${index}] -> "${text}"`;
        reportRawText(message);
      }
    } else if (React.isValidElement(child) && child.props) {
      const childType =
        typeof child.type === 'string'
          ? child.type
          : child.type?.displayName || child.type?.name || 'Anonymous';
      if (child.props.children) {
        logRawTextNodes(child.props.children, `${path}/${childType}`);
      }
    }
  });
};

const DebugRawTextGuard: React.FC<{ label: string; children: ReactNode }> = ({ label, children }) => {
  if (__DEV__) {
    logRawTextNodes(children, label);
  }
  return <>{children}</>;
};

const HealthMetricsComponent: React.FC<HealthMetricsComponentProps> = ({ onUploadPress }) => {
  
  const { 
    metrics, 
    readinessComponents, 
    sleepScoreComponents, 
    stressData, 
    readinessData, 
    loading, 
    error, 
    refetch,
    requestPermissions,
    permissionState,
  } = useHealthDataConsolidated();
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
  
  const { chronologicalAge: profileAge, sex: profileSex, loading: profileLoading } = useUserProfile();
  
  // Create enhanced metrics with stability and fitness scores
  const enhancedMetrics = metrics ? {
    ...metrics,
    stabilityScore: stabilityScore || 0,
    fitnessScore: fitnessScore, // Don't convert undefined to 0
  } : null;
  
  // Create stability components object for the modal
  // Attach data property so screens can access windowStats30d, personalBaselines, etc.
  const stabilityComponents = stabilityState.components ? {
    ...stabilityState.components,
    data: stabilityState.data,
  } : null;
  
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
  const scrollY = useRef(new Animated.Value(0)).current;
  
  // Check if readiness sample data is loaded
  const readinessState = sampleDataService.getReadinessState();
  const isReadinessDataLoaded = readinessState.isReadinessLoaded;
  const isReadinessRealData = !isReadinessDataLoaded;
  
  // Sleep metrics are considered real when HealthKit returned a non-zero duration
  const isSleepScoreRealData = Boolean(metrics?.sleepDuration && metrics.sleepDuration > 0);

  // Initialize training load when component mounts
  useEffect(() => {
    if (!trainingLoadInitialized) {
      initializeTrainingLoad({
        age: 30, // Default age, could be made dynamic
        sex: 'male', // Default sex, could be made dynamic
      });
    }
  }, [trainingLoadInitialized, initializeTrainingLoad]);

  // Auto-calculate Majestic Age on mount if not already calculated and profile is available
  useEffect(() => {
    // Only auto-calculate if we don't have majesticAgeData yet and profile is loaded
    if (!majesticAgeData && !majesticAgeLoading && !profileLoading && profileAge && profileSex) {
      console.log('🔄 Auto-calculating Majestic Age with profile data:', { age: profileAge, sex: profileSex });
      calculateMajesticAge(profileAge, profileSex).catch((error) => {
        console.error('Failed to auto-calculate Majestic Age:', error);
      });
    }
  }, [majesticAgeData, majesticAgeLoading, profileLoading, profileAge, profileSex, calculateMajesticAge]);

  // Derived booleans to avoid accidentally rendering raw numbers as children
  const shouldShowFitnessCard =
    typeof fitnessScore === 'number' && fitnessScore > 0 && Boolean(fitnessBand);
  const shouldShowStrainCard =
    typeof metrics?.strain === 'number' && metrics.strain > 0;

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
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
        scrollEventThrottle={16}
      >
        <DebugRawTextGuard label="HealthMetrics.ScrollView">
          <View>
            <HealthHeader onProfilePress={() => setShowProfile(true)} />
            <View style={styles.stickyMainMetrics}>
              <MainMetrics 
                recovery={enhancedMetrics?.recovery || 0}
                strain={enhancedMetrics?.strain || 0}
                sleep={enhancedMetrics?.sleep || 0}
                readiness={enhancedMetrics?.readiness || 0}
                stressScore={enhancedMetrics?.stressScore}
                stabilityScore={enhancedMetrics?.stabilityScore}
                fitnessScore={enhancedMetrics?.fitnessScore}
                trainingLoadMetrics={trainingLoadMetrics}
                majesticAge={majesticAge}
                chronologicalAge={chronologicalAge || profileAge || null}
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
                    if (profileAge && profileSex) {
                      try {
                        await calculateMajesticAge(profileAge, profileSex);
                      } catch (error) {
                        console.error('Failed to calculate Majestic Age:', error);
                      }
                    } else {
                      // Show alert if profile is not set
                      Alert.alert(
                        'Profile Required',
                        'Please set your age and sex in the Profile screen to calculate Majestic Age.'
                      );
                    }
                  } else {
                    // Show breakdown screen if already calculated
                    setShowMajesticAgeDetails(true);
                  }
                }}
                isReadinessDataLoaded={isReadinessDataLoaded}
                scrollY={scrollY}
              />
            </View>
            {enhancedMetrics && (
              <SecondaryMetrics
                heartRate={enhancedMetrics.heartRate || 0}
                steps={enhancedMetrics.steps || 0}
                calories={enhancedMetrics.calories || 0}
              />
            )}
          
          {/* Rank 1: Sleep / Recharge */}
            {sleepScoreComponents && (
              <View style={styles.cardContainer}>
                <SleepScoreCard 
                  sleepScoreComponents={sleepScoreComponents}
                  isRealData={isSleepScoreRealData}
                  sleepMetrics={metrics}
                  onPress={() => setShowSleepDetails(true)}
                />
              </View>
            )}
          
          {/* Rank 2: Readiness / Recovery Capacity */}
            {readinessComponents && (
              <View style={styles.cardContainer}>
                <ReadinessScoreCard 
                  readinessComponents={readinessComponents}
                  isRealData={isReadinessRealData}
                  onPress={() => setShowReadinessDetails(true)}
                />
              </View>
            )}
          
          {/* Rank 3: Stress */}
            {stressData && stressData.stressScore !== undefined && (
              <View style={styles.cardContainer}>
                <StressScoreCard 
                  stressScore={stressData.stressScore}
                  isRealData={stressData.isRealData}
                  onPress={() => setShowStressDetails(true)}
                />
              </View>
            )}
          
          {/* Health Stability Monitor - after Stress */}
            {enhancedMetrics && (
              <View style={styles.cardContainer}>
                <StabilityScoreCard 
                  stabilityScore={enhancedMetrics.stabilityScore || 0}
                  stabilityBand={stabilityBand || 'Unknown'}
                  isRealData={true}
                  onPress={() => {
                    console.log('🔍 Setting showStabilityDetails to true');
                    setShowStabilityDetails(true);
                  }}
                />
              </View>
            )}
          
          {/* Rank 5: Fitness */}
            {shouldShowFitnessCard ? (
              <View style={styles.cardContainer}>
                <FitnessScoreCard 
                  fitnessScore={fitnessScore as number}
                  fitnessBand={fitnessBand!}
                  vo2Max={vo2MaxValue}
                  isRealData={fitnessIsRealData}
                  onPress={() => setShowFitnessDetails(true)}
                />
              </View>
            ) : null}
          
          {/* Rank 6: Majestic Age / Pace of Aging */}
            {majesticAge !== null && (chronologicalAge || profileAge) && (
              <View style={styles.cardContainer}>
                <MajesticAgeScoreCard 
                  majesticAge={majesticAge}
                  chronologicalAge={chronologicalAge || profileAge || 0}
                  paceOfAging={paceOfAging}
                  isRealData={true}
                  onPress={() => setShowMajesticAgeDetails(true)}
                />
              </View>
            )}
          
          {/* Rank 7: Training Load */}
            {trainingLoadMetrics && (
              <View style={styles.cardContainer}>
                <TrainingLoadScoreCard 
                  trainingLoadMetrics={trainingLoadMetrics}
                  onPress={() => setShowTrainingLoadDetails(true)}
                />
              </View>
            )}
          
            {shouldShowStrainCard ? (
              <View style={styles.cardContainer}>
                <StrainScoreCard 
                  strainScore={metrics?.strain ?? 0}
                />
              </View>
            ) : null}
          
            <RefreshButton onPress={handleRefresh} />
            
            <HealthFooter onUploadPress={onUploadPress} />
          </View>
        </DebugRawTextGuard>
      </ScrollView>

      <Modal
        visible={showProfile}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <ProfileScreen 
          onClose={() => setShowProfile(false)} 
          onTrainingLoadStateChange={forceRefreshTrainingLoad}
          onRequestHealthPermissions={requestPermissions}
          permissionState={permissionState}
        />
      </Modal>

      {stressData && (
        <StressScoreDetailsScreen
          stressData={stressData}
          visible={showStressDetails}
          onClose={() => setShowStressDetails(false)}
        />
      )}

      {readinessComponents && (
        <ReadinessScoreDetailsScreen
          readinessData={readinessData}
          readinessComponents={readinessComponents}
          visible={showReadinessDetails}
          onClose={() => setShowReadinessDetails(false)}
          isRealData={isReadinessRealData}
        />
      )}

      {sleepScoreComponents && (
        <SleepScoreDetailsScreen
          sleepScoreComponents={sleepScoreComponents}
          sleepMetrics={metrics}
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

      <StabilityScoreDetailsScreen
        stabilityComponents={stabilityComponents}
        visible={showStabilityDetails}
        onClose={() => setShowStabilityDetails(false)}
      />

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
  scrollContent: {
    flexGrow: 1,
  },
  stickyMainMetrics: {
    backgroundColor: HEALTH_COLORS.background,
    paddingVertical: 8,
  },
  cardContainer: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
});

export default HealthMetricsComponent;
