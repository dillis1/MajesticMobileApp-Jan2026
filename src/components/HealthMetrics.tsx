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
import StressScoreDetailsScreenV1_2 from './StressScoreDetailsScreenV1_2';
import StressScoreDetailsScreenV1_3 from './StressScoreDetailsScreenV1_3';
import StressScoreDetailsScreenV1_4 from './StressScoreDetailsScreenV1_4';
import ReadinessScoreDetailsScreen from './ReadinessScoreDetailsScreen';
import ReadinessScoreDetailsScreenV1_2 from './ReadinessScoreDetailsScreenV1_2';
import SleepScoreDetailsScreen from './SleepScoreDetailsScreen';
import TrainingLoadScoreDetailsScreen from './TrainingLoadScoreDetailsScreen';
import StabilityScoreDetailsScreen from './StabilityScoreDetailsScreen';
import FitnessDetailsScreen from './FitnessDetailsScreen';
import { MajesticAgeBreakdownScreen } from './MajesticAgeBreakdownScreen';
import SleepScoreCard from './SleepScoreCard';
import ReadinessScoreCard from './ReadinessScoreCard';
import ReadinessScoreCardV1_2 from './ReadinessScoreCardV1_2';
import FitnessScoreCard from './FitnessScoreCard';
import TrainingLoadScoreCard from './TrainingLoadScoreCard';
import StressScoreCard from './StressScoreCard';
import StressCardV1_2 from './StressCardV1_2';
import StressCardV1_3 from './StressCardV1_3';
import StressCardV1_4 from './StressCardV1_4';
import StrainScoreCard from './StrainScoreCard';
import StabilityScoreCard from './StabilityScoreCard';
import MajesticAgeScoreCard from './MajesticAgeScoreCard';
import SymptomRadarCard from './SymptomRadarCard';
import SymptomRadarDetailsScreen from './SymptomRadarDetailsScreen';
import { StressServiceV1_2, StressV1_2State } from '../services/StressServiceV1_2';
import { StressServiceV1_3, StressV1_3State } from '../services/StressServiceV1_3';
import { StressServiceV1_4, StressV1_4State } from '../services/StressServiceV1_4';
import { SymptomRadarService } from '../services/SymptomRadarService';
import { SymptomRadarData } from '../types/symptomRadar';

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
  console.log('Metrics >>>', metrics);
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
  
  const [showProfile, setShowProfile] = useState(false);
  const [showStressDetails, setShowStressDetails] = useState(false);
  const [showStressDetailsV1_2, setShowStressDetailsV1_2] = useState(false);
  const [showStressDetailsV1_3, setShowStressDetailsV1_3] = useState(false);
  const [showStressDetailsV1_4, setShowStressDetailsV1_4] = useState(false);
  const [showReadinessDetails, setShowReadinessDetails] = useState(false);
  const [showReadinessDetailsV1_2, setShowReadinessDetailsV1_2] = useState(false);
  const [stressV1_2State, setStressV1_2State] = useState<StressV1_2State | null>(null);
  const [stressV1_3State, setStressV1_3State] = useState<StressV1_3State | null>(null);
  const [stressV1_4State, setStressV1_4State] = useState<StressV1_4State | null>(null);
  const [showSleepDetails, setShowSleepDetails] = useState(false);
  const [showStabilityDetails, setShowStabilityDetails] = useState(false);
  const [showTrainingLoadDetails, setShowTrainingLoadDetails] = useState(false);
  const [showFitnessDetails, setShowFitnessDetails] = useState(false);
  const [showMajesticAgeDetails, setShowMajesticAgeDetails] = useState(false);
  const [showSymptomRadarDetails, setShowSymptomRadarDetails] = useState(false);
  const [symptomRadarData, setSymptomRadarData] = useState<SymptomRadarData | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const stressV1_3LastUpdateRef = useRef<number>(0);
  const stressV1_4LastUpdateRef = useRef<number>(0);
  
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
      calculateMajesticAge(profileAge, profileSex).catch((error) => {
        console.error('Failed to auto-calculate Majestic Age:', error);
      });
    }
  }, [majesticAgeData, majesticAgeLoading, profileLoading, profileAge, profileSex, calculateMajesticAge]);

  // Initialize v1.2 stress state
  useEffect(() => {
    if (stressData && !stressV1_2State) {
      const initialState = StressServiceV1_2.initializeState(
        stressData.heartRate > 0 ? stressData.heartRate - 10 : 60,
        stressData.hrv > 0 ? stressData.hrv : 35
      );
      setStressV1_2State(initialState);
    }
  }, [stressData, stressV1_2State]);

  // Initialize v1.3 stress state
  useEffect(() => {
    if (stressData && !stressV1_3State) {
      const initialState = StressServiceV1_3.initializeState(
        stressData.heartRate > 0 ? stressData.heartRate - 10 : 60,
        stressData.hrv > 0 ? stressData.hrv : 35
      );
      setStressV1_3State(initialState);
    }
  }, [stressData, stressV1_3State]);

  // Initialize v1.4 stress state
  useEffect(() => {
    if (stressData && !stressV1_4State) {
      const initialState = StressServiceV1_4.initializeState(
        stressData.heartRate > 0 ? stressData.heartRate - 10 : 60,
        stressData.hrv > 0 ? stressData.hrv : 35
      );
      setStressV1_4State(initialState);
    }
  }, [stressData, stressV1_4State]);

  // Calculate v1.2 stress score (for display only, state updates handled separately)
  const stressV1_2Score = React.useMemo(() => {
    if (!stressData || !stressV1_2State) return stressData?.stressScore || 0;

    const inputs = StressServiceV1_2.convertToV1_2Inputs(
      stressData.heartRate,
      stressData.hrv,
      stressData.temperature,
      stressData.steps,
      true // Assume awake
    );

    const { result } = StressServiceV1_2.calculateStressV1_2(inputs, stressV1_2State);
    return Math.round(result.S_smoothed);
  }, [stressData, stressV1_2State]);

  // Calculate v1.3 stress score with 3-day rolling baseline
  // Update state when stressData changes to accumulate daily stats
  const stressV1_3Score = React.useMemo(() => {
    if (!stressData || !stressV1_3State) return stressData?.stressScore || 0;

    const inputs = StressServiceV1_3.convertToV1_3Inputs(
      stressData.heartRate,
      stressData.hrv,
      stressData.temperature,
      stressData.steps,
      true // Assume awake
    );

    const { result } = StressServiceV1_3.calculateStressV1_3(inputs, stressV1_3State);
    return Math.round(result.S_smoothed);
  }, [stressData, stressV1_3State]);

  // Update v1.3 state when stressData changes (throttled to avoid excessive updates)
  useEffect(() => {
    if (!stressData || !stressV1_3State) return;

    const now = Date.now();
    // Throttle updates to every 5 seconds to avoid excessive state updates
    if (now - stressV1_3LastUpdateRef.current < 5000) {
      return;
    }

    stressV1_3LastUpdateRef.current = now;

    const inputs = StressServiceV1_3.convertToV1_3Inputs(
      stressData.heartRate,
      stressData.hrv,
      stressData.temperature,
      stressData.steps,
      true
    );

    const { newState } = StressServiceV1_3.calculateStressV1_3(inputs, stressV1_3State);
    setStressV1_3State(newState);
  }, [stressData, stressV1_3State]);

  // Calculate v1.4 stress score (interval-based)
  const stressV1_4Score = React.useMemo(() => {
    if (!stressData || !stressV1_4State) return stressData?.stressScore || 0;
    return StressServiceV1_4.getCurrentStressScore(stressV1_4State) || stressData.stressScore || 0;
  }, [stressData, stressV1_4State]);

  // Update v1.4 state when stressData changes (throttled to avoid excessive updates)
  // v1.4 uses 15-minute intervals, so we update less frequently
  useEffect(() => {
    if (!stressData || !stressV1_4State) return;

    const now = Date.now();
    // Throttle updates to every 15 seconds (since windows are 15 minutes)
    if (now - stressV1_4LastUpdateRef.current < 15000) {
      return;
    }

    stressV1_4LastUpdateRef.current = now;

    const inputs = StressServiceV1_4.convertToV1_4Inputs(
      stressData.heartRate,
      stressData.hrv,
      stressData.temperature,
      stressData.steps,
      true, // Assume awake
      now
    );

    const { newState } = StressServiceV1_4.calculateStressV1_4(inputs, stressV1_4State);
    setStressV1_4State(newState);
  }, [stressData, stressV1_4State]);

  // Calculate Symptom Radar on mount
  useEffect(() => {
    const calculateSymptomRadar = async () => {
      console.log('🔵 [SymptomRadar] Starting calculation...');
      const startTime = Date.now();
      
      try {
        // Add 10-second timeout to prevent infinite hanging
        const timeoutPromise = new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Symptom Radar calculation timed out after 10s')), 10000)
        );
        
        const data = await Promise.race([
          SymptomRadarService.calculate(),
          timeoutPromise
        ]);
        
        console.log(`🟢 [SymptomRadar] Completed in ${Date.now() - startTime}ms, status: ${data.status}`);
        setSymptomRadarData(data);
      } catch (error) {
        console.error(`🔴 [SymptomRadar] Failed after ${Date.now() - startTime}ms:`, error);
        // Set fallback so tile renders with error state
        setSymptomRadarData({
          radarScore: null,
          radarLevel: 'no_signs',
          status: 'insufficient_data',
          confidenceScore: 0,
          drivers: [],
          signals: [],
          idi: { raw: 0, smoothed: 0, yesterdayIDI: null, yesterdayValid: false },
          validNights: 0,
          lastCalculated: new Date().toISOString(),
          calculationVersion: '1.4.0',
        });
      }
    };
    calculateSymptomRadar();
  }, []);

  // Derived booleans to avoid accidentally rendering raw numbers as children
  // Always show fitness card (even if there's an error or no data, so user can see the state)
  const shouldShowFitnessCard = true;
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
          
          {/* Rank 2: Readiness / Recovery Capacity v1.2 */}
            {readinessComponents && (
              <View style={styles.cardContainer}>
                <ReadinessScoreCardV1_2 
                  readinessComponents={readinessComponents}
                  readinessData={readinessData}
                  isRealData={isReadinessRealData}
                  onPress={() => setShowReadinessDetailsV1_2(true)}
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
          
          {/* Rank 3: Stress v1.2 */}
            {stressData && stressData.stressScore !== undefined && (
              <View style={styles.cardContainer}>
                <StressCardV1_2 
                  stressScore={stressV1_2Score}
                  isRealData={stressData.isRealData}
                  onPress={() => setShowStressDetailsV1_2(true)}
                />
              </View>
            )}
          
          {/* Rank 3: Stress v1.3 */}
            {stressData && stressData.stressScore !== undefined && (
              <View style={styles.cardContainer}>
                <StressCardV1_3 
                  stressScore={stressV1_3Score}
                  isRealData={stressData.isRealData}
                  onPress={() => setShowStressDetailsV1_3(true)}
                />
              </View>
            )}
          
          {/* Rank 3: Stress v1.4 */}
            {stressData && stressData.stressScore !== undefined && (
              <View style={styles.cardContainer}>
                <StressCardV1_4 
                  stressScore={stressV1_4Score}
                  isRealData={stressData.isRealData}
                  onPress={() => setShowStressDetailsV1_4(true)}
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
                    setShowStabilityDetails(true);
                  }}
                />
              </View>
            )}
          
          {/* Symptom Radar - health strain detection */}
            {symptomRadarData && (
              <View style={styles.cardContainer}>
                <SymptomRadarCard 
                  radarLevel={symptomRadarData.radarLevel}
                  status={symptomRadarData.status}
                  confidenceScore={symptomRadarData.confidenceScore}
                  onPress={() => setShowSymptomRadarDetails(true)}
                />
              </View>
            )}
          
          {/* Rank 5: Fitness */}
            {shouldShowFitnessCard ? (
              <View style={styles.cardContainer}>
                <FitnessScoreCard 
                  fitnessScore={fitnessScore}
                  fitnessBand={fitnessBand}
                  vo2Max={vo2MaxValue}
                  isRealData={fitnessIsRealData}
                  loading={fitnessLoading}
                  error={fitnessError}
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

      {stressData && (
        <StressScoreDetailsScreenV1_2
          stressData={stressData}
          visible={showStressDetailsV1_2}
          onClose={() => setShowStressDetailsV1_2(false)}
        />
      )}

      {stressData && (
        <StressScoreDetailsScreenV1_3
          stressData={stressData}
          visible={showStressDetailsV1_3}
          onClose={() => setShowStressDetailsV1_3(false)}
          v1_3State={stressV1_3State}
          onStateUpdate={setStressV1_3State}
        />
      )}

      {stressData && (
        <StressScoreDetailsScreenV1_4
          stressData={stressData}
          visible={showStressDetailsV1_4}
          onClose={() => setShowStressDetailsV1_4(false)}
          v1_4State={stressV1_4State}
          onStateUpdate={setStressV1_4State}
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

      {readinessComponents && (
        <ReadinessScoreDetailsScreenV1_2
          readinessData={readinessData}
          readinessComponents={readinessComponents}
          visible={showReadinessDetailsV1_2}
          onClose={() => setShowReadinessDetailsV1_2(false)}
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

      <FitnessDetailsScreen
        fitnessData={fitnessData}
        visible={showFitnessDetails}
        onClose={() => setShowFitnessDetails(false)}
        isRealData={fitnessIsRealData}
        loading={fitnessLoading}
      />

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

      <SymptomRadarDetailsScreen
        radarData={symptomRadarData}
        visible={showSymptomRadarDetails}
        onClose={() => setShowSymptomRadarDetails(false)}
      />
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
