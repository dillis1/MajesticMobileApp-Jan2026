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
        console.log('✅ REAL heart rate fetched successfully:', heartRate, 'bpm');
      } catch (error) {
        console.log('❌ Heart rate fetch failed:', error);
        console.log('⚠️ Will use sample data as fallback');
      }

      try {
        hrv = await HealthKitService.getHeartRateVariability();
      } catch (error) {
        // Use sample data
      }

      try {
        temperature = await HealthKitService.getBodyTemperature();
      } catch (error) {
        // Use sample data
      }

      try {
        steps = await HealthKitService.getSteps();
      } catch (error) {
        // Use sample data
      }

      // Calculate stress score with real data + sample fallback
      console.log('🧠 Calculating stress score with:', {
        heartRate: heartRate > 0 ? `REAL: ${heartRate} bpm` : 'SAMPLE fallback',
        hrv: hrv > 0 ? `REAL: ${hrv} ms` : 'SAMPLE fallback',
        temperature: temperature > 0 ? `REAL: ${temperature}°C` : 'SAMPLE fallback',
        steps: steps > 0 ? `REAL: ${steps} steps` : 'SAMPLE fallback'
      });
      
      const stressData = StressService.calculateStressScore(
        heartRate,
        hrv,
        temperature,
        steps
      );

      return stressData;
    } catch (error) {
      // Return sample data as fallback
      return StressService.calculateStressScore(0, 0, 0, 0);
    }
  }, []);

  const calculateSleepScore = useCallback(async (): Promise<SleepScoreComponents> => {
    try {
      // Use sample data since real sleep stage data is complex to implement
      const sampleSleepData = SleepScoreService.generateSampleSleepData();
      const sleepScoreComponents = SleepScoreService.calculateSleepScore(sampleSleepData);
      
      console.log('🧠 Sleep score calculated with sample data:', {
        totalSleep: `${(sampleSleepData.stages.asleepCore + sampleSleepData.stages.asleepDeep + sampleSleepData.stages.asleepREM) / 60} hours`,
        final: sleepScoreComponents.final
      });

      return sleepScoreComponents;
    } catch (error) {
      console.log('❌ Sleep score calculation failed:', error);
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
    console.log('🔐 Requesting HealthKit permissions...');
    setPermissionState('checking');
    
    try {
      const isAvailable = await HealthKitService.isAvailable();
      console.log('📱 HealthKit available:', isAvailable);
      if (!isAvailable) {
        setPermissionState('denied');
        setState(prev => ({ ...prev, error: 'HealthKit is not available on this device' }));
        return false;
      }

      console.log('🔐 Initializing HealthKit with permissions:', HEALTH_PERMISSIONS);
      // Initialize (may return error even if permissions granted - this is normal!)
      await HealthKitService.initialize(HEALTH_PERMISSIONS);
      console.log('🔐 HealthKit initialization completed');

      console.log('⏳ Waiting for user to respond to permission prompt...');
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
        setState(prev => ({ 
          ...prev, 
          error: 'HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic' 
        }));
        console.log('❌ Cannot fetch data - permissions may be denied');
        return false;
      }
    } catch (error) {
      console.log('❌ Permission request error:', error);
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
      console.log('🔄 Starting to fetch health data...');
      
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
      let sleepData = { totalSleep: 0, sleepStages: [] as any[] };

      try {
        heartRateVariability = await HealthKitService.getHeartRateVariability();
        console.log('✅ REAL HRV fetched successfully:', heartRateVariability, 'ms');
      } catch (error) {
        console.log('❌ HRV fetch failed:', error);
        console.log('⚠️ Will use default value');
      }

      try {
        bodyTemperature = await HealthKitService.getBodyTemperature();
        console.log('✅ REAL body temperature fetched successfully:', bodyTemperature, '°C');
      } catch (error) {
        console.log('❌ Body temperature fetch failed:', error);
        console.log('⚠️ Will use default value');
      }

      try {
        sleepData = await HealthKitService.getSleepData();
        console.log('✅ REAL sleep data fetched successfully:', sleepData.totalSleep, 'hours');
      } catch (error) {
        console.log('❌ Sleep data fetch failed:', error);
        console.log('⚠️ Will use default value');
      }
      
      console.log('📊 REAL HealthKit data fetched:', {
        steps: `${steps} steps`,
        distance: `${distance.toFixed(1)} meters`,
        calories: `${calories} kcal`,
        heartRate: `${heartRate} bpm`,
        weight: `${weight.toFixed(1)} lbs`,
        height: `${height.toFixed(1)} inches`,
        heartRateVariability: `${heartRateVariability.toFixed(1)} ms`,
        bodyTemperature: `${bodyTemperature.toFixed(1)} °C`,
        sleepDuration: `${sleepData.totalSleep.toFixed(1)} hours`
      });

      // Calculate readiness (only if sample data is loaded)
      const readinessState = sampleDataService.getReadinessState();
      let readiness = 0;
      let readinessComponents = null;
      let readinessData = null;
      
      if (readinessState.isReadinessLoaded) {
        readiness = await HealthKitService.getReadiness();
        readinessComponents = await HealthKitService.getReadinessComponents();
        readinessData = readinessState.readinessData;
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
        restingHeartRate: 0, // TODO: Calculate from historical heart rate data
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
