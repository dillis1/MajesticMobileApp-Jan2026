import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { HealthDataState, HealthMetrics, SleepScoreComponents, StressScoreComponents, ReadinessData } from '../types/health';
import { StressData } from '../services/StressService';
import HealthKitService from '../services/HealthKitBridge';
import { HealthKitAuthorizationError } from '../services/HealthKitErrors';
import { SleepScoreService } from '../services/SleepScoreService';
import { StressService } from '../services/StressService';
import { StressScoreHistoryService } from '../services/StressScoreHistoryService';
import { SleepScoreHistoryService } from '../services/SleepScoreHistoryService';
import { ReadinessScoreHistoryService } from '../services/ReadinessScoreHistoryService';
import { ReadinessBaselineService } from '../services/ReadinessBaselineService';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import HealthKitDataMapper from '../utils/HealthKitDataMapper';
import AnalyticsService from '../services/AnalyticsService';

export type PermissionState = 'checking' | 'granted' | 'denied' | 'not_requested';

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
}

interface UseHealthDataReturn extends HealthDataState {
  permissionState: PermissionState;
  requestPermissions: () => Promise<boolean>;
  resetPermissions: () => void;
  refetch: () => Promise<void>;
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
    loading: false,
    error: null,
  });

  const [permissionState, setPermissionState] = useState<PermissionState>('not_requested');
  const isMountedRef = useRef(true);

  // Cleanup function to prevent state updates on unmounted component
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const updateState = useCallback((updates: Partial<HealthDataState>) => {
    if (isMountedRef.current) {
      setState(prev => ({ ...prev, ...updates }));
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

  const calculateSleepScore = useCallback(async (): Promise<{
    components: SleepScoreComponents;
    detailedSleepData: DetailedSleepStats;
  }> => {
    try {
      // Fetch detailed sleep data and map it properly
      const detailedSleepData = await HealthKitService.getDetailedSleepData();
      
      // Check if there's actual sleep data (total sleep > 0)
      const totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep + 
                              detailedSleepData.deepSleep + detailedSleepData.remSleep;
      
      // If no real sleep data, return empty components
      if (totalSleepHours === 0 || detailedSleepData.timeInBed === 0) {
        return {
          components: SleepScoreService.createEmptyComponents(),
          detailedSleepData,
        };
      }
      
      // Map the data to the expected SleepScoreData format
      const sleepScoreData = HealthKitDataMapper.mapDetailedSleepToSleepScoreData(detailedSleepData);
      

      
      return {
        components: SleepScoreService.calculateSleepScore(sleepScoreData),
        detailedSleepData,
      };
    } catch (error) {
      console.error('Sleep score calculation failed:', error);
      
      const fallbackDetailedData: DetailedSleepStats = {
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
        // Gap repair status defaults
        sleepCompleteness: undefined,
        repairedMinutes: undefined,
      };
      return {
        components: SleepScoreService.createEmptyComponents(),
        detailedSleepData: fallbackDetailedData,
      };
    }
  }, []);

  const fetchHealthData = useCallback(async (): Promise<void> => {
    const runId = `health-${Date.now()}`;
    const start = Date.now();

    if (!isMountedRef.current) return;

    updateState({ loading: true, error: null });

    try {
      // Check permissions
      if (permissionState === 'not_requested' || permissionState === 'denied') {
        const hasPermissions = await requestPermissions();
        if (!hasPermissions) {
          updateState({ loading: false, error: 'HealthKit permissions required' });
          return;
        }
      }

      // Check HealthKit availability
      const isAvailable = await HealthKitService.isAvailable();
      if (!isAvailable) {
        throw new Error('HealthKit is not available on this device');
      }

      // Fetch all health data in parallel
      const [
        steps,
        distance,
        calories,
        heartRate,
        weight,
        height,
        heartRateVariability,
        bodyTemperature,
        restingHeartRate,
        bloodOxygen,
        wristTemperature,
        respirationRate
      ] = await Promise.allSettled([
        HealthKitService.getSteps(),
        HealthKitService.getDistance(),
        HealthKitService.getActiveCalories(),
        HealthKitService.getHeartRate(),
        HealthKitService.getWeight(),
        HealthKitService.getHeight(),
        HealthKitService.getHeartRateVariability(),
        HealthKitService.getBodyTemperature(),
        HealthKitService.getRestingHeartRate(),
        HealthKitService.getBloodOxygen(),
        HealthKitService.getWristTemperature(),
        HealthKitService.getRespirationRate(),
      ]);

      // Log raw HealthKit data BEFORE calculation (for diagnostics)
      const heartRateValueRaw = heartRate.status === 'fulfilled' ? heartRate.value : 0;
      const hrvValueRaw = heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0;
      const stepsValueRaw = steps.status === 'fulfilled' ? steps.value : 0;
      
      AnalyticsService.trackHealthKitRaw({
        heartRateBpm: heartRateValueRaw,
        hrvMs: hrvValueRaw,
        stepsCount: stepsValueRaw,
        activeEnergyKcal: caloriesValue,
        hasError: heartRate.status === 'rejected' || heartRateVariability.status === 'rejected',
        errorMessage: heartRate.status === 'rejected' ? String(heartRate.reason) : undefined,
      });

      // Calculate complex metrics
      const [readinessComponentsResult, sleepScoreResult, stressData] = await Promise.all([
        HealthKitService.getReadinessComponents(),
        calculateSleepScore(),
        calculateStressScore(),
      ]);
      const { components: sleepScoreComponents, detailedSleepData } = sleepScoreResult;
      const totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep + detailedSleepData.deepSleep + detailedSleepData.remSleep;
      
      // Log sleep-specific raw data after sleep is calculated
      AnalyticsService.trackHealthKitRaw({
        sleepMinutes: Math.round(totalSleepHours * 60),
        hasError: false,
      });

      // Save sleep score to history (fire-and-forget, don't block main flow)
      if (
        sleepScoreComponents.final > 0 &&
        detailedSleepData.sleepEndDate &&
        detailedSleepData.sleepEndDate !== 'N/A'
      ) {
        const dateOnly = detailedSleepData.sleepEndDate.split('T')[0];
        SleepScoreHistoryService.saveEntry({
          date: dateOnly,
          score: sleepScoreComponents.final,
          duration: totalSleepHours * 60, // Convert hours to minutes
        }).catch(err => console.error('Failed to save sleep history:', err));
      }

      // Get readiness score from components
      let readinessComponents = readinessComponentsResult;
      let readiness = readinessComponents.final;
      let readinessData = null;

      // Create readiness data from real HealthKit data if we have relevant metrics
      const rhrValue = restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0;
      const hrvValue = heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0;
      const tempValue = bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0;
      
      // Check if getActiveCalories failed or returned 0
      let caloriesValue = 0;
      if (calories.status === 'fulfilled') {
        caloriesValue = calories.value || 0;
      } else {
      }

      // Fetch historical Active Energy data for activity load calculations
      let load7 = 0;
      let load14 = 0;
      let load60_avg = 0;
      let metYesterday = 0;

      try {
        
        // First, verify that today's query works
        if (caloriesValue === 0) {
        }
        
        // Query 14 days first (enough for load7, load14, and a reasonable average)
        // This is faster than querying 60 days and should be sufficient
        const dailyActiveEnergy = await HealthKitService.getDailyActiveEnergyTotals(14);
        
        // Check if we got any non-zero values
        const nonZeroValues = dailyActiveEnergy.filter(v => v > 0);
        
        if (dailyActiveEnergy.length > 0 && nonZeroValues.length > 0) {
          // Calculate 7-day sum (last 7 days)
          const last7Days = dailyActiveEnergy.slice(-7);
          load7 = last7Days.reduce((sum, val) => sum + val, 0);
          
          // Calculate 14-day sum (last 14 days)
          load14 = dailyActiveEnergy.reduce((sum, val) => sum + val, 0);
          
          // Calculate 60-day average - use 14-day average as proxy if we don't have 60 days
          load60_avg = load14 / dailyActiveEnergy.length; // Use 14-day average as proxy
          
          // Yesterday's Active Energy (second to last day, since last is today)
          if (dailyActiveEnergy.length >= 2) {
            metYesterday = dailyActiveEnergy[dailyActiveEnergy.length - 2];
          } else if (dailyActiveEnergy.length === 1) {
            metYesterday = dailyActiveEnergy[0];
          } else {
            metYesterday = 0;
          }
          
        } else {
          
          // Fallback: use today's calories multiplied by number of days
          // This is not ideal but better than 0
          if (caloriesValue > 0) {
            load7 = caloriesValue * 7;
            load14 = caloriesValue * 14;
            load60_avg = caloriesValue;
            metYesterday = caloriesValue;
          } else {
            load7 = 0;
            load14 = 0;
            load60_avg = 0;
            metYesterday = 0;
          }
        }
      } catch (error) {
        console.error('❌ Error fetching historical Active Energy:', error);
        // Fallback to using today's calories
        if (caloriesValue > 0) {
          load7 = caloriesValue * 7;
          load14 = caloriesValue * 14;
          load60_avg = caloriesValue;
          metYesterday = caloriesValue;
        } else {
          load7 = 0;
          load14 = 0;
          load60_avg = 0;
          metYesterday = 0;
        }
      }

      // Always create readiness data if we have any metrics OR if we attempted to fetch Active Energy
      // This ensures load7 is always set in readinessData, even if it's 0
      const hasAnyData = rhrValue > 0 || hrvValue > 0 || totalSleepHours > 0 || tempValue > 0 || caloriesValue > 0;
      if (hasAnyData || calories.status === 'fulfilled') {
        const { calculateReadinessV1_3 } = require('../services/ReadinessService');
        
        // Calculate Time to Nadir (TTN) from sleep HR data
        let ttnValue = 3.0; // Default fallback
        let ttnIsReal = false; // Track if TTN was calculated from real data
        if (detailedSleepData.sleepStartDate && detailedSleepData.sleepEndDate && 
            detailedSleepData.sleepStartDate !== 'N/A' && detailedSleepData.sleepEndDate !== 'N/A') {
          const calculatedTTN = await HealthKitService.calculateTTN(
            detailedSleepData.sleepStartDate,
            detailedSleepData.sleepEndDate
          );
          if (calculatedTTN !== null) {
            ttnValue = calculatedTTN;
            ttnIsReal = true; // Set flag when we have real data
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
        
        // Use baselines if available, otherwise fall back to today's value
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
          sleep14: totalSleepHours > 0 ? totalSleepHours : 7.5, // Use current sleep if available
          sleep60_median: totalSleepHours > 0 ? totalSleepHours : 7.5,
          debt7: 0, // Requires historical sleep data
          load7, // 7-day sum of Active Energy (can be 0 or fallback value)
          load14, // 14-day sum of Active Energy
          load60_avg, // 60-day average of Active Energy
          metYesterday, // Yesterday's Active Energy
          tempNight: tempValue > 0 ? tempValue : 36.7,
          tempBase: tempValue > 0 ? tempValue : 36.7, // Use current as baseline if no history
        } as ReadinessData;
        
        
        // Recalculate readiness components from real data using v1.3
        readinessComponents = calculateReadinessV1_3(readinessData);
        readiness = readinessComponents.final;

        // Save readiness score to history (fire and forget, don't block main flow)
        if (readiness > 0) {
          ReadinessScoreHistoryService.saveEntry({
            date: ReadinessScoreHistoryService.getTodayDateString(),
            score: readiness,
          }).catch(err => console.error('Failed to save readiness history:', err));
        }
      } else {
      }

      // Build health metrics object
      const healthData: HealthMetrics = {
        recovery: 0, // TODO: Implement recovery calculation
        strain: 0, // TODO: Implement strain calculation
        sleep: sleepScoreComponents.final,
        steps: steps.status === 'fulfilled' ? steps.value : 0,
        distance: distance.status === 'fulfilled' ? distance.value : 0,
        calories: calories.status === 'fulfilled' ? calories.value : 0,
        heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
        readiness,
        stressScore: stressData.stressScore,
        stabilityScore: 0, // TODO: Will be populated by stability hook
        weight: weight.status === 'fulfilled' ? weight.value : 0,
        height: height.status === 'fulfilled' ? height.value : 0,
        bloodPressureSystolic: 120, // TODO: Implement blood pressure fetching
        bloodPressureDiastolic: 80,
        heartRateVariability: heartRateVariability.status === 'fulfilled' ? heartRateVariability.value : 0,
        bodyTemperature: bodyTemperature.status === 'fulfilled' ? bodyTemperature.value : 0,
        sleepDuration: totalSleepHours,
        sleepStages: detailedSleepData.rawSamples || [],
        sleepDebt: 0, // TODO: Calculate from historical sleep data
        activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
        restingHeartRate: restingHeartRate.status === 'fulfilled' ? restingHeartRate.value : 0,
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
        sleepSourceType: detailedSleepData.sourceType ?? undefined,
        // Gap repair status
        sleepCompleteness: detailedSleepData.sleepCompleteness,
        sleepRepairedMinutes: detailedSleepData.repairedMinutes,
        bloodOxygen: bloodOxygen.status === 'fulfilled' ? bloodOxygen.value : undefined,
        wristTemperature: wristTemperature.status === 'fulfilled' ? wristTemperature.value : undefined,
        respirationRate: respirationRate.status === 'fulfilled' ? respirationRate.value : undefined,
      };

      // Convert stress data to components format
      const stressScoreComponents: StressScoreComponents = {
        hrContribution: stressData.stressScore * 0.3,
        hrvContribution: stressData.stressScore * 0.3,
        tempContribution: stressData.stressScore * 0.2,
        motionContribution: stressData.stressScore * 0.2,
        stressRaw: stressData.stressScore,
        stressScore: stressData.stressScore,
        stressBand: stressData.stressScore >= 80 ? 'high' : stressData.stressScore >= 60 ? 'medium' : 'low' as any,
      };

      // Save stress score to history (only if we have real data and score > 0)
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

      if (isMountedRef.current) {
        updateState({
          metrics: healthData,
          readinessComponents,
          sleepScoreComponents,
          stressScoreComponents,
          stressData,
          readinessData,
          loading: false,
        });
      }
    } catch (error) {
      console.error('Health data fetch failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch health data';
      
      if (isMountedRef.current) {
        updateState({
          error: errorMessage,
          loading: false,
        });
        
        // Only show alert for non-permission errors
        if (!(error instanceof HealthKitAuthorizationError)) {
          Alert.alert('Error', errorMessage);
        }
      }
    }
  }, [permissionState, requestPermissions, calculateSleepScore, calculateStressScore, updateState]);

  const refetch = useCallback(async (): Promise<void> => {
    await fetchHealthData();
  }, [fetchHealthData]);

  useEffect(() => {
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

