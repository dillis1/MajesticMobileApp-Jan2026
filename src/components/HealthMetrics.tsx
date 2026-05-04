import React, { useState, useEffect, useCallback, useRef, ReactNode, useMemo } from 'react';
import { ScrollView, StyleSheet, Modal, TouchableOpacity, Text, View, Animated, Alert, LayoutAnimation, Platform, UIManager, AppState, Image, Linking } from 'react-native';
const TextComponent = Text; // Store reference for comparison
import LinearGradient from 'react-native-linear-gradient';
import { getBackgroundVariant, BACKGROUND_IMAGES } from '../utils/getBackgroundVariant';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { useHealthDataConsolidated } from '../hooks/useHealthDataConsolidated';
import { useTrainingLoad } from '../hooks/useTrainingLoad';
import { useHealthStability } from '../hooks/useHealthStability';
import { useFitnessData } from '../hooks/useFitnessData';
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
import SignalRingRow, { DEFAULT_TILE_ORDER, NO_SLEEP_TILE_ORDER } from './SignalRingRow';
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
import SleepScoreCard from './SleepScoreCard';
import ReadinessScoreCard from './ReadinessScoreCard';
import ReadinessScoreCardV1_2 from './ReadinessScoreCardV1_2';
import FitnessScoreCard from './FitnessScoreCard';
import TrainingLoadScoreCard, { calculateTrainingLoadRingFill } from './TrainingLoadScoreCard';
import StressScoreCard from './StressScoreCard';
import StressCardV1_2 from './StressCardV1_2';
import StressCardV1_3 from './StressCardV1_3';
import StressCardV1_4 from './StressCardV1_4';
import StrainScoreCard from './StrainScoreCard';
import StabilityScoreCard from './StabilityScoreCard';
import SymptomRadarCard from './SymptomRadarCard';
import SymptomRadarDetailsScreen from './SymptomRadarDetailsScreen';
import { StressServiceV1_2, StressV1_2State } from '../services/StressServiceV1_2';
import { SymptomRadarService } from '../services/SymptomRadarService';
import { SymptomRadarData } from '../types/symptomRadar';
import { StressServiceV1_3, StressV1_3State } from '../services/StressServiceV1_3';
import { StressServiceV1_4, StressV1_4State } from '../services/StressServiceV1_4';
import { getTodayDateString } from '../services/StressTimeSeriesHistoryService';
import { usePhysicalEffort } from '../hooks/usePhysicalEffort';
import PhysicalEffortDetailsScreen from './PhysicalEffortDetailsScreen';
import PhysicalEffortCard from './PhysicalEffortCard';
import { useHealthspanV1_2 } from '../hooks/useHealthspanV1_2';
import MajesticAgeScoreCardV1_2 from './MajesticAgeScoreCardV1_2';
import MajesticAgeDetailsScreenV1_2 from './MajesticAgeDetailsScreenV1_2';
import PlanTile from './PlanTile';
import PlanScreen from './PlanScreen';
import { usePlan } from '../hooks/usePlan';
import { useDailyPlan } from '../hooks/useDailyPlan';
import { useHealthHubCompletion } from '../hooks/useHealthHubCompletion';
import MicroActionsSection from './dailyPlan/MicroActionsSection';
import FullHealthPlan from './dailyPlan/FullHealthPlan';
import ProgressiveTile from './health/ProgressiveTile';
import { StressStatePersistenceService } from '../services/StressStatePersistenceService';
import HealthKitService, { HealthKitSample } from '../services/HealthKitBridge';
import { SleepScoreComponents, ReadinessComponents, StabilityBand, HealthMetrics as HealthMetricsType, StabilityNightData } from '../types/health';
import { TrainingLoadMetrics } from '../types/trainingLoad';
import { CardState, EmptyReason, deriveCardState, getEmptyReason, PermissionState } from '../types/cardState';
import { CardLoadingSkeleton, CardEmptyState } from './ui/CardShell';
import AnalyticsService from '../services/AnalyticsService';
import { sumMinutes } from '../services/healthspanV1_2/planUtils';
import { CompletedMinutes } from '../types/plan';
import { WorkoutSummary as PlanWorkoutSummary } from '../services/healthspanV1_2/HealthspanAggregator';
import { ActivityNotificationService } from '../services/ActivityNotificationService';

const FALLBACK_WAKING_WINDOW = { avgWakeMin: 360, avgSleepMin: 1320, windowMin: 960 };

function computeAvgWakingWindow(nights: StabilityNightData[]): {
  avgWakeMin: number;
  avgSleepMin: number;
  windowMin: number;
} {
  const parseHHMMSS = (t: string): number => {
    const parts = t.split(':');
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  };

  // Filter out nights with no sleep data — StabilityDataFetcher sets both fields to
  // '00:00:00' as a sentinel when no sleep was recorded for that night.
  const valid = nights.filter(
    n => !(n.sleepWake === '00:00:00' && n.sleepOnset === '00:00:00')
  );

  if (valid.length < 7) return FALLBACK_WAKING_WINDOW;

  const wakeValues = valid.map(n => parseHHMMSS(n.sleepWake));
  const sleepValues = valid.map(n => {
    const v = parseHHMMSS(n.sleepOnset);
    // Normalize bedtimes after midnight (e.g. 00:30 → 1470)
    return v < 360 ? v + 1440 : v;
  });

  const avgWakeMin = wakeValues.reduce((a, b) => a + b, 0) / wakeValues.length;
  const avgSleepMin = sleepValues.reduce((a, b) => a + b, 0) / sleepValues.length;
  const windowMin = avgSleepMin - avgWakeMin;

  // Sanity clamp: linear averaging of circular times can produce inverted/compressed windows.
  // A valid human waking window is 10–20 hours. Return full fallback if out of range.
  if (windowMin < 600 || windowMin > 1200) return FALLBACK_WAKING_WINDOW;
  if (windowMin <= 0) return FALLBACK_WAKING_WINDOW;

  return { avgWakeMin, avgSleepMin, windowMin };
}

interface HealthMetricsComponentProps {
  onUploadPress?: () => void;
  bottomTabPadding?: number;
  onSwitchToHealth?: () => void;
  onOpenHealthStack?: (screen: 'topRisks' | 'healthProfile' | 'symptoms' | 'dailyPlan') => void;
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
      // Skip checking children of Text components - they're supposed to have string children
      // Check if the component is the React Native Text component by comparing the type directly
      if (child.type === TextComponent || childType === 'Text' || childType === 'RCTText') {
        return; // Don't recurse into Text components
      }
      if (child.props.children) {
        logRawTextNodes(child.props.children, `${path}/${childType}`);
      }
    }
  });
};

const DebugRawTextGuard: React.FC<{ label: string; children: ReactNode }> = ({ label, children }) => {
  // Temporarily disabled - causing false positives with Text components
  // if (__DEV__) {
  //   logRawTextNodes(children, label);
  // }
  return <>{children}</>;
};

// Nine-card reorder: distinct names from SignalRingRow's DEFAULT_TILE_ORDER / NO_SLEEP_TILE_ORDER
export type HealthCardId = 'symptomRadar' | 'plan' | 'stress' | 'physicalEffort' | 'trainingLoad' | 'majesticAge' | 'fitness' | 'sleep' | 'readiness';

const BANNER_ORDER_WITH_SYMPTOMS: HealthCardId[] = ['symptomRadar', 'plan', 'stress', 'physicalEffort', 'trainingLoad', 'majesticAge', 'fitness', 'sleep', 'readiness'];
const BANNER_ORDER_NO_SYMPTOMS: HealthCardId[] = ['plan', 'stress', 'physicalEffort', 'trainingLoad', 'majesticAge', 'fitness', 'symptomRadar', 'sleep', 'readiness'];
const DEFAULT_ORDER_WITH_SYMPTOMS: HealthCardId[] = ['symptomRadar', 'sleep', 'readiness', 'plan', 'stress', 'physicalEffort', 'trainingLoad', 'majesticAge', 'fitness'];
const DEFAULT_ORDER_NO_SYMPTOMS: HealthCardId[] = ['sleep', 'readiness', 'plan', 'stress', 'physicalEffort', 'trainingLoad', 'majesticAge', 'symptomRadar', 'fitness'];

const HealthMetricsComponent: React.FC<HealthMetricsComponentProps> = ({ onUploadPress, bottomTabPadding, onSwitchToHealth, onOpenHealthStack }) => {
  console.log('🎯 [PROGRESSIVE LOADING] HealthMetricsComponent mounted');
  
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
  console.log('🎯 [PROGRESSIVE LOADING] useHealthDataConsolidated state:', {
    loading,
    permissionState,
    hasData: !!sleepScoreComponents,
  });
  const { 
    metrics: trainingLoadMetrics, 
    initialize: initializeTrainingLoad, 
    initialized: trainingLoadInitialized, 
    refresh: refreshTrainingLoad,
    forceRefresh: forceRefreshTrainingLoad,
    loading: trainingLoadLoading,
    error: trainingLoadError
  } = useTrainingLoad();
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
    isLoading: stabilityLoading,  // FIX: was 'loading'
    refreshStabilityData 
  } = useHealthStability();
  // Note: Use stabilityState.error throughout (not a direct return)
  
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
  
  const { chronologicalAge: profileAge, sex: profileSex, loading: profileLoading } = useUserProfile();

  // Progressive home tile
  const { topRisksComplete, healthProfileComplete, symptomsSignaled } = useHealthHubCompletion();
  const { plan: dailyPlan, planRev } = useDailyPlan();
  type HomeStage = 1 | 2 | 3 | 'final';
  const homeStage: HomeStage = !topRisksComplete ? 1 : !healthProfileComplete ? 2 : !symptomsSignaled ? 3 : 'final';
  const showMicroActions = homeStage === 3 || homeStage === 'final';
  const handleTilePress = useCallback(() => {
    onSwitchToHealth?.();
    if (homeStage === 1) onOpenHealthStack?.('topRisks');
    else if (homeStage === 2) onOpenHealthStack?.('healthProfile');
    else if (homeStage === 3) onOpenHealthStack?.('symptoms');
    else onOpenHealthStack?.('dailyPlan');
  }, [homeStage, onSwitchToHealth, onOpenHealthStack]);

  const readinessScore = readinessComponents?.final ?? null;
  const renderIdRef = useRef(0);
  renderIdRef.current += 1;
  console.log('[PlanZoneDiagnostic:UI]', { renderId: renderIdRef.current });
  const getRenderId = useCallback(() => renderIdRef.current, []);
  const planOptions = useMemo(
    () => ({ fitnessLoadComplete: !fitnessLoading, getRenderId }),
    [fitnessLoading, getRenderId]
  );
  const { planState, zoneData, loading: planLoading, refetch: refetchPlan, reloadFromCacheOnly, savePlan, resetToRecommended, getRecommendedTargets } = usePlan(
    readinessScore,
    vo2MaxValue,
    planOptions
  );
  
  const { 
    data: physicalEffortData, 
    activitySummary: physicalEffortActivitySummary, 
    isLoading: physicalEffortLoading,
    error: physicalEffortError,
    refresh: refreshPhysicalEffort
  } = usePhysicalEffort();
  
  // Majestic Age v1.2 hook
  const {
    paceResult: majesticAgeV1_2Result,
    loading: majesticAgeV1_2Loading,
    error: majesticAgeV1_2Error,
    refresh: refreshMajesticAge,
    forceRefresh: forceRefreshMajesticAge,
  } = useHealthspanV1_2();
  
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
  
  // Data status tracking - check for watch-quality data
  const [dataStatus, setDataStatus] = useState<'checking' | 'available' | 'missing'>('checking');
  
  // Check if user has WATCH-QUALITY data for core signals
  // CRITICAL: Don't just check presence - check quality
  // iPhone can provide sleep/steps but without watch-quality metrics
  const hasUsableData = useMemo(() => {
    if (!metrics) return false;
    
    // Check for watch-quality indicators
    // 1. Sleep must have stages (watch-only feature)
    const hasWatchSleep = 
      metrics.sleepDuration > 0 &&
      (metrics.deepSleep && metrics.deepSleep > 0 || 
       metrics.remSleep && metrics.remSleep > 0 || 
       metrics.coreSleep && metrics.coreSleep > 0);
    
    // 2. HRV is watch-only metric (critical for readiness)
    const hasHRV = metrics.heartRateVariability > 0;
    
    // 3. Readiness requires watch data (RHR + HRV)
    const hasReadiness = metrics.readiness > 0;
    
    // Require watch-quality sleep AND at least one other watch metric
    // This ensures we're not showing "available" for iPhone-only data
    return hasWatchSleep && hasHRV && hasReadiness;
  }, [metrics]);
  
  useEffect(() => {
    if (!loading) {
      setDataStatus(hasUsableData ? 'available' : 'missing');
    }
  }, [loading, hasUsableData]);
  
  // Training Load timeout state
  const [trainingLoadTimedOut, setTrainingLoadTimedOut] = useState(false);
  
  const [isRefreshing, setIsRefreshing] = useState(false);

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
  const [stressV1_4LastResetDate, setStressV1_4LastResetDate] = useState<string>(getTodayDateString());
  const [showSleepDetails, setShowSleepDetails] = useState(false);
  const [showStabilityDetails, setShowStabilityDetails] = useState(false);
  const [showTrainingLoadDetails, setShowTrainingLoadDetails] = useState(false);
  const [showFitnessDetails, setShowFitnessDetails] = useState(false);
  const [showSymptomRadarDetails, setShowSymptomRadarDetails] = useState(false);
  const [symptomRadarData, setSymptomRadarData] = useState<SymptomRadarData | null>(null);
  const [symptomRadarLoading, setSymptomRadarLoading] = useState(false);
  const [symptomRadarError, setSymptomRadarError] = useState<string | null>(null);
  const [showPhysicalEffortDetails, setShowPhysicalEffortDetails] = useState(false);
  const [paceTick, setPaceTick] = useState(0);
  const [showPlanDetails, setShowPlanDetails] = useState(false);
  const [showMajesticAgeDetailsV1_2, setShowMajesticAgeDetailsV1_2] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;
  const stressV1_3LastUpdateRef = useRef<number>(0);
  const stressV1_4LastUpdateRef = useRef<number>(0);
  const [stressStateLoading, setStressStateLoading] = useState(true);
  const lastSaveTimeRef = useRef<number>(0);
  const hasLoggedHealthFetchRef = useRef(false);
  const logTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Tile click handlers with analytics tracking
  const handleSleepClick = () => {
    AnalyticsService.trackTileClick('Sleep');
    setShowSleepDetails(true);
  };
  
  const handleReadinessClick = () => {
    AnalyticsService.trackTileClick('Readiness');
    setShowReadinessDetailsV1_2(true);
  };
  
  const handleStressClick = () => {
    AnalyticsService.trackTileClick('Stress');
    setShowStressDetailsV1_4(true);
  };
  
  const handlePhysicalEffortClick = () => {
    AnalyticsService.trackTileClick('Physical Effort');
    setShowPhysicalEffortDetails(true);
  };
  
  const handleTrainingLoadClick = () => {
    AnalyticsService.trackTileClick('Training Load');
    setShowTrainingLoadDetails(true);
  };
  
  const handleMajesticAgeClick = () => {
    AnalyticsService.trackTileClick('Majestic Age');
    setShowMajesticAgeDetailsV1_2(true);
  };
  
  const handleSymptomRadarClick = () => {
    AnalyticsService.trackTileClick('Symptom Radar');
    setShowSymptomRadarDetails(true);
  };
  
  const handleFitnessClick = () => {
    AnalyticsService.trackTileClick('Fitness');
    setShowFitnessDetails(true);
  };
  
  // Check if readiness sample data is loaded
  const readinessState = sampleDataService.getReadinessState();
  const isReadinessDataLoaded = readinessState.isReadinessLoaded;
  const isReadinessRealData = !isReadinessDataLoaded;
  
  // Sleep metrics are considered real when HealthKit returned a non-zero duration
  const isSleepScoreRealData = Boolean(metrics?.sleepDuration && metrics.sleepDuration > 0);

  // Banner visibility: when true, reorder tiles so sleep/readiness are last (same trigger, no extra state)
  // hasStressData uses presence (not magnitude) against the raw consolidated object — stressScore=0 is valid data.
  const hasStressData = stressData?.stressScore != null;
  const shouldShowBanner = React.useMemo(() => {
    const hasSleepData = sleepScoreComponents && sleepScoreComponents.final != null && isSleepScoreRealData;
    const hasReadinessData = readinessComponents && readinessComponents.final != null && !isNaN(readinessComponents.final) && isSleepScoreRealData;
    const anyMissing = !hasSleepData || !hasReadinessData || !hasStressData;
    const show = permissionState === 'denied' || (permissionState === 'granted' && !loading && anyMissing);
    if (show) {
      console.log('[BANNER_TRACE] shouldShowBanner=true', { loading, hasSleepData, hasReadinessData, hasStressData });
    }
    return show;
  }, [permissionState, loading, sleepScoreComponents, readinessComponents, isSleepScoreRealData, hasStressData]);

  // Symptom Radar at top when minor/major signs — component scope, depends only on resolved radar data (not loading)
  const shouldShowAtTop = React.useMemo(() => Boolean(
    symptomRadarData &&
    (symptomRadarData.status === 'active' || symptomRadarData.status === 'provisional') &&
    (symptomRadarData.radarLevel === 'minor_signs' || symptomRadarData.radarLevel === 'major_signs')
  ), [symptomRadarData]);

  // Plan mini ring: always pass plan (no-data state when unavailable) so slot is stable
  const planRing = React.useMemo(() => {
    if (!zoneData || planLoading || zoneData.todayPlanned == null || zoneData.todayCompleted == null)
      return { score: 0, locked: true };
    const totalPlanned = sumMinutes(zoneData.todayPlanned);
    const totalCompleted = sumMinutes(zoneData.todayCompleted);
    if (totalPlanned <= 0) return { score: 0, locked: true };
    const score = Math.min(100, Math.round((totalCompleted / totalPlanned) * 100));
    return {
      score,
      onPress: () => { reloadFromCacheOnly(); setShowPlanDetails(true); },
      locked: false,
    };
  }, [zoneData, planLoading, reloadFromCacheOnly]);

  // Physical Effort score derived from Plan zone data (all workouts, HR-based zones, 4-week baseline).
  // Returns null when baseline isn't ready. Score 100 = average day, clamped 0–400.
  const physicalEffortFromPlan = React.useMemo(() => {
    if (!zoneData || planLoading || !zoneData.fourWeekAverage) return null;

    const weight = (m: CompletedMinutes) =>
      m.zone1 * 1 + m.zones2to3 * 2 + m.zones4to5 * 3 + m.strength * 1.5;

    const todayLoad = weight(zoneData.todayCompleted);
    // PROBE — remove after confirming
    console.log('[ZoneGate]', 'todayLoad=', todayLoad, 'workoutsUndefined=', zoneData.workouts === undefined);
    // Cache hit: workouts not yet aggregated — todayLoad=0 is not a confirmed rest day
    if (todayLoad === 0 && zoneData.workouts === undefined) return null;

    // fourWeekAverage is a weekly total mean — divide by 7 for daily average
    const baselineDailyLoad = weight(zoneData.fourWeekAverage) / 7;

    // Guard: < 1 weighted minute daily = effectively no exercise history.
    // Avoids score explosion from tiny denominators.
    if (baselineDailyLoad < 1) return null;

    const raw = Math.round((todayLoad / baselineDailyLoad) * 100);
    const score = Math.min(400, Math.max(0, raw));

    // Compute todayStr in local time — same format as WorkoutSummary.dateStr from the aggregator.
    // Filter to today's workouts only here; the aggregator returns the full 4-week window.
    const d = new Date();
    const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todaysWorkouts = zoneData.workouts?.filter((w: PlanWorkoutSummary) => w.dateStr === todayStr);

    return {
      score,
      workouts: todaysWorkouts,             // undefined = not loaded yet (cache hit); [] = rest day
      todayCompleted: zoneData.todayCompleted,
      fourWeekAverage: zoneData.fourWeekAverage,
    };
  }, [zoneData, planLoading]);

  // Time-normalized pace metric: compares today's calories to expected_by_now (baseline × pctThroughWakingDay).
  // Returns null when data is unavailable or too early in the day to be meaningful.
  const physicalEffortPace = React.useMemo(() => {
    if (!physicalEffortData || physicalEffortData.status !== 'active') return null;
    if (!physicalEffortData.baseline) return null;

    const baseline = physicalEffortData.baseline.mean28d;
    if (baseline <= 0) return null;

    const wakingWindow = computeAvgWakingWindow(stabilityState.data?.nights30d ?? []);

    const now = new Date();
    let nowMin = now.getHours() * 60 + now.getMinutes();
    // Only normalize when bedtime crosses midnight (avgSleepMin > 1440).
    // Without this guard a 3am nowMin gets shifted to 1740 even for a normal 10pm bedtime user.
    if (wakingWindow.avgSleepMin > 1440 && nowMin < wakingWindow.avgWakeMin) {
      nowMin += 1440;
    }

    const elapsedWakingMin = Math.max(0, nowMin - wakingWindow.avgWakeMin);
    const pctThrough = Math.min(1, elapsedWakingMin / wakingWindow.windowMin);

    if (pctThrough < 0.1) return null;

    const expectedByNow = baseline * pctThrough;
    if (expectedByNow <= 0) return null;

    const timeNormalizedPct = Math.round((physicalEffortData.todayValue / expectedByNow) * 100);

    if (pctThrough >= 1.0) {
      // Finite guard before early return
      if (!Number.isFinite(timeNormalizedPct)) return null;
      const clampedPct = Math.max(0, Math.min(300, timeNormalizedPct));
      return { timeNormalizedPct: clampedPct, projectedCal: null, hoursRemaining: 0, baseline };
    }

    const safePct = Math.max(pctThrough, 0.2);
    const projectedCal = Math.min(
      Math.round(baseline * 3),
      Math.round(physicalEffortData.todayValue / safePct)
    );

    const hoursRemaining = Math.max(0,
      Math.round(((wakingWindow.avgSleepMin - nowMin) / 60) * 2) / 2
    );

    // Finite guard must run before clamping — Math.max/min on NaN still returns NaN.
    // Guards against HK sync races and baseline recalculation producing Infinity/NaN.
    if (
      !Number.isFinite(timeNormalizedPct) ||
      !Number.isFinite(hoursRemaining) ||
      (projectedCal != null && !Number.isFinite(projectedCal))
    ) {
      return null;
    }

    const clampedPct = Math.max(0, Math.min(300, timeNormalizedPct));
    return { timeNormalizedPct: clampedPct, projectedCal, hoursRemaining, baseline };
  }, [physicalEffortData, stabilityState.data?.nights30d, paceTick]);

  // Fire notification evaluation whenever pace updates (data-driven, not AppState-driven)
  useEffect(() => {
    if (!physicalEffortPace) return;
    const remainingPlanMin =
      zoneData?.todayPlanned && zoneData?.todayCompleted
        ? Math.max(0, sumMinutes(zoneData.todayPlanned) - sumMinutes(zoneData.todayCompleted))
        : null;
    ActivityNotificationService.evaluateAndSchedule(
      physicalEffortPace,
      physicalEffortData?.todayValue ?? 0,
      remainingPlanMin,
    );
    // remainingPlanMin intentionally omitted from deps — plan and pace load together in practice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [physicalEffortPace]);

  // Helper functions for stress persistence
  const getMidnightTimestamp = (): number => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now.getTime();
  };

  const floorTo15Min = (ts: number): number => {
    return Math.floor(ts / (15 * 60 * 1000)) * (15 * 60 * 1000);
  };

  const batchCalculateStress = async (
    initialState: StressV1_4State,
    hrSamples: HealthKitSample[],
    hrvSamples: HealthKitSample[],
    lastWindowStart: number
  ): Promise<{ finalState: StressV1_4State; lastWindow: number }> => {
    
    // Group HR samples by 15-min window
    const hrByWindow = new Map<number, number[]>();
    for (const sample of hrSamples) {
      const ts = new Date(sample.startDate).getTime();
      const windowStart = floorTo15Min(ts);
      if (windowStart <= lastWindowStart) continue;
      if (!hrByWindow.has(windowStart)) hrByWindow.set(windowStart, []);
      hrByWindow.get(windowStart)!.push(Number(sample.value));
    }
    
    // Group HRV samples by 15-min window
    const hrvByWindow = new Map<number, number[]>();
    for (const sample of hrvSamples) {
      const ts = new Date(sample.startDate).getTime();
      const windowStart = floorTo15Min(ts);
      if (windowStart <= lastWindowStart) continue;
      if (!hrvByWindow.has(windowStart)) hrvByWindow.set(windowStart, []);
      hrvByWindow.get(windowStart)!.push(Number(sample.value));
    }
    
    // Sort windows chronologically
    const windowStarts = Array.from(hrByWindow.keys()).sort((a, b) => a - b);
    
    let currentState = initialState;
    let lastWindow = lastWindowStart;
    
    for (const windowStart of windowStarts) {
      const hrValues = hrByWindow.get(windowStart)!;
      const hrvValues = hrvByWindow.get(windowStart);
      
      const avgHR = hrValues.reduce((a, b) => a + b, 0) / hrValues.length;
      
      // Skip windows without HRV entirely - allows retry when HRV arrives later
      if (!hrvValues || hrvValues.length === 0) {
        continue;
      }
      
      const avgHRV = hrvValues.reduce((a, b) => a + b, 0) / hrvValues.length;
      
      // Use existing calculateStressV1_4
      const result = StressServiceV1_4.calculateStressV1_4({
        HR_now: avgHR,
        RMSSD_5min: avgHRV,
        Temp_now: 0,
        motionIndex: 0,
        isAwake: true,
        timestamp: windowStart,
      }, currentState);
      
      currentState = result.newState;
      
      // Only advance pointer if window was actually scored
      if (result.result.window?.stressScore !== null) {
        lastWindow = windowStart;
      }
    }
    
    return { finalState: currentState, lastWindow };
  };

  // Load persisted stress state and calculate today's missed windows
  // Runs on mount AND when app returns to foreground
  useEffect(() => {
    const loadAndCalculate = async () => {
      try {
        const persisted = await StressStatePersistenceService.loadState();
        const today = getTodayDateString();
        const todayMidnight = getMidnightTimestamp();
        
        if (persisted) {
          let stateToUse: StressV1_4State = persisted;
          let lastWindowStart = persisted.lastCompletedWindowStart;
          
          // Get sleep end time (waking hours boundary)
          const sleepData = await HealthKitService.getDetailedSleepData();
          
          // Skip retroactive calculation if no valid sleep end
          if (sleepData.sleepEndDate === 'N/A') {
            setStressV1_4State(stateToUse);
            setStressStateLoading(false);
            return;
          }
          
          const rawSleepEnd = new Date(sleepData.sleepEndDate).getTime();
          
          // Skip if sleep end is in the future (user still asleep or bad data)
          if (rawSleepEnd >= Date.now()) {
            setStressV1_4State(stateToUse);
            setStressStateLoading(false);
            return;
          }
          
          // Use sleep end as boundary (must be at least midnight)
          const wakingHoursBoundary = Math.max(rawSleepEnd, todayMidnight);
          
          // Reset daily stats if day changed
          if (persisted.lastResetDate !== today) {
            stateToUse = StressServiceV1_4.resetDailyStats(persisted);
            lastWindowStart = wakingHoursBoundary;
          }
          
          // Guard against invalid/corrupt lastCompletedWindowStart
          if (!Number.isFinite(lastWindowStart) || lastWindowStart < wakingHoursBoundary) {
            lastWindowStart = wakingHoursBoundary;
          }
          
          // Query HR/HRV from HealthKit (returns last 24h)
          const hrSamplesRaw = await HealthKitService.getHistoricalHeartRateData(1);
          const hrvSamplesRaw = await HealthKitService.getHistoricalHRVData(1);
          
          // Filter to WAKING HOURS only (after sleep ends)
          const hrSamples = hrSamplesRaw.filter(s => 
            new Date(s.startDate).getTime() >= wakingHoursBoundary
          );
          const hrvSamples = hrvSamplesRaw.filter(s => 
            new Date(s.startDate).getTime() >= wakingHoursBoundary
          );
          
          // Group into 15-min windows and calculate stress for each
          const { finalState, lastWindow } = await batchCalculateStress(
            stateToUse,
            hrSamples,
            hrvSamples,
            lastWindowStart
          );
          
          setStressV1_4State(finalState);
          await StressStatePersistenceService.saveState(finalState, lastWindow, today);
          lastSaveTimeRef.current = Date.now();
        }
      } catch (error) {
        console.error('Error loading/calculating stress:', error);
      }
      setStressStateLoading(false);
    };
    
    // Run on mount
    loadAndCalculate();
    
    // Also run when app returns to foreground (from background)
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        loadAndCalculate();
      }
    });
    
    return () => subscription.remove();
  }, []);

  // 60-second tick to keep physicalEffortPace memo fresh (pctThrough / hoursRemaining / projectedCal
  // all use new Date() at evaluation time and will stale without periodic re-evaluation).
  useEffect(() => {
    const id = setInterval(() => setPaceTick(t => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  // Initialize training load when component mounts (using actual user profile)
  useEffect(() => {
    // Wait for profile to load before initializing training load
    if (profileLoading) return;
    
    if (!trainingLoadInitialized) {
      initializeTrainingLoad({
        age: profileAge ?? 30, // Use actual age or default to 30
        sex: profileSex ?? 'male', // Use actual sex or default to male
      });
    }
  }, [trainingLoadInitialized, initializeTrainingLoad, profileLoading, profileAge, profileSex]);

  // Training Load timeout - prevent infinite loading
  useEffect(() => {
    // Reset timeout when loading starts or initialization succeeds
    if (trainingLoadLoading || trainingLoadInitialized) {
      setTrainingLoadTimedOut(false);
      return;
    }
    
    // Start timeout if not initialized, no error, not loading, and not already timed out
    if (!trainingLoadInitialized && !trainingLoadError && !trainingLoadLoading && !trainingLoadTimedOut) {
      const timeoutId = setTimeout(() => {
        setTrainingLoadTimedOut(true);
      }, 10000);
      
      return () => clearTimeout(timeoutId);
    }
  }, [trainingLoadInitialized, trainingLoadError, trainingLoadLoading, trainingLoadTimedOut]);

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

  // Initialize v1.4 stress state (first-time users only, after loading check)
  useEffect(() => {
    if (stressStateLoading) return; // Wait for persisted state check
    if (stressData && !stressV1_4State) {
      // First time user - initialize fresh
      const initFirstTimeUser = async () => {
        const today = getTodayDateString();
        const todayMidnight = getMidnightTimestamp();
        
        // Get sleep end time for first-time users too
        const sleepData = await HealthKitService.getDetailedSleepData();
        const rawSleepEnd = sleepData.sleepEndDate !== 'N/A'
          ? new Date(sleepData.sleepEndDate).getTime()
          : todayMidnight;
        
        // Clamp to now - guard against future timestamps
        const safeSleepEnd = Math.min(rawSleepEnd, Date.now());
        const initialWindowStart = Math.max(safeSleepEnd, todayMidnight);
        
        const initialState = StressServiceV1_4.initializeState(
          stressData.heartRate > 0 ? stressData.heartRate - 10 : 60,
          stressData.hrv > 0 ? stressData.hrv : 35
        );
        setStressV1_4State(initialState);
        
        // Save with sleep end as pointer (not Date.now())
        await StressStatePersistenceService.saveState(initialState, initialWindowStart, today);
        lastSaveTimeRef.current = Date.now();
      };
      initFirstTimeUser();
    }
  }, [stressData, stressV1_4State, stressStateLoading]);

  // Reset v1.4 daily stats at midnight (only if there's data to reset)
  useEffect(() => {
    // Skip during loading to prevent race with retroactive calculation
    if (!stressV1_4State || stressStateLoading) return;
    
    const today = getTodayDateString();
    if (stressV1_4LastResetDate !== today) {
      // Only reset if there's actual data from previous day
      if (stressV1_4State.dailyStats.validWindowCount > 0 || stressV1_4State.timeSeries.length > 0) {
        setStressV1_4State(StressServiceV1_4.resetDailyStats(stressV1_4State));
      }
      setStressV1_4LastResetDate(today);  // Always update date to prevent re-checking
    }
  }, [stressV1_4State, stressV1_4LastResetDate, stressStateLoading]);

  // Throttled save effect for stress state persistence
  useEffect(() => {
    if (!stressV1_4State) return;
    const now = Date.now();
    if (now - lastSaveTimeRef.current < 60000) return;
    
    // Don't save if no completed windows - prevents cursor from jumping forward
    const lastWindow = stressV1_4State.timeSeries[stressV1_4State.timeSeries.length - 1];
    if (!lastWindow) return;
    
    // Don't save incomplete windows - only save when stressScore is finalized
    if (lastWindow.stressScore === null) return;
    
    lastSaveTimeRef.current = now;
    const today = getTodayDateString();
    
    StressStatePersistenceService.saveState(stressV1_4State, lastWindow.windowStart, today);
  }, [stressV1_4State]);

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

  // Helper to get last valid stress window (with actual HRV data)
  const getLastValidStressWindow = (state: StressV1_4State | null) => {
    if (!state?.timeSeries) return null;
    for (let i = state.timeSeries.length - 1; i >= 0; i--) {
      if (state.timeSeries[i].stressScore !== null) {
        return state.timeSeries[i];
      }
    }
    return null;
  };

  // Calculate v1.4 stress score and timestamp (from last valid window)
  const { stressV1_4Score, stressV1_4Timestamp } = React.useMemo(() => {
    const lastWindow = getLastValidStressWindow(stressV1_4State);
    if (lastWindow && lastWindow.stressScore !== null) {
      return {
        stressV1_4Score: lastWindow.stressScore,
        stressV1_4Timestamp: lastWindow.windowStart,
      };
    }
    return {
      stressV1_4Score: stressData?.stressScore || 0,
      stressV1_4Timestamp: null as number | null,
    };
  }, [stressV1_4State, stressData]);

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

    const { result, newState } = StressServiceV1_4.calculateStressV1_4(inputs, stressV1_4State);
    setStressV1_4State(newState);
    // Note: saveWindow is now handled inside StressServiceV1_4 when windows complete
  }, [stressData, stressV1_4State]);

  // Calculate Symptom Radar when stability data is available
  // Reuses pre-fetched stability data to avoid duplicate HealthKit calls
  useEffect(() => {
    const stabilityDataSnapshot = stabilityState.data;
    if (!stabilityDataSnapshot) return; // Wait for stability data to be available
    
    const calculateSymptomRadar = async () => {
      console.log('🔵 [SymptomRadar] Starting calculation (using pre-fetched stability data)...');
      const startTime = Date.now();
      setSymptomRadarLoading(true);
      setSymptomRadarError(null);
      
      try {
        // Add timeout to prevent infinite hanging
        const timeoutPromise = new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Symptom Radar calculation timed out after 15s')), 15000)
        );
        
        const data = await Promise.race([
          SymptomRadarService.calculate(stabilityDataSnapshot),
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
      } finally {
        setSymptomRadarLoading(false);
      }
    };
    calculateSymptomRadar();
  }, [stabilityState.data]);

  // Timeout fallback: Force log after 30s even if some signals still loading
  useEffect(() => {
    logTimeoutRef.current = setTimeout(() => {
      if (!hasLoggedHealthFetchRef.current && metrics) {
        console.warn('[HealthMetrics] Forcing health log after 30s timeout (some signals may still be loading)');
        hasLoggedHealthFetchRef.current = true;
        
        AnalyticsService.trackHealthFetchResult({
          sleep: metrics.sleep !== undefined ? metrics.sleep : 0,
          hrv: metrics.hrv !== undefined ? metrics.hrv : null,
          readiness: metrics.readiness !== undefined ? metrics.readiness : 0,
          trainingLoad: trainingLoadMetrics?.loadRatio !== undefined ? trainingLoadMetrics.loadRatio : null,
          fitness: fitnessScore !== undefined ? fitnessScore : null,
          stress: metrics.stressScore !== undefined ? metrics.stressScore : 0,
          physicalEffort: physicalEffortData?.todayValue !== undefined ? physicalEffortData.todayValue : null,
          symptomRadar: symptomRadarData?.radarScore !== undefined ? symptomRadarData.radarScore : null,
        });
      }
    }, 30000);
    
    return () => {
      if (logTimeoutRef.current) clearTimeout(logTimeoutRef.current);
    };
  }, []); // Run once on mount

  // Track health fetch results for debugging (ONCE per session, after ALL signals ready)
  useEffect(() => {
    // CRITICAL: Wait for ALL signals to finish loading
    const allSignalsReady = 
      !loading &&
      !stabilityLoading &&
      !fitnessLoading &&
      !majesticAgeV1_2Loading &&
      !physicalEffortLoading &&
      !stressStateLoading &&
      metrics;
      
    if (allSignalsReady && !hasLoggedHealthFetchRef.current) {
      hasLoggedHealthFetchRef.current = true;
      
      // Clear timeout since we're logging now
      if (logTimeoutRef.current) clearTimeout(logTimeoutRef.current);
      
      console.log('[HealthMetrics] All signals loaded, logging to Supabase...');
      AnalyticsService.trackHealthFetchResult({
        sleep: metrics.sleep !== undefined ? metrics.sleep : 0,
        hrv: metrics.hrv !== undefined ? metrics.hrv : null,
        readiness: metrics.readiness !== undefined ? metrics.readiness : 0,
        trainingLoad: trainingLoadMetrics?.loadRatio !== undefined ? trainingLoadMetrics.loadRatio : null,
        fitness: fitnessScore !== undefined ? fitnessScore : null,
        stress: metrics.stressScore !== undefined ? metrics.stressScore : 0,
        physicalEffort: physicalEffortData?.todayValue !== undefined ? physicalEffortData.todayValue : null,
        symptomRadar: symptomRadarData?.radarScore !== undefined ? symptomRadarData.radarScore : null,
      });
    }
  }, [
    loading,
    stabilityLoading,
    fitnessLoading,
    majesticAgeV1_2Loading,
    physicalEffortLoading,
    stressStateLoading,
    metrics,
    trainingLoadMetrics,
    fitnessScore,
    physicalEffortData,
    symptomRadarData
  ]);

  // Derived booleans to avoid accidentally rendering raw numbers as children
  // Always show fitness card (even if there's an error or no data, so user can see the state)
  const shouldShowFitnessCard = true;
  const shouldShowStrainCard =
    typeof metrics?.strain === 'number' && metrics.strain > 0;

  // Combined refresh function that refreshes health data, training load, stability, and fitness data
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refetch(),
        trainingLoadInitialized ? refreshTrainingLoad() : Promise.resolve(),
        refreshStabilityData(),
        refreshFitnessData()
      ]);
    } catch (error) {
      console.error('Error refreshing health data:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [refetch, refreshTrainingLoad, trainingLoadInitialized, refreshStabilityData, refreshFitnessData]);

  // ✅ Removed blocking LoadingState - now using progressive loading with CardState
  // Cards will show individual loading spinners via CardLoadingSkeleton

  const cardOrder = shouldShowBanner
    ? (shouldShowAtTop ? BANNER_ORDER_WITH_SYMPTOMS : BANNER_ORDER_NO_SYMPTOMS)
    : (shouldShowAtTop ? DEFAULT_ORDER_WITH_SYMPTOMS : DEFAULT_ORDER_NO_SYMPTOMS);

  const isCardVisible = useCallback((id: HealthCardId): boolean => {
    if (id === 'fitness') return shouldShowFitnessCard;
    if (id === 'symptomRadar') return true; // always show slot; card shows loading/empty/ready
    return true;
  }, [shouldShowFitnessCard]);

  const renderCard = (id: HealthCardId): React.ReactNode => {
    switch (id) {
      case 'symptomRadar': {
        const symptomRadarLoadingState = symptomRadarLoading || stabilityLoading;
        const symptomRadarErrorState = stabilityState.error ? String(stabilityState.error) : null;
        const hasSymptomRadarData = symptomRadarData && symptomRadarData.status !== 'insufficient_data';
        const symptomRadarCardState = deriveCardState(
          symptomRadarLoadingState,
          symptomRadarErrorState,
          hasSymptomRadarData ? symptomRadarData : null,
          permissionState
        );
        const symptomRadarEmptyReason = symptomRadarErrorState
          ? getEmptyReason(symptomRadarErrorState, permissionState, 'no_data')
          : (symptomRadarData?.status === 'insufficient_data' ? 'insufficient_data' : 'no_data');
        return (
          <>
            {symptomRadarCardState === 'loading' && <CardLoadingSkeleton title="Symptom Radar" />}
            {symptomRadarCardState === 'empty' && (
              <CardEmptyState reason={symptomRadarEmptyReason} onRetry={refreshStabilityData} />
            )}
            {symptomRadarCardState === 'ready' && symptomRadarData && (
              <SymptomRadarCard
                radarLevel={symptomRadarData.radarLevel}
                status={symptomRadarData.status}
                locked={!hasSymptomRadarData}
                onPress={handleSymptomRadarClick}
              />
            )}
          </>
        );
      }
      case 'sleep': {
        const hasSleepData = sleepScoreComponents &&
          sleepScoreComponents.final !== undefined &&
          sleepScoreComponents.final !== null &&
          isSleepScoreRealData;
        const sleepCardState = deriveCardState(
          loading,
          error,
          hasSleepData ? sleepScoreComponents : null,
          permissionState
        );
        const sleepEmptyReason = getEmptyReason(error, permissionState, 'no_data');
        return (
          <>
            {sleepCardState === 'loading' && <CardLoadingSkeleton title="Sleep" />}
            {sleepCardState === 'empty' && (
              <CardEmptyState reason={sleepEmptyReason} onRetry={refetch} />
            )}
            {sleepCardState === 'ready' && (
              <SleepScoreCard
                sleepScoreComponents={sleepScoreComponents}
                isRealData={isSleepScoreRealData}
                sleepMetrics={metrics}
                locked={!hasSleepData}
                onPress={handleSleepClick}
              />
            )}
          </>
        );
      }
      case 'readiness': {
        const hasReadinessData = readinessComponents &&
          readinessComponents.final !== undefined &&
          readinessComponents.final !== null &&
          !isNaN(readinessComponents.final) &&
          isSleepScoreRealData;
        const readinessCardState = deriveCardState(
          loading,
          error,
          hasReadinessData ? readinessComponents : null,
          permissionState
        );
        const readinessEmptyReason = getEmptyReason(error, permissionState, 'no_data');
        return (
          <>
            {readinessCardState === 'loading' && <CardLoadingSkeleton title="Readiness" />}
            {readinessCardState === 'empty' && (
              <CardEmptyState reason={readinessEmptyReason} onRetry={refetch} />
            )}
            {readinessCardState === 'ready' && (
              <ReadinessScoreCardV1_2
                readinessComponents={readinessComponents}
                readinessData={readinessData}
                isRealData={isReadinessRealData}
                locked={!hasReadinessData}
                onPress={handleReadinessClick}
              />
            )}
          </>
        );
      }
      case 'plan':
        return planLoading && !zoneData ? (
          <CardLoadingSkeleton title="Plan" />
        ) : (
          <PlanTile
            todayPlanned={zoneData?.todayPlanned ?? { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 }}
            todayCompleted={zoneData?.todayCompleted ?? { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 }}
            locked={planLoading && !zoneData}
            onPress={() => { reloadFromCacheOnly(); setShowPlanDetails(true); }}
          />
        );
      case 'stress': {
        const hasStressData = stressV1_4Score > 0;
        const stressCardState = deriveCardState(
          stressStateLoading,
          error,
          hasStressData ? stressV1_4Score : null,
          permissionState
        );
        const stressEmptyReason = getEmptyReason(error, permissionState, 'no_data');
        return (
          <>
            {stressCardState === 'loading' && <CardLoadingSkeleton title="Stress" />}
            {stressCardState === 'empty' && (
              <CardEmptyState reason={stressEmptyReason} onRetry={refetch} />
            )}
            {stressCardState === 'ready' && (
              <StressCardV1_4
                stressScore={stressV1_4Score}
                timestamp={stressV1_4Timestamp}
                isRealData={stressData?.isRealData}
                locked={!hasStressData}
                onPress={handleStressClick}
              />
            )}
          </>
        );
      }
      case 'physicalEffort': {
        const hasPhysicalEffortData = physicalEffortData &&
          physicalEffortData.todayPctOfBaseline !== undefined &&
          physicalEffortData.todayPctOfBaseline !== null;
        const physicalEffortCardState = deriveCardState(
          physicalEffortLoading,
          physicalEffortError,
          hasPhysicalEffortData ? physicalEffortData : null,
          permissionState
        );
        const physicalEffortEmptyReason = getEmptyReason(physicalEffortError, permissionState, 'no_data');
        return (
          <>
            {physicalEffortCardState === 'loading' && <CardLoadingSkeleton title="Physical Effort" />}
            {physicalEffortCardState === 'empty' && (
              <CardEmptyState
                reason={physicalEffortEmptyReason}
                onRetry={refreshPhysicalEffort}
              />
            )}
            {physicalEffortCardState === 'ready' && (
              <PhysicalEffortCard
                data={physicalEffortData}
                locked={!hasPhysicalEffortData}
                onPress={handlePhysicalEffortClick}
                pace={physicalEffortPace ?? undefined}
              />
            )}
          </>
        );
      }
      case 'trainingLoad': {
        const trainingLoadLoadingState = trainingLoadLoading ||
          (!trainingLoadInitialized && !trainingLoadError && !trainingLoadTimedOut);
        const trainingLoadErrorState = trainingLoadError || (trainingLoadTimedOut ? 'Loading timed out' : null);
        const hasTrainingLoadData = trainingLoadMetrics !== null && trainingLoadMetrics !== undefined;
        const trainingLoadCardState = deriveCardState(
          trainingLoadLoadingState,
          trainingLoadErrorState,
          hasTrainingLoadData ? trainingLoadMetrics : null,
          permissionState
        );
        const trainingLoadEmptyReason = trainingLoadTimedOut ? 'timeout' : getEmptyReason(trainingLoadErrorState, permissionState, 'no_data');
        return (
          <>
            {trainingLoadCardState === 'loading' && <CardLoadingSkeleton title="Training Load" />}
            {trainingLoadCardState === 'empty' && (
              <CardEmptyState reason={trainingLoadEmptyReason} onRetry={() => initializeTrainingLoad()} />
            )}
            {trainingLoadCardState === 'ready' && (
              <TrainingLoadScoreCard
                trainingLoadMetrics={trainingLoadMetrics}
                locked={!trainingLoadMetrics || (trainingLoadMetrics.acuteLoad === 0 && trainingLoadMetrics.chronicLoad === 0)}
                onPress={handleTrainingLoadClick}
              />
            )}
          </>
        );
      }
      case 'majesticAge': {
        const hasMajesticAgeData = majesticAgeV1_2Result &&
          majesticAgeV1_2Result.ageNow !== undefined &&
          majesticAgeV1_2Result.ageNow !== null;
        const majesticAgeCardState = deriveCardState(
          majesticAgeV1_2Loading,
          majesticAgeV1_2Error,
          hasMajesticAgeData ? majesticAgeV1_2Result : null,
          permissionState
        );
        const majesticAgeEmptyReason = getEmptyReason(majesticAgeV1_2Error, permissionState, 'no_data');
        return (
          <>
            {majesticAgeCardState === 'loading' && <CardLoadingSkeleton title="Majestic Age" />}
            {majesticAgeCardState === 'empty' && (
              <CardEmptyState reason={majesticAgeEmptyReason} onRetry={refreshMajesticAge} />
            )}
            {majesticAgeCardState === 'ready' && (
              <MajesticAgeScoreCardV1_2
                paceResult={majesticAgeV1_2Result}
                locked={!hasMajesticAgeData}
                onPress={handleMajesticAgeClick}
              />
            )}
          </>
        );
      }
      case 'fitness': {
        const hasFitnessData = fitnessScore !== undefined && fitnessScore !== null && fitnessScore > 0;
        const fitnessCardState = deriveCardState(
          fitnessLoading,
          fitnessError,
          hasFitnessData ? fitnessScore : null,
          permissionState
        );
        const fitnessEmptyReason = getEmptyReason(fitnessError, permissionState, 'no_data');
        return (
          <>
            {fitnessCardState === 'loading' && <CardLoadingSkeleton title="Fitness" />}
            {fitnessCardState === 'empty' && (
              <CardEmptyState reason={fitnessEmptyReason} onRetry={refreshFitnessData} />
            )}
            {fitnessCardState === 'ready' && (
              <FitnessScoreCard
                fitnessScore={fitnessScore}
                fitnessBand={fitnessBand}
                vo2Max={vo2MaxValue}
                isRealData={fitnessIsRealData}
                locked={!hasFitnessData}
                onPress={handleFitnessClick}
              />
            )}
          </>
        );
      }
      default:
        return null;
    }
  };

  if (error) {
    return <ErrorState error={error} onRetry={refetch} />;
  }

  const variant = getBackgroundVariant();

  return (
    <>
      <View style={styles.container}>
        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomTabPadding ?? 0 }]}
          showsVerticalScrollIndicator={false}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: false }
          )}
          scrollEventThrottle={16}
        >
          {/* Header section with background image */}
          <View style={styles.headerSection}>
            {/* Background container - absolute, doesn't affect layout */}
            <View style={styles.backgroundContainer}>
              <Image 
                source={BACKGROUND_IMAGES[variant]}
                style={styles.headerBackgroundImage}
                resizeMode="cover"
              />
              <LinearGradient
                colors={['transparent', '#000000']}
                style={styles.gradientOverlay}
              />
            </View>
            <DebugRawTextGuard label="HealthMetrics.Header">
              <HealthHeader
                onProfilePress={() => setShowProfile(true)}
                onRefreshPress={handleRefresh}
                isRefreshing={isRefreshing}
              />
            </DebugRawTextGuard>
            
            <DebugRawTextGuard label="HealthMetrics.SignalRings">
              
              <SignalRingRow
                tileOrder={shouldShowBanner ? NO_SLEEP_TILE_ORDER : DEFAULT_TILE_ORDER}
                sleep={enhancedMetrics?.sleep
                  ? { score: enhancedMetrics.sleep, onPress: handleSleepClick }
                  : { score: 0, locked: true }
                }
                readiness={enhancedMetrics?.readiness
                  ? { score: enhancedMetrics.readiness, onPress: handleReadinessClick }
                  : { score: 0, locked: true }
                }
                stress={stressV1_4Score
                  ? { score: stressV1_4Score, onPress: handleStressClick }
                  : { score: 0, locked: true }
                }
                physicalEffort={physicalEffortData
                  ? {
                      displayValue: physicalEffortPace?.timeNormalizedPct ?? physicalEffortData.todayValue ?? 0,
                      fillPercent: physicalEffortPace
                        ? Math.min(physicalEffortPace.timeNormalizedPct, 100)
                        : physicalEffortData.todayPctOfBaseline ?? 0,
                      onPress: handlePhysicalEffortClick,
                    }
                  : { displayValue: 0, fillPercent: 0, locked: true }
                }
                plan={planRing}
                trainingLoad={trainingLoadMetrics
                  ? { score: calculateTrainingLoadRingFill(trainingLoadMetrics.loadRatio || 0), onPress: handleTrainingLoadClick }
                  : { score: 0, locked: true }
                }
                aging={majesticAgeV1_2Result?.ageNow
                  ? { score: Math.round(majesticAgeV1_2Result.ageNow.ageYears || 0), onPress: handleMajesticAgeClick }
                  : { score: 0, locked: true }
                }
                symptomRadar={symptomRadarData?.radarScore
                  ? { score: symptomRadarData.radarScore, onPress: handleSymptomRadarClick }
                  : { score: 0, locked: true }
                }
                fitness={enhancedMetrics?.fitnessScore
                  ? { score: enhancedMetrics.fitnessScore, onPress: handleFitnessClick }
                  : { score: 0, locked: true }
                }
              />
            </DebugRawTextGuard>
          </View>
          
          {/* Cards on black, close to rings */}
          <View style={styles.cardsSection}>
            <DebugRawTextGuard label="HealthMetrics.Cards">
          
          {/* Data availability checks for CardState and Banner */}
          {/* CRITICAL: Define these before banner so both banner and cards use same logic */}
          {(() => {
            // Data availability: require real sleep (watch worn overnight) for Sleep and Readiness
            const hasSleepData = sleepScoreComponents && 
              sleepScoreComponents.final !== undefined &&
              sleepScoreComponents.final !== null &&
              isSleepScoreRealData;
            
            const hasReadinessData = readinessComponents && 
              readinessComponents.final !== undefined && 
              readinessComponents.final !== null &&
              !isNaN(readinessComponents.final) &&
              isSleepScoreRealData;
            
            const hasStressData = stressV1_4Score > 0;
            
            const requiredSignals = [
              hasSleepData,
              hasReadinessData,
              hasStressData,
            ];
            const anyRequiredSignalMissing = requiredSignals.some(s => !s);
            
            // Debug logging
            console.log('[Banner Check]', {
              hasSleepData,
              hasReadinessData,
              hasStressData,
              sleepScoreComponents: !!sleepScoreComponents,
              readinessComponents: !!readinessComponents,
              stressV1_4Score,
              anyRequiredSignalMissing,
            });
            
            // NOTE: permissionState === 'denied' is overloaded and represents:
            // - Verification completed
            // - Data fetch is not possible
            // This may be due to denied permissions OR no available data OR other errors.
            // The banner represents a terminal 'no data available' state, not a pure permission denial.
            // This is a UX compromise - we use a single generic banner for multiple failure modes.
            // TODO: Consider separating authorization status from data availability in future refactor.
            
            // Banner visibility uses component-level shouldShowBanner (same as tile order trigger).

            if (shouldShowBanner) {
              console.log('[BANNER_DEBUG] BANNER SHOWN — reason:', permissionState === 'denied' ? 'permissions_denied' : 'data_missing', { loading, hasSleepData, hasReadinessData, hasStressData, anyRequiredSignalMissing });
            }
            
            return shouldShowBanner ? (
              <View style={styles.noDataBanner}>
                <Text style={styles.bannerTitle}>No Overnight Data</Text>
                <Text style={styles.bannerText}>
                  Wear your Apple Watch during sleep to unlock insights.
                </Text>
                <View style={styles.bannerLinks}>
                  <TouchableOpacity
                    style={styles.bannerLinkTouchable}
                    onPress={() => {
                      Alert.alert(
                        'Check Health Access',
                        'Open Health settings → Data Access & Devices → Majestic, then enable all permissions.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Continue',
                            onPress: async () => {
                              try {
                                // iOS 18+: Settings > Apps > Health
                                await Linking.openURL('App-prefs:com.apple.Health');
                              } catch (err) {
                                // Fallback: older iOS Settings → Health
                                try {
                                  await Linking.openURL('App-prefs:HEALTH');
                                } catch (err2) {
                                  // Final fallback: open app's own settings page
                                  Linking.openSettings().catch(() => {
                                    console.log('[HealthMetrics] Could not open Settings');
                                  });
                                }
                              }
                            },
                          },
                        ]
                      );
                    }}
                  >
                    <Text style={styles.bannerLinkText}>Check Health Access</Text>
                  </TouchableOpacity>
                  <Text style={styles.bannerLinkSeparator}> · </Text>
                  <TouchableOpacity
                    style={styles.bannerLinkTouchable}
                    onPress={async () => {
                      try {
                        await refetch({ forceRefresh: true });
                      } catch (err) {
                        console.error('Refetch failed:', err);
                      }
                    }}
                  >
                    <Text style={styles.bannerLinkText}>Refresh</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null;
          })()}
          
          {/* Nine cards: single list, order from cardOrder; filter before map to avoid empty wrappers */}
          {cardOrder.filter((id) => isCardVisible(id)).map((id) => (
            <React.Fragment key={id}>
              <View style={styles.cardContainer}>
                {renderCard(id)}
              </View>
              {id === 'readiness' && (
                <>
                  {showMicroActions && dailyPlan && dailyPlan.micro_actions && (
                    <MicroActionsSection key={planRev} microActions={dailyPlan.micro_actions} />
                  )}
                  {homeStage !== 'final' && (
                    <ProgressiveTile stage={homeStage} onPress={handleTilePress} />
                  )}
                  {homeStage === 'final' && dailyPlan && (
                    <View style={styles.cardContainer}>
                      <FullHealthPlan plan={dailyPlan} />
                    </View>
                  )}
                </>
              )}
            </React.Fragment>
          ))}
          
          {/* Advanced Section Toggle */}
            <TouchableOpacity 
              style={styles.advancedToggle}
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setShowAdvanced(!showAdvanced);
              }}
              activeOpacity={0.6}
            >
              <View style={[styles.advancedChevron, showAdvanced && styles.advancedChevronExpanded]} />
            </TouchableOpacity>

          {/* Advanced Section (collapsed by default) */}
          {showAdvanced && (
            <>
              {/* 9. Health Stability Monitor */}
              {enhancedMetrics && (
                <View style={styles.cardContainer}>
                  <StabilityScoreCard 
                    stabilityScore={enhancedMetrics.stabilityScore || 0}
                    stabilityBand={stabilityBand || 'Unknown'}
                    isRealData={true}
                    onPress={() => setShowStabilityDetails(true)}
                  />
                </View>
              )}
            
              {/* Strain */}
              {shouldShowStrainCard ? (
                <View style={styles.cardContainer}>
                  <StrainScoreCard 
                    strainScore={metrics?.strain ?? 0}
                  />
                </View>
              ) : null}
            
              {/* Readiness (Original) - moved to bottom */}
              {readinessComponents && (
                <View style={styles.cardContainer}>
                  <ReadinessScoreCard 
                    readinessComponents={readinessComponents}
                    isRealData={isReadinessRealData}
                    onPress={() => setShowReadinessDetails(true)}
                  />
                </View>
              )}
            
              {/* Stress (Original) - moved to bottom */}
              {stressData && stressData.stressScore !== undefined && (
                <View style={styles.cardContainer}>
                  <StressScoreCard 
                    stressScore={stressData.stressScore}
                    isRealData={stressData.isRealData}
                    onPress={() => setShowStressDetails(true)}
                  />
                </View>
              )}
            
              {/* Stress v1.2 - moved to bottom */}
              {stressData && stressData.stressScore !== undefined && (
                <View style={styles.cardContainer}>
                  <StressCardV1_2 
                    stressScore={stressV1_2Score}
                    isRealData={stressData.isRealData}
                    onPress={() => setShowStressDetailsV1_2(true)}
                  />
                </View>
              )}
            
              {/* Stress v1.3 - moved to bottom */}
              {stressData && stressData.stressScore !== undefined && (
                <View style={styles.cardContainer}>
                  <StressCardV1_3 
                    stressScore={stressV1_3Score}
                    isRealData={stressData.isRealData}
                    onPress={() => setShowStressDetailsV1_3(true)}
                  />
                </View>
              )}
            
              <RefreshButton onPress={handleRefresh} />
              
              <HealthFooter onUploadPress={onUploadPress} />
            </>
          )}
            </DebugRawTextGuard>
          </View>
        </ScrollView>
      </View>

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

      <PlanScreen
        visible={showPlanDetails}
        onClose={() => setShowPlanDetails(false)}
        planId={planState?.planId ?? 'feel_better'}
        planState={planState}
        zoneData={zoneData}
        onSavePlan={savePlan}
        getRecommendedTargets={getRecommendedTargets}
        resetToRecommended={resetToRecommended}
        onRefetch={refetchPlan}
      />

      {sleepScoreComponents && (
        <SleepScoreDetailsScreen
          sleepScoreComponents={sleepScoreComponents}
          sleepMetrics={metrics}
          stabilityData={stabilityState.data}
          visible={showSleepDetails}
          onClose={() => setShowSleepDetails(false)}
        />
      )}

      <TrainingLoadScoreDetailsScreen
        trainingLoadMetrics={trainingLoadMetrics}
        visible={showTrainingLoadDetails}
        onClose={() => setShowTrainingLoadDetails(false)}
      />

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

      <SymptomRadarDetailsScreen
        radarData={symptomRadarData}
        visible={showSymptomRadarDetails}
        onClose={() => setShowSymptomRadarDetails(false)}
      />

      <PhysicalEffortDetailsScreen
        visible={showPhysicalEffortDetails}
        onClose={() => setShowPhysicalEffortDetails(false)}
        data={physicalEffortData}
        activitySummary={physicalEffortActivitySummary}
        planData={physicalEffortFromPlan ?? undefined}
        pace={physicalEffortPace ?? undefined}
      />

      <MajesticAgeDetailsScreenV1_2
        paceResult={majesticAgeV1_2Result}
        visible={showMajesticAgeDetailsV1_2}
        onClose={() => setShowMajesticAgeDetailsV1_2(false)}
        onForceRefresh={forceRefreshMajesticAge}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  headerSection: {
  },
  backgroundContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 900,
  },
  headerBackgroundImage: {
    width: '100%',
    height: '100%',
  },
  gradientOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 270,
  },
  cardsSection: {
    backgroundColor: 'transparent',
    paddingTop: 8,
  },
  cardContainer: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  noDataBanner: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  bannerIcon: {
    fontSize: 24,
    marginBottom: 8,
  },
  bannerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  bannerText: {
    fontSize: 15,
    color: '#FFFFFF',
    lineHeight: 21,
    marginBottom: 16,
  },
  bannerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerLinkTouchable: {
    paddingVertical: 4,
  },
  bannerLinkText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    textDecorationLine: 'underline',
  },
  bannerLinkSeparator: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.3)',
  },
  advancedToggle: {
    alignSelf: 'center',
    paddingVertical: 16,
    paddingHorizontal: 44,
  },
  advancedChevron: {
    width: 6,
    height: 6,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#2C2C2E',
    transform: [{ rotate: '-45deg' }],
  },
  advancedChevronExpanded: {
    transform: [{ rotate: '45deg' }],
  },
});

export default HealthMetricsComponent;
