import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { HealthDataState, HealthMetrics, SleepScoreComponents, StressScoreComponents } from '../types/health';
import { StressData } from '../services/StressService';
import HealthKitService from '../services/HealthKitBridge';
import { HealthKitAuthorizationError } from '../services/HealthKitErrors';
import { SleepScoreService } from '../services/SleepScoreService';
import { StressService } from '../services/StressService';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import HealthKitDataMapper from '../utils/HealthKitDataMapper';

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
      console.log('🔍 Verifying permissions by fetching data...');
      const canFetchData = await HealthKitService.verifyPermissions();
      
      if (canFetchData) {
        setPermissionState('granted');
        console.log('✅ HealthKit permissions verified - can fetch data');
        return true;
      } else {
        setPermissionState('denied');
        updateState({ 
          error: 'HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic' 
        });
        console.log('❌ Cannot fetch data - permissions may be denied');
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

      const stressData = StressService.calculateStressScore(
        heartRate.status === 'fulfilled' ? heartRate.value : 0,
        hrv.status === 'fulfilled' ? hrv.value : 0,
        temperature.status === 'fulfilled' ? temperature.value : 0,
        steps.status === 'fulfilled' ? steps.value : 0
      );

      return stressData;
    } catch (error) {
      console.error('Stress score calculation failed:', error);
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
      console.log('🔍 Detailed sleep data:', detailedSleepData);
      
      // Check if there's actual sleep data (total sleep > 0)
      const totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep + 
                              detailedSleepData.deepSleep + detailedSleepData.remSleep;
      
      // If no real sleep data, return empty components
      if (totalSleepHours === 0 || detailedSleepData.timeInBed === 0) {
        console.log('📊 No sleep data available - returning zero score');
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
      };
      return {
        components: SleepScoreService.createEmptyComponents(),
        detailedSleepData: fallbackDetailedData,
      };
    }
  }, []);

  const fetchHealthData = useCallback(async (): Promise<void> => {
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
        HealthKitService.getBloodOxygen(),
        HealthKitService.getWristTemperature(),
        HealthKitService.getRespirationRate(),
      ]);

      // Calculate complex metrics
      const [readinessComponents, sleepScoreResult, stressData] = await Promise.all([
        HealthKitService.getReadinessComponents(),
        calculateSleepScore(),
        calculateStressScore(),
      ]);
      const { components: sleepScoreComponents, detailedSleepData } = sleepScoreResult;
      const totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep + detailedSleepData.deepSleep + detailedSleepData.remSleep;

      // Get readiness score from components
      const readiness = readinessComponents.final;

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
        sleepStages: [],
        sleepDebt: 0, // TODO: Calculate from historical sleep data
        activityLoad: calories.status === 'fulfilled' ? calories.value : 0,
        restingHeartRate: 0, // TODO: Calculate from historical heart rate data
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

      if (isMountedRef.current) {
        updateState({
          metrics: healthData,
          readinessComponents,
          sleepScoreComponents,
          stressScoreComponents,
          stressData,
          readinessData: null, // Set to null since we don't have this data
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

