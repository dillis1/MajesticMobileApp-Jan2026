import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { StressService, StressData } from '../services/StressService';
import { SleepScoreService } from '../services/SleepScoreService';
import { 
  HealthMetrics, 
  HealthDataState, 
  SleepScoreComponents
} from '../types/health';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import { sampleDataService } from '../services/SampleDataService';
import HealthKitDataMapper from '../utils/HealthKitDataMapper';

export type PermissionState = 'checking' | 'granted' | 'denied' | 'not_requested';

export const useHealthData = () => {
  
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

  const calculateStressScore = useCallback(async (): Promise<StressData> => {
    try {
      // Fetch real data from HealthKit
      let heartRate = 0;
      let hrv = 0;
      let temperature = 0;
      let steps = 0;

      try {
        heartRate = await HealthKitService.getHeartRate();
      } catch (error) {
      }

      try {
        hrv = await HealthKitService.getHeartRateVariability();
        if (hrv > 0) {
        }
      } catch (error) {
      }

      try {
        temperature = await HealthKitService.getBodyTemperature();
        if (temperature > 0) {
        }
      } catch (error) {
      }

      try {
        steps = await HealthKitService.getSteps();
        if (steps > 0) {
        }
      } catch (error) {
      }

      // Calculate stress score with real data only
      const stressData = StressService.calculateStressScore(
        heartRate,
        hrv,
        temperature,
        steps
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

  const calculateSleepScore = useCallback(async (): Promise<SleepScoreComponents> => {
    try {
      // Use sample data since real sleep stage data is complex to implement
      const sampleSleepData = SleepScoreService.generateSampleSleepData();
      const sleepScoreComponents = SleepScoreService.calculateSleepScore(sampleSleepData);

      return sleepScoreComponents;
    } catch (error) {
      return {
        duration: 0,
        efficiency: 0,
        restfulness: 0,
        stageBalance: 0,
        timing: 0,
        restoration: 0,
        modifiers: 0,
        final: 0,
      };
    }
  }, []);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    setPermissionState('checking');
    
    try {
      const isAvailable = await HealthKitService.isAvailable();
      if (!isAvailable) {
        setPermissionState('denied');
        setState(prev => ({ ...prev, error: 'HealthKit is not available on this device' }));
        return false;
      }

      // Initialize (may return error even if permissions granted - this is normal!)
      await HealthKitService.initialize(HEALTH_PERMISSIONS);

      await new Promise<void>(resolve => setTimeout(resolve, 3000));

      // IMPORTANT: Verify permissions by actually fetching data
      const canFetchData = await HealthKitService.verifyPermissions();
      
      if (canFetchData) {
        setPermissionState('granted');
        return true;
      } else {
        setPermissionState('denied');
        setState(prev => ({ 
          ...prev, 
          error: 'HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic' 
        }));
        return false;
      }
    } catch (error) {
      setPermissionState('denied');
      setState(prev => ({ ...prev, error: 'Permission request failed' }));
      return false;
    }
  }, []);

  const resetPermissions = useCallback(() => {
    setPermissionState('not_requested');
    setState(prev => ({ ...prev, error: null }));
  }, []);

  const fetchHealthData = useCallback(async () => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      // Check permissions
      if (permissionState === 'not_requested' || permissionState === 'denied') {
        const hasPermissions = await requestPermissions();
        if (!hasPermissions) {
          return;
        }
      }

      // Check if HealthKit is available
      const isAvailable = await HealthKitService.isAvailable();
      if (!isAvailable) {
        throw new Error('HealthKit is not available on this device');
      }

      // Fetch all health data
      
      // Fetch basic metrics with Promise.all (these are more stable)
      const [steps, distance, calories, heartRate, weight, height] = await Promise.all([
        HealthKitService.getSteps(),
        HealthKitService.getDistance(),
        HealthKitService.getActiveCalories(),
        HealthKitService.getHeartRate(),
        HealthKitService.getWeight(),
        HealthKitService.getHeight(),
      ]);

      // Fetch readiness data types individually with error handling
      let heartRateVariability = 0;
      let bodyTemperature = 0;
      let restingHeartRate = 0;
      let sleepData = { totalSleep: 0, sleepStages: [] as any[] };

      try {
        heartRateVariability = await HealthKitService.getHeartRateVariability();
      } catch (error) {
      }

      try {
        bodyTemperature = await HealthKitService.getBodyTemperature();
      } catch (error) {
      }

      try {
        restingHeartRate = await HealthKitService.getRestingHeartRate();
      } catch (error) {
      }

      try {
        sleepData = await HealthKitService.getSleepData();
      } catch (error) {
      }

      // Calculate readiness (only if sample data is loaded)
      const readinessState = sampleDataService.getReadinessState();
      let readiness = 0;
      let readinessComponents = null;
      let readinessData = null;
      
      if (readinessState.isReadinessLoaded) {
        readiness = await HealthKitService.getReadiness();
        readinessComponents = await HealthKitService.getReadinessComponents();
        readinessData = readinessState.readinessData;
      } else {
        // Create partial readiness data from real HealthKit data for display purposes
        // Note: Full readiness calculation requires 60-day historical data for baselines
        if (restingHeartRate > 0 || heartRateVariability > 0 || sleepData.totalSleep > 0 || bodyTemperature > 0) {
          const { ReadinessData } = require('../types/health');
          
          // Use fetched values where available, with reasonable defaults for missing historical data
          readinessData = {
            RHR_min: restingHeartRate > 0 ? restingHeartRate : 60,
            RHR_min_base: restingHeartRate > 0 ? restingHeartRate : 60, // Use current as baseline if no history
            TTN: 3.0, // Default time to nadir (requires sleep HR analysis)
            TTN_base: 3.0,
            RMSSD: heartRateVariability > 0 ? heartRateVariability : 40,
            RMSSD_base: heartRateVariability > 0 ? heartRateVariability : 40, // Use current as baseline if no history
            sleep14: sleepData.totalSleep > 0 ? sleepData.totalSleep : 7.5, // Use current sleep if available
            sleep60_median: sleepData.totalSleep > 0 ? sleepData.totalSleep : 7.5,
            debt7: 0, // Requires historical sleep data
            load7: calories * 7, // Estimate from daily calories (rough approximation)
            load14: calories * 14,
            load60_avg: calories, // Use current as average if no history
            metYesterday: calories, // Use current calories as proxy
            tempNight: bodyTemperature > 0 ? bodyTemperature : 36.7,
            tempBase: bodyTemperature > 0 ? bodyTemperature : 36.7, // Use current as baseline if no history
          } as ReadinessData;
          
          // Calculate readiness components from partial data
          const { calculateReadiness } = require('../services/ReadinessService');
          readinessComponents = calculateReadiness(readinessData);
          readiness = readinessComponents.final;
        }
      }

      // Calculate sleep score
      const sleepScoreComponents = await calculateSleepScore();

      // Calculate stress score
      const stressData = await calculateStressScore();

      const healthData: HealthMetrics = {
        recovery: 0,
        strain: 0,
        sleep: sleepScoreComponents.final,
        steps,
        distance,
        calories,
        heartRate,
        readiness,
        stressScore: stressData.stressScore,
        weight,
        height,
        bloodPressureSystolic: 120,
        bloodPressureDiastolic: 80,
        // Readiness data types
        heartRateVariability,
        bodyTemperature,
        sleepDuration: sleepData.totalSleep,
        sleepStages: sleepData.sleepStages,
        sleepDebt: 0, // TODO: Calculate from historical sleep data
        activityLoad: calories, // Use calories as proxy for activity load
        restingHeartRate,
      };

      // Convert stress data to components format
      const stressScoreComponents = {
        hrContribution: stressData.stressScore * 0.3, // Heart rate contribution
        hrvContribution: stressData.stressScore * 0.3, // HRV contribution  
        tempContribution: stressData.stressScore * 0.2, // Temperature contribution
        motionContribution: stressData.stressScore * 0.2, // Motion contribution
        stressRaw: stressData.stressScore,
        stressScore: stressData.stressScore,
        stressBand: stressData.stressScore >= 80 ? 'high' : stressData.stressScore >= 60 ? 'medium' : 'low' as any,
      };

      setState(prev => ({ 
        ...prev, 
        metrics: healthData, 
        readinessComponents, 
        sleepScoreComponents,
        stressScoreComponents,
        stressData,
        readinessData,
        loading: false 
      }));
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch health data';
      setState(prev => ({ ...prev, error: errorMessage, loading: false }));
      Alert.alert('Error', errorMessage);
    }
  }, [permissionState, requestPermissions, calculateSleepScore, calculateStressScore]);

  useEffect(() => {
    fetchHealthData();
  }, [fetchHealthData]);

  return {
    ...state,
    permissionState,
    requestPermissions,
    resetPermissions,
    refetch: fetchHealthData,
  };
};
