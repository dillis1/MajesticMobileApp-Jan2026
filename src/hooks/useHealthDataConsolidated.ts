import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { HealthDataState, HealthMetrics, SleepScoreComponents, StressScoreComponents, ReadinessData, ReadinessComponents } from '../types/health';
import { StressData } from '../services/StressService';
import HealthKitService from '../services/HealthKitBridge';
import { HealthKitAuthorizationError } from '../services/HealthKitErrors';
import { SleepScoreService } from '../services/SleepScoreService';
import { StressService } from '../services/StressService';
import { StressScoreHistoryService } from '../services/StressScoreHistoryService';
import { SleepScoreHistoryService } from '../services/SleepScoreHistoryService';
import { ReadinessScoreHistoryService } from '../services/ReadinessScoreHistoryService';
import { ReadinessBaselineService } from '../services/ReadinessBaselineService';
import { getFinalizationEntry, setFinalizationEntry, isNoDataSentinel, NO_DATA_SENTINEL } from '../services/FinalizationService';
import { computeSleepForDate } from '../services/SleepFinalizationService';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import AnalyticsService from '../services/AnalyticsService';

export type PermissionState = 'checking' | 'granted' | 'denied' | 'not_requested';

/** Banner-input snapshot: mirror HealthMetrics hasSleepData / hasReadinessData / hasStressData and isSleepScoreRealData. */
function bannerSnapshot(
  loading: boolean,
  sleepScoreComponents: SleepScoreComponents | null,
  readinessComponents: ReadinessComponents | null,
  stressScore: number,
  sleepDuration: number
): { loading: boolean; sleepPresent: boolean; readinessPresent: boolean; stressPresent: boolean } {
  const isSleepScoreRealData = sleepDuration > 0;
  const sleepPresent = !!(sleepScoreComponents && sleepScoreComponents.final != null && isSleepScoreRealData);
  const readinessPresent = !!(readinessComponents && readinessComponents.final != null && !isNaN(readinessComponents.final) && isSleepScoreRealData);
  const stressPresent = stressScore > 0;
  return { loading, sleepPresent, readinessPresent, stressPresent };
}

interface DetailedSleepStats {
  coreSleep: number;
  asleepSleep: number;
  deepSleep: number;
  remSleep: number;
  awakeTime: number;
  timeInBed: number;
  sleepEfficiency: number;
  sleepStartTime: string;
  sleepEndTime: string;
  sleepStartDate: string;
  sleepEndDate: string;
  awakenings: number;
  rawSamples?: any[];
  // Gap repair status
  sleepCompleteness?: 'complete' | 'repaired' | 'incomplete';
  repairedMinutes?: number;
  sourceType?: string;
}

interface UseHealthDataReturn extends HealthDataState {
  permissionState: PermissionState;
  requestPermissions: () => Promise<boolean>;
  resetPermissions: () => void;
  refetch: (options?: { forceRefresh?: boolean }) => Promise<void>;
}

export const useHealthDataConsolidated = (): UseHealthDataReturn => {
  const [state, setState] = useState<HealthDataState>({
    metrics: null,
    readinessComponents: null,
    sleepScoreComponents: null,
    stressScoreComponents: null,
    stressData: null,
    readinessData: null,
    symptomRadarData: null,
    loading: true, // ✅ Start with loading: true for instant spinner display
    error: null,
  });

  const [permissionState, setPermissionState] = useState<PermissionState>('not_requested');
  const isMountedRef = useRef(true);
  const currentRequestIdRef = useRef<string | null>(null);

  // Cleanup function to prevent state updates on unmounted component
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const updateState = useCallback((updates: Partial<HealthDataState> | ((prev: HealthDataState) => Partial<HealthDataState>)) => {
    if (isMountedRef.current) {
      setState(prev => {
        const updatesObj = typeof updates === 'function' ? updates(prev) : updates;
        return { ...prev, ...updatesObj };
      });
    }
  }, []);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    try {
      setPermissionState('checking');
      
      // Check if HealthKit is available
      const isAvailable = await HealthKitService.isAvailable();
      if (!isAvailable) {
        setPermissionState('denied');
        updateState({ error: 'HealthKit is not available on this device' });
        return false;
      }

      // Initialize HealthKit with permissions (may return error even if granted - this is normal!)
      await HealthKitService.initialize(HEALTH_PERMISSIONS);

      // Wait for user to respond
      await new Promise<void>(resolve => setTimeout(resolve, 3000));

      // IMPORTANT: Verify permissions by actually fetching data
      const canFetchData = await HealthKitService.verifyPermissions();
      
      if (canFetchData) {
        setPermissionState('granted');
        return true;
      } else {
        setPermissionState('denied');
        updateState({ 
          error: 'HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic' 
        });
        return false;
      }
    } catch (error) {
      console.error('Permission request failed:', error);
      setPermissionState('denied');
      updateState({ error: 'Permission request failed' });
      return false;
    }
  }, [updateState]);

  const resetPermissions = useCallback(() => {
    setPermissionState('not_requested');
    updateState({ error: null });
  }, [updateState]);

  const calculateStressScore = useCallback(async (): Promise<StressData> => {
    try {
      // Fetch real data from HealthKit with proper error handling
      const [heartRate, hrv, temperature, steps] = await Promise.allSettled([
        HealthKitService.getHeartRate().catch(() => 0),
        HealthKitService.getHeartRateVariability().catch(() => 0),
        HealthKitService.getBodyTemperature().catch(() => 0),
        HealthKitService.getSteps().catch(() => 0),
      ]);

      const heartRateValue = heartRate.status === 'fulfilled' ? heartRate.value : 0;
      const hrvValue = hrv.status === 'fulfilled' ? hrv.value : 0;
      const temperatureValue = temperature.status === 'fulfilled' ? temperature.value : 0;
      const stepsValue = steps.status === 'fulfilled' ? steps.value : 0;

      // Log which data we have
      if (heartRateValue > 0) {
      }
      if (hrvValue > 0) {
      }
      if (temperatureValue > 0) {
      }
      if (stepsValue > 0) {
      }

      const stressData = StressService.calculateStressScore(
        heartRateValue,
        hrvValue,
        temperatureValue,
        stepsValue
      );

      if (!stressData.isRealData) {
      }

      return stressData;
    } catch (error) {
      console.error('Stress score calculation failed:', error);
      // Return zero score when calculation fails
      return StressService.calculateStressScore(0, 0, 0, 0);
    }
  }, []);

  const fetchHealthData = useCallback(async (forceRefresh?: boolean): Promise<void> => {
    const runId = `health-${Date.now()}`;
    const start = Date.now();
    currentRequestIdRef.current = runId; // Track current request to prevent race conditions
    console.log('[BANNER_TRACE] fetchHealthData START', { runId, forceRefresh: !!forceRefresh });

    if (!isMountedRef.current) return;

    updateState({ loading: true, error: null });

    try {
      // Check permissions
      if (permissionState === 'not_requested' || permissionState === 'denied') {
        const permissionsStart = Date.now();
        console.log(`[TIMING] requestPermissions started at ${Date.now() - start}ms`);
        const hasPermissions = await requestPermissions();
        console.log(`[TIMING] requestPermissions took ${Date.now() - permissionsStart}ms (total: ${Date.now() - start}ms)`);
        if (!hasPermissions) {
          console.log('[BANNER_DEBUG] loading=false PATH: permissions denied');
          updateState({ loading: false, error: 'HealthKit permissions required' });
          return;
        }
      } else {
        console.log(`[TIMING] Permissions already granted, skipping requestPermissions`);
      }

      // Check HealthKit availability
      const availabilityStart = Date.now();
      const isAvailable = await HealthKitService.isAvailable();
      console.log(`[TIMING] isAvailable took ${Date.now() - availabilityStart}ms`);
      if (!isAvailable) {
        throw new Error('HealthKit is not available on this device');
      }

      // Cache-first: check FinalizationService for Sleep+Readiness (skip cache when forceRefresh)
      const todayStr = ReadinessScoreHistoryService.getTodayDateString();
      const cachedEntry = await getFinalizationEntry(todayStr);

      // If cache hit and not forcing refresh: hydrate Sleep+Readiness immediately so tiles show instantly (don't wait for stress/basic)
      if (cachedEntry && !forceRefresh && isMountedRef.current && currentRequestIdRef.current === runId) {
        const isEmpty = isNoDataSentinel(cachedEntry.sleepSummary);
        const cachedSleep = isEmpty ? null : (cachedEntry.sleepSummary as { sleepScoreComponents: SleepScoreComponents; detailedSleepData: DetailedSleepStats });
        const cachedReadiness = isNoDataSentinel(cachedEntry.readinessResults) ? null : (cachedEntry.readinessResults as { readinessComponents: ReadinessComponents; readinessData: ReadinessData });
        const cSleep = cachedSleep?.sleepScoreComponents ?? SleepScoreService.createEmptyComponents();
        const cDetailed = cachedSleep?.detailedSleepData ?? { coreSleep: 0, asleepSleep: 0, deepSleep: 0, remSleep: 0, awakeTime: 0, timeInBed: 0, sleepEfficiency: 0, sleepStartTime: 'N/A', sleepEndTime: 'N/A', sleepStartDate: 'N/A', sleepEndDate: 'N/A', awakenings: 0 };
        const cTotalHours = cDetailed.coreSleep + cDetailed.asleepSleep + cDetailed.deepSleep + cDetailed.remSleep;
        const cReadiness = cachedReadiness?.readinessComponents ?? null;
        const cReadinessData = cachedReadiness?.readinessData ?? null;
        const partialMetrics: HealthMetrics = {
          recovery: 0, strain: 0, sleep: cSleep?.final || 0, readiness: cReadiness?.final ?? 0,
          steps: 0, distance: 0, calories: 0, heartRate: 0, stressScore: 0, stabilityScore: 0,
          weight: 0, height: 0, bloodPressureSystolic: 120, bloodPressureDiastolic: 80,
          heartRateVariability: 0, bodyTemperature: 0, sleepDuration: cTotalHours, sleepStages: cDetailed.rawSamples || [],
          sleepDebt: 0, activityLoad: 0, restingHeartRate: 0,
          coreSleep: cDetailed.coreSleep, asleepSleep: cDetailed.asleepSleep, deepSleep: cDetailed.deepSleep, remSleep: cDetailed.remSleep,
          awakeTime: cDetailed.awakeTime, timeInBed: cDetailed.timeInBed, sleepEfficiency: cDetailed.sleepEfficiency,
          sleepStartTime: cDetailed.sleepStartTime, sleepEndTime: cDetailed.sleepEndTime, sleepStartDate: cDetailed.sleepStartDate, sleepEndDate: cDetailed.sleepEndDate, awakenings: cDetailed.awakenings,
        } as HealthMetrics;
        const snap1 = bannerSnapshot(true, cSleep, cReadiness, 0, cTotalHours);
        console.log('[BANNER_TRACE] update: first cache-hit merge', runId, snap1.loading, snap1.sleepPresent, snap1.readinessPresent, snap1.stressPresent);
        updateState({
          sleepScoreComponents: cSleep,
          detailedSleepData: cDetailed,
          readinessComponents: cReadiness,
          readinessData: cReadinessData,
          metrics: partialMetrics,
        });
        // Fall through — continue to Stress + basic metrics; loading=false set by cache-hit block after merge
      }

      // Start Stress and basic metrics (always). Sleep only when cache miss or forceRefresh.
      const stressPromise = calculateStressScore();
      let sleepPromise: Promise<{ hasData: boolean; episodeEnd: string | null; finalizeAt: string; sleepSummary: any }> | null = null;
      if (!cachedEntry || forceRefresh) {
        const sleepPromiseStart = Date.now();
        console.log(`[TIMING] ${forceRefresh ? 'Force refresh' : 'Cache miss'} - starting computeSleepForDate at ${sleepPromiseStart - start}ms`);
        sleepPromise = computeSleepForDate(todayStr);
      } else {
        console.log(`[TIMING] Cache hit for ${todayStr} - skipping Sleep compute`);
      }

      // Fetch all health data in parallel (runs concurrently with Sleep/Stress)
      // NOTE: HeartRate is extremely slow (12-13s), so we fetch it separately and don't block on it
      const basicMetricsStart = Date.now();
      
      // Wrap each call with timing and convert to Promise.allSettled format
      const timedCall = async (name: string, promise: Promise<any>) => {
        const callStart = Date.now();
        try {
          const value = await promise;
          const duration = Date.now() - callStart;
          console.log(`[TIMING] ${name} completed in ${duration}ms`);
          return { status: 'fulfilled' as const, value };
        } catch (error) {
          const duration = Date.now() - callStart;
          console.log(`[TIMING] ${name} failed in ${duration}ms`);
          return { status: 'rejected' as const, reason: error };
        }
      };
      
      // Fetch all other metrics (these complete in 1-5s)
      const fastMetricsResults = await Promise.all([
        timedCall('Steps', HealthKitService.getSteps()),
        timedCall('Distance', HealthKitService.getDistance()),
        timedCall('Calories', HealthKitService.getActiveCalories()),
        timedCall('Weight', HealthKitService.getWeight()),
        timedCall('Height', HealthKitService.getHeight()),
        timedCall('HRV', HealthKitService.getHeartRateVariability()),
        timedCall('BodyTemp', HealthKitService.getBodyTemperature()),
        timedCall('RHR', HealthKitService.getRestingHeartRate()),
        timedCall('BloodOxygen', HealthKitService.getBloodOxygen()),
        timedCall('WristTemp', HealthKitService.getWristTemperature()),
        timedCall('RespirationRate', HealthKitService.getRespirationRate()),
      ]);
      
      // HeartRate is not fetched (saves ~13s) - set to 0 since it's not used in calculations
      // Stress fetches its own heartRate, Readiness uses RHR, Sleep doesn't use it
      const heartRate = { status: 'fulfilled' as const, value: 0 };
      
      // Convert to Promise.allSettled format
      const [
        steps,
        distance,
        calories,
        weight,
        height,
        heartRateVariability,
        bodyTemperature,
        restingHeartRate,
        bloodOxygen,
        wristTemperature,
        respirationRate
      ] = fastMetricsResults;

      // Log raw HealthKit data for diagnostics (heartRate not fetched in fast loop, so 0)
      const stepsValueRaw = steps.status === 'fulfilled' ? steps.value : 0;
      const hrvValueRaw = heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0;
      const caloriesValue = calories.status === 'fulfilled' ? calories.value : 0;
      AnalyticsService.trackHealthKitRaw({
        heartRateBpm: 0,
        hrvMs: hrvValueRaw,
        stepsCount: stepsValueRaw,
        activeEnergyKcal: caloriesValue,
        hasError: false,
      });
      
      const totalBasicMetricsTime = Date.now() - basicMetricsStart;
      console.log(`[TIMING] Basic metrics (excluding slow HeartRate) took ${totalBasicMetricsTime}ms (total time from start: ${Date.now() - start}ms)`);

      // Declare variables outside try blocks so Readiness can access them
      let stressData: StressData | null = null;
      let sleepScoreComponents: SleepScoreComponents | null = null;
      let detailedSleepData: DetailedSleepStats | null = null;
      let totalSleepHours = 0;
      let sleepFinalizationResult: Awaited<ReturnType<typeof computeSleepForDate>> | null = null;

      // Process Stress immediately when it completes (fastest, ~1-2s)
      try {
        stressData = await stressPromise;
        
        // Calculate stressScoreComponents immediately
        const stressScoreComponents: StressScoreComponents = {
          hrContribution: stressData.stressScore * 0.3,
          hrvContribution: stressData.stressScore * 0.3,
          tempContribution: stressData.stressScore * 0.2,
          motionContribution: stressData.stressScore * 0.2,
          stressRaw: stressData.stressScore,
          stressScore: stressData.stressScore,
          stressBand: stressData.stressScore >= 80 ? 'high' : stressData.stressScore >= 60 ? 'medium' : 'low' as any,
        };

        // Build initial healthData with stress + basic metrics
        const basicHealthData: HealthMetrics = {
          recovery: 0,
          strain: 0,
          sleep: 0, // Will be updated when Sleep completes
          steps: steps.status === 'fulfilled' ? steps.value : 0,
          distance: distance.status === 'fulfilled' ? distance.value : 0,
          calories: calories.status === 'fulfilled' ? calories.value : 0,
          heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
          readiness: 0, // Will be updated when Readiness completes
          stressScore: stressData.stressScore,
          stabilityScore: 0,
          weight: weight.status === 'fulfilled' ? weight.value : 0,
          height: height.status === 'fulfilled' ? height.value : 0,
          bloodPressureSystolic: 120,
          bloodPressureDiastolic: 80,
          heartRateVariability: heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0,
          bodyTemperature: bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0,
          sleepDuration: 0, // Will be updated when Sleep completes
          sleepStages: [],
          sleepDebt: 0,
          activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
          restingHeartRate: restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0,
        };

        // Update state immediately with Stress data
        if (isMountedRef.current && currentRequestIdRef.current === runId) {
          console.log(`[PROGRESSIVE] Stress updated at ${Date.now()}`);
          updateState(prev => {
            const next = { ...prev, stressData, stressScoreComponents, ...(cachedEntry ? {} : { metrics: basicHealthData }) };
            const sleepDuration = next.metrics?.sleepDuration ?? 0;
            const snap = bannerSnapshot(true, next.sleepScoreComponents ?? null, next.readinessComponents ?? null, next.stressData?.stressScore ?? 0, sleepDuration);
            console.log('[BANNER_TRACE] update: stress-complete merge', runId, snap.loading, snap.sleepPresent, snap.readinessPresent, snap.stressPresent);
            return next;
          });
          
          // Save stress score to history (fire-and-forget)
          if (stressData.isRealData && stressData.stressScore > 0) {
            StressScoreHistoryService.saveStressScore({
              stressScore: stressData.stressScore,
              heartRate: stressData.heartRate,
              hrv: stressData.hrv,
              temperature: stressData.temperature,
              steps: stressData.steps,
            }).catch(error => {
              console.error('Failed to save stress score to history:', error);
            });
          }
        }
      } catch (error) {
        console.error('Stress calculation failed:', error);
        if (isMountedRef.current && currentRequestIdRef.current === runId) {
          updateState(prev => ({
            ...prev,
            stressData: null,
            stressScoreComponents: null,
          }));
        }
      }

      // Cache hit (and not force refresh): merge cached Sleep+Readiness with Stress + basic metrics, set state, done
      if (cachedEntry && !forceRefresh && isMountedRef.current && currentRequestIdRef.current === runId) {
        const isEmpty = isNoDataSentinel(cachedEntry.sleepSummary);
        const cachedSleep = isEmpty ? null : (cachedEntry.sleepSummary as { sleepScoreComponents: SleepScoreComponents; detailedSleepData: DetailedSleepStats });
        const cachedReadiness = isNoDataSentinel(cachedEntry.readinessResults) ? null : (cachedEntry.readinessResults as { readinessComponents: ReadinessComponents; readinessData: ReadinessData });

        const cSleepScoreComponents = cachedSleep?.sleepScoreComponents ?? SleepScoreService.createEmptyComponents();
        const cDetailedSleepData = cachedSleep?.detailedSleepData ?? {
          coreSleep: 0, asleepSleep: 0, deepSleep: 0, remSleep: 0, awakeTime: 0, timeInBed: 0, sleepEfficiency: 0,
          sleepStartTime: 'N/A', sleepEndTime: 'N/A', sleepStartDate: 'N/A', sleepEndDate: 'N/A', awakenings: 0,
        };
        const cTotalSleepHours = cDetailedSleepData.coreSleep + cDetailedSleepData.asleepSleep + cDetailedSleepData.deepSleep + cDetailedSleepData.remSleep;
        const cReadinessComponents = cachedReadiness?.readinessComponents ?? null;
        const cReadinessData = cachedReadiness?.readinessData ?? null;
        const cReadiness = cReadinessComponents?.final ?? 0;

        const sleepMetrics: Partial<HealthMetrics> = {
          sleep: cSleepScoreComponents?.final || 0,
          sleepDuration: cTotalSleepHours,
          sleepStages: cDetailedSleepData.rawSamples || [],
          coreSleep: cDetailedSleepData.coreSleep,
          asleepSleep: cDetailedSleepData.asleepSleep,
          deepSleep: cDetailedSleepData.deepSleep,
          remSleep: cDetailedSleepData.remSleep,
          awakeTime: cDetailedSleepData.awakeTime,
          timeInBed: cDetailedSleepData.timeInBed,
          sleepEfficiency: cDetailedSleepData.sleepEfficiency,
          sleepStartTime: cDetailedSleepData.sleepStartTime,
          sleepEndTime: cDetailedSleepData.sleepEndTime,
          sleepStartDate: cDetailedSleepData.sleepStartDate,
          sleepEndDate: cDetailedSleepData.sleepEndDate,
          awakenings: cDetailedSleepData.awakenings,
        };

        const finalMetrics: HealthMetrics = {
          recovery: 0,
          strain: 0,
          sleep: cSleepScoreComponents?.final || 0,
          steps: steps.status === 'fulfilled' ? steps.value : 0,
          distance: distance.status === 'fulfilled' ? distance.value : 0,
          calories: calories.status === 'fulfilled' ? calories.value : 0,
          heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
          readiness: cReadiness,
          stressScore: stressData?.stressScore || 0,
          stabilityScore: 0,
          weight: weight.status === 'fulfilled' ? weight.value : 0,
          height: height.status === 'fulfilled' ? height.value : 0,
          bloodPressureSystolic: 120,
          bloodPressureDiastolic: 80,
          heartRateVariability: heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0,
          bodyTemperature: bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0,
          sleepDuration: cTotalSleepHours,
          sleepStages: cDetailedSleepData.rawSamples || [],
          sleepDebt: 0,
          activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
          restingHeartRate: restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0,
          ...sleepMetrics,
        } as HealthMetrics;

        const snap3 = bannerSnapshot(false, cSleepScoreComponents, cReadinessComponents, stressData?.stressScore ?? 0, cTotalSleepHours);
        console.log('[BANNER_TRACE] update: second cache-hit merge', runId, snap3.loading, snap3.sleepPresent, snap3.readinessPresent, snap3.stressPresent);
        console.log(`[BANNER_DEBUG] loading=false PATH: cache hit (after Stress) — full merge, banner should NOT show`);
        updateState({
          sleepScoreComponents: cSleepScoreComponents,
          detailedSleepData: cDetailedSleepData,
          readinessComponents: cReadinessComponents,
          readinessData: cReadinessData,
          metrics: finalMetrics,
          loading: false,
        });
        return;
      }

      // Process Sleep when it completes (cache miss path)
      // If we have cachedEntry but no sleepPromise, we skipped the cache-hit block (e.g. runId
      // was overwritten by a newer fetch). Don't touch state — the current request will handle it.
      if (!sleepPromise) {
        return;
      }

      try {
        const sleepAwaitStart = Date.now();
        const sleepResult = await sleepPromise;
        const sleepAwaitTime = Date.now() - sleepAwaitStart;
        console.log(`[TIMING] Sleep promise resolved after ${sleepAwaitTime}ms`);
        sleepFinalizationResult = sleepResult;

        if (sleepResult.hasData && sleepResult.sleepSummary && !isNoDataSentinel(sleepResult.sleepSummary)) {
          const summary = sleepResult.sleepSummary as { sleepScoreComponents: SleepScoreComponents; detailedSleepData: DetailedSleepStats };
          sleepScoreComponents = summary.sleepScoreComponents;
          detailedSleepData = summary.detailedSleepData;
          totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep +
            detailedSleepData.deepSleep + detailedSleepData.remSleep;
        } else {
          sleepScoreComponents = SleepScoreService.createEmptyComponents();
          detailedSleepData = {
            coreSleep: 0, asleepSleep: 0, deepSleep: 0, remSleep: 0, awakeTime: 0, timeInBed: 0, sleepEfficiency: 0,
            sleepStartTime: 'N/A', sleepEndTime: 'N/A', sleepStartDate: 'N/A', sleepEndDate: 'N/A', awakenings: 0,
          };
          totalSleepHours = 0;
        }

        // Build sleep-related metrics
        const sleepMetrics: Partial<HealthMetrics> = {
          sleep: sleepScoreComponents?.final || 0,
          sleepDuration: totalSleepHours,
          sleepStages: detailedSleepData.rawSamples || [],
          coreSleep: detailedSleepData.coreSleep,
          asleepSleep: detailedSleepData.asleepSleep,
          deepSleep: detailedSleepData.deepSleep,
          remSleep: detailedSleepData.remSleep,
          awakeTime: detailedSleepData.awakeTime,
          timeInBed: detailedSleepData.timeInBed,
          sleepEfficiency: detailedSleepData.sleepEfficiency,
          sleepStartTime: detailedSleepData.sleepStartTime,
          sleepEndTime: detailedSleepData.sleepEndTime,
          sleepStartDate: detailedSleepData.sleepStartDate,
          sleepEndDate: detailedSleepData.sleepEndDate,
          awakenings: detailedSleepData.awakenings,
          sleepSourceType: (detailedSleepData.sourceType as any) ?? undefined,
          sleepCompleteness: detailedSleepData.sleepCompleteness,
          sleepRepairedMinutes: detailedSleepData.repairedMinutes,
        };

        // Update state immediately with Sleep data (preserve Stress and basic metrics)
        if (isMountedRef.current && currentRequestIdRef.current === runId && sleepScoreComponents && detailedSleepData) {
          const stateCommitStart = Date.now();
          console.log(`[TIMING] Sleep state update committing at ${stateCommitStart - start}ms`);
          console.log(`[PROGRESSIVE] Sleep state update - sleepScoreComponents:`, {
            exists: !!sleepScoreComponents,
            final: sleepScoreComponents?.final,
            timestamp: Date.now()
          });
          console.log(`[PROGRESSIVE] Sleep updated at ${Date.now()}`);
          updateState(prev => ({
            sleepScoreComponents,
            detailedSleepData: detailedSleepData || undefined,
            metrics: prev.metrics ? { ...prev.metrics, ...sleepMetrics } : {
              recovery: 0,
              strain: 0,
              sleep: sleepScoreComponents?.final || 0,
              steps: steps.status === 'fulfilled' ? steps.value : 0,
              distance: distance.status === 'fulfilled' ? distance.value : 0,
              calories: calories.status === 'fulfilled' ? calories.value : 0,
              heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
              readiness: 0,
              stressScore: prev.stressData?.stressScore || 0,
              stabilityScore: 0,
              weight: weight.status === 'fulfilled' ? weight.value : 0,
              height: height.status === 'fulfilled' ? height.value : 0,
              bloodPressureSystolic: 120,
              bloodPressureDiastolic: 80,
              heartRateVariability: heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0,
              bodyTemperature: bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0,
              sleepDuration: totalSleepHours,
              sleepStages: detailedSleepData?.rawSamples || [],
              sleepDebt: 0,
              activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
              restingHeartRate: restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0,
              ...sleepMetrics,
            } as HealthMetrics,
          }));
          
          const stateCommitTime = Date.now() - stateCommitStart;
          console.log(`[TIMING] Sleep state update committed in ${stateCommitTime}ms`);
          
          // Log when rendered to UI
          requestAnimationFrame(() => {
            console.log(`[TIMING] Sleep rendered to UI at ${Date.now() - start}ms`);
          });

          // Save sleep score to history (fire-and-forget) - ONLY HERE, remove duplicate later
          if (
            sleepScoreComponents &&
            sleepScoreComponents.final > 0 &&
            detailedSleepData &&
            detailedSleepData.sleepEndDate &&
            detailedSleepData.sleepEndDate !== 'N/A'
          ) {
            const dateOnly = detailedSleepData.sleepEndDate.split('T')[0];
            SleepScoreHistoryService.saveEntry({
              date: dateOnly,
              score: sleepScoreComponents.final,
              duration: totalSleepHours * 60,
              core_min: detailedSleepData.coreSleep > 0 ? Math.round(detailedSleepData.coreSleep * 60) : undefined,
              deep_min: detailedSleepData.deepSleep > 0 ? Math.round(detailedSleepData.deepSleep * 60) : undefined,
              rem_min: detailedSleepData.remSleep > 0 ? Math.round(detailedSleepData.remSleep * 60) : undefined,
            }).catch(err => console.error('Failed to save sleep history:', err));
          }
        }
      } catch (error) {
        console.error('Sleep calculation failed:', error);
        if (isMountedRef.current && currentRequestIdRef.current === runId) {
          updateState(prev => ({
            ...prev,
            sleepScoreComponents: null,
            detailedSleepData: undefined,
          }));
        }
        // Set defaults for Readiness calculation (variables already declared above)
        detailedSleepData = {
          coreSleep: 0,
          asleepSleep: 0,
          deepSleep: 0,
          remSleep: 0,
          awakeTime: 0,
          timeInBed: 0,
          sleepEfficiency: 0,
          sleepStartTime: 'N/A',
          sleepEndTime: 'N/A',
          sleepStartDate: 'N/A',
          sleepEndDate: 'N/A',
          awakenings: 0,
          rawSamples: [],
          sleepCompleteness: undefined,
          repairedMinutes: undefined,
          sourceType: undefined,
        };
        totalSleepHours = 0;
      }

      // Process Readiness when it completes (slowest, ~15-20s)
      // Skip when Sleep has no data — store NO_DATA_SENTINEL for both (per plan)
      let readinessComponents: ReadinessComponents | null = null;
      let readiness = 0;
      let readinessData: ReadinessData | null = null;

      if (!sleepFinalizationResult?.hasData) {
        // No sleep data: skip Readiness compute, will save NO_DATA_SENTINEL for both
        readinessComponents = null;
        readinessData = null;
      } else {
      try {
        // Create readiness data from real HealthKit data if we have relevant metrics
        const rhrValue = restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0;
        const hrvValue = heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0;
        const tempValue = bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0;
        
        let caloriesValue = 0;
        if (calories.status === 'fulfilled') {
          caloriesValue = calories.value || 0;
        }

        // Fetch historical Active Energy data for activity load calculations
        let load7 = 0;
        let load14 = 0;
        let load60_avg = 0;
        let metYesterday = 0;

        try {
          const dailyActiveEnergy = await HealthKitService.getDailyActiveEnergyTotals(14);
          const nonZeroValues = dailyActiveEnergy.filter(v => v > 0);
          
          if (dailyActiveEnergy.length > 0 && nonZeroValues.length > 0) {
            const last7Days = dailyActiveEnergy.slice(-7);
            load7 = last7Days.reduce((sum, val) => sum + val, 0);
            load14 = dailyActiveEnergy.reduce((sum, val) => sum + val, 0);
            load60_avg = load14 / dailyActiveEnergy.length;
            
            if (dailyActiveEnergy.length >= 2) {
              metYesterday = dailyActiveEnergy[dailyActiveEnergy.length - 2];
            } else if (dailyActiveEnergy.length === 1) {
              metYesterday = dailyActiveEnergy[0];
            } else {
              metYesterday = 0;
            }
          } else {
            if (caloriesValue > 0) {
              load7 = caloriesValue * 7;
              load14 = caloriesValue * 14;
              load60_avg = caloriesValue;
              metYesterday = caloriesValue;
            }
          }
        } catch (error) {
          console.error('❌ Error fetching historical Active Energy:', error);
          if (caloriesValue > 0) {
            load7 = caloriesValue * 7;
            load14 = caloriesValue * 14;
            load60_avg = caloriesValue;
            metYesterday = caloriesValue;
          }
        }

        // Always create readiness data if we have any metrics OR if we attempted to fetch Active Energy
        const hasAnyData = rhrValue > 0 || hrvValue > 0 || totalSleepHours > 0 || tempValue > 0 || caloriesValue > 0;
        
        if (hasAnyData || calories.status === 'fulfilled') {
          const { calculateReadinessV1_3 } = require('../services/ReadinessService');
          
          // Calculate Time to Nadir (TTN) from sleep HR data
          let ttnValue = 3.0;
          let ttnIsReal = false;
          if (detailedSleepData && detailedSleepData.sleepStartDate && detailedSleepData.sleepEndDate && 
              detailedSleepData.sleepStartDate !== 'N/A' && detailedSleepData.sleepEndDate !== 'N/A') {
            const calculatedTTN = await HealthKitService.calculateTTN(
              detailedSleepData.sleepStartDate,
              detailedSleepData.sleepEndDate
            );
            if (calculatedTTN !== null) {
              ttnValue = calculatedTTN;
              ttnIsReal = true;
            }
          }
          
          // Save tonight's metrics to baseline history (fire-and-forget)
          ReadinessBaselineService.saveNightlyMetrics({
            date: ReadinessScoreHistoryService.getTodayDateString(),
            rhr: rhrValue > 0 ? rhrValue : null,
            rmssd: hrvValue > 0 ? hrvValue : null,
            ttn: ttnIsReal ? ttnValue : null,
          }).catch(err => console.error('Failed to save nightly metrics:', err));
          
          // Get 14-day median baselines
          const baselines = await ReadinessBaselineService.getBaselines();
          
          const rhrBase = baselines.rhr ?? (rhrValue > 0 ? rhrValue : 60);
          const rmssdBase = baselines.rmssd ?? (hrvValue > 0 ? hrvValue : 40);
          const ttnBase = baselines.ttn ?? ttnValue;
          
          // Create readiness data from fetched metrics
          readinessData = {
            RHR_min: rhrValue > 0 ? rhrValue : 60,
            RHR_min_base: rhrBase,
            TTN: ttnValue,
            TTN_base: ttnBase,
            RMSSD: hrvValue > 0 ? hrvValue : 40,
            RMSSD_base: rmssdBase,
            sleep14: totalSleepHours > 0 ? totalSleepHours : 7.5,
            sleep60_median: totalSleepHours > 0 ? totalSleepHours : 7.5,
            debt7: 0,
            load7,
            load14,
            load60_avg,
            metYesterday,
            tempNight: tempValue > 0 ? tempValue : 36.7,
            tempBase: tempValue > 0 ? tempValue : 36.7,
          } as ReadinessData;
          
          // Recalculate readiness components from real data using v1.3
          readinessComponents = calculateReadinessV1_3(readinessData);
          readiness = readinessComponents?.final || 0;

          // Save readiness score to history (fire and forget)
          if (readiness > 0) {
            ReadinessScoreHistoryService.saveEntry({
              date: ReadinessScoreHistoryService.getTodayDateString(),
              score: readiness,
            }).catch(err => console.error('Failed to save readiness history:', err));
          }
        }
        
        // Save to FinalizationService for cache-first on next load — must await so cache
        // is persisted before user can force-close; otherwise second load misses cache
        if (sleepFinalizationResult && isMountedRef.current && currentRequestIdRef.current === runId) {
          const sleepSummary = sleepFinalizationResult.hasData && !isNoDataSentinel(sleepFinalizationResult.sleepSummary)
            ? sleepFinalizationResult.sleepSummary
            : NO_DATA_SENTINEL;
          const readinessResults = (readinessComponents && readinessData)
            ? { readinessComponents, readinessData }
            : NO_DATA_SENTINEL;
          try {
            await setFinalizationEntry({
              date: todayStr,
              episodeEnd: sleepFinalizationResult.episodeEnd,
              finalizeAt: sleepFinalizationResult.finalizeAt,
              sleepSummary,
              readinessResults,
            });
          } catch (err) {
            console.error('Failed to save FinalizationService:', err);
          }
        }

        // Update state with Readiness data (preserve Stress and Sleep data)
        if (isMountedRef.current && currentRequestIdRef.current === runId) {
          const snapSuccess = bannerSnapshot(false, sleepScoreComponents ?? null, readinessComponents, stressData?.stressScore ?? 0, totalSleepHours);
          console.log('[BANNER_TRACE] update: success path', runId, snapSuccess.loading, snapSuccess.sleepPresent, snapSuccess.readinessPresent, snapSuccess.stressPresent);
          console.log(`[PROGRESSIVE] Readiness updated at ${Date.now()}`);
          updateState(prev => {
            const readinessMetrics: Partial<HealthMetrics> = { readiness };
            const finalMetrics: HealthMetrics = prev.metrics ? {
              ...prev.metrics,
              ...readinessMetrics,
            } : {
              recovery: 0,
              strain: 0,
              sleep: sleepScoreComponents?.final || 0,
              steps: steps.status === 'fulfilled' ? steps.value : 0,
              distance: distance.status === 'fulfilled' ? distance.value : 0,
              calories: calories.status === 'fulfilled' ? calories.value : 0,
              heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
              readiness,
              stressScore: stressData?.stressScore || 0,
              stabilityScore: 0,
              weight: weight.status === 'fulfilled' ? weight.value : 0,
              height: height.status === 'fulfilled' ? height.value : 0,
              bloodPressureSystolic: 120,
              bloodPressureDiastolic: 80,
              heartRateVariability: heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0,
              bodyTemperature: bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0,
              sleepDuration: totalSleepHours,
              sleepStages: detailedSleepData?.rawSamples || [],
              sleepDebt: 0,
              activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
              restingHeartRate: restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0,
              coreSleep: detailedSleepData?.coreSleep || 0,
              asleepSleep: detailedSleepData?.asleepSleep || 0,
              deepSleep: detailedSleepData?.deepSleep || 0,
              remSleep: detailedSleepData?.remSleep || 0,
              awakeTime: detailedSleepData?.awakeTime || 0,
              timeInBed: detailedSleepData?.timeInBed || 0,
              sleepEfficiency: detailedSleepData?.sleepEfficiency || 0,
              sleepStartTime: detailedSleepData?.sleepStartTime || 'N/A',
              sleepEndTime: detailedSleepData?.sleepEndTime || 'N/A',
              sleepStartDate: detailedSleepData?.sleepStartDate || 'N/A',
              sleepEndDate: detailedSleepData?.sleepEndDate || 'N/A',
              awakenings: detailedSleepData?.awakenings || 0,
              sleepSourceType: detailedSleepData?.sourceType ? (detailedSleepData.sourceType as any) : undefined,
              sleepCompleteness: detailedSleepData?.sleepCompleteness,
              sleepRepairedMinutes: detailedSleepData?.repairedMinutes,
              bloodOxygen: bloodOxygen.status === 'fulfilled' ? bloodOxygen.value : undefined,
              wristTemperature: wristTemperature.status === 'fulfilled' ? wristTemperature.value : undefined,
              respirationRate: respirationRate.status === 'fulfilled' ? respirationRate.value : undefined,
            };
            
            return {
              metrics: finalMetrics,
              readinessComponents,
              readinessData,
              loading: false, // Set loading to false only after Readiness completes
            };
          });
          console.log('[BANNER_DEBUG] loading=false PATH: success — Sleep+Readiness+Stress complete, banner should NOT show');
        }
      } catch (readinessError) {
        console.error('Readiness calculation failed:', readinessError);
        // Set readiness to null but preserve Sleep/Stress data
        if (isMountedRef.current && currentRequestIdRef.current === runId) {
          console.log('[BANNER_DEBUG] loading=false PATH: Readiness error catch — Sleep ok, Readiness failed, will likely show banner');
          updateState(prev => {
            const next = { ...prev, readinessComponents: null, readinessData: null, loading: false };
            const sleepDuration = next.metrics?.sleepDuration ?? 0;
            const snap = bannerSnapshot(next.loading, next.sleepScoreComponents ?? null, next.readinessComponents ?? null, next.stressData?.stressScore ?? 0, sleepDuration);
            console.log('[BANNER_TRACE] update: readiness catch', runId, snap.loading, snap.sleepPresent, snap.readinessPresent, snap.stressPresent);
            return next;
          });
        }
      }
      }

      // Save to FinalizationService when we skipped Readiness (no sleep data)
      if (sleepFinalizationResult && !sleepFinalizationResult.hasData && isMountedRef.current && currentRequestIdRef.current === runId) {
        try {
          await setFinalizationEntry({
            date: todayStr,
            episodeEnd: sleepFinalizationResult.episodeEnd,
            finalizeAt: sleepFinalizationResult.finalizeAt,
            sleepSummary: NO_DATA_SENTINEL,
            readinessResults: NO_DATA_SENTINEL,
          });
        } catch (err) {
          console.error('Failed to save FinalizationService:', err);
        }
      }

      // Update state when we skipped Readiness (no sleep)
      if (!sleepFinalizationResult?.hasData && isMountedRef.current && currentRequestIdRef.current === runId) {
        console.log('[BANNER_DEBUG] loading=false PATH: no sleep data — skipped Readiness, expected banner');
        updateState(prev => {
          const next = { ...prev, readinessComponents: null, readinessData: null, loading: false };
          const sleepDuration = next.metrics?.sleepDuration ?? 0;
          const snap = bannerSnapshot(next.loading, next.sleepScoreComponents ?? null, next.readinessComponents ?? null, next.stressData?.stressScore ?? 0, sleepDuration);
          console.log('[BANNER_TRACE] update: no-sleep path', runId, snap.loading, snap.sleepPresent, snap.readinessPresent, snap.stressPresent);
          return next;
        });
      }
    } catch (error) {
      console.error('Health data fetch failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch health data';
      
      if (isMountedRef.current && currentRequestIdRef.current === runId) {
        console.log('[BANNER_DEBUG] loading=false PATH: outer catch — unhandled error, will show banner. error:', errorMessage);
        // Preserve existing state when updating error (don't overwrite progressive updates)
        updateState(prev => {
          const next = { ...prev, error: errorMessage, loading: false };
          const sleepDuration = next.metrics?.sleepDuration ?? 0;
          const snap = bannerSnapshot(next.loading, next.sleepScoreComponents ?? null, next.readinessComponents ?? null, next.stressData?.stressScore ?? 0, sleepDuration);
          console.log('[BANNER_TRACE] update: outer catch', runId, snap.loading, snap.sleepPresent, snap.readinessPresent, snap.stressPresent);
          return next;
        });
        
        // Only show alert for non-permission errors
        if (!(error instanceof HealthKitAuthorizationError)) {
          Alert.alert('Error', errorMessage);
        }
      }
    }
  }, [permissionState, requestPermissions, calculateStressScore, updateState]);

  const refetch = useCallback(async (options?: { forceRefresh?: boolean }): Promise<void> => {
    console.log('[BANNER_TRACE] refetch calling fetchHealthData', { forceRefresh: options?.forceRefresh === true });
    await fetchHealthData(options?.forceRefresh === true);
  }, [fetchHealthData]);

  useEffect(() => {
    console.log('[BANNER_TRACE] mount effect calling fetchHealthData()');
    fetchHealthData();
  }, [fetchHealthData]);

  return {
    ...state,
    permissionState,
    requestPermissions,
    resetPermissions,
    refetch,
  };
};

