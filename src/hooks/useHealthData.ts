import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { StressService, StressData } from '../services/StressService';
import { SleepScoreService } from '../services/SleepScoreService';
import { sampleDataService } from '../services/SampleDataService';
import { 
  HealthKitAuthorizationError,
  HealthKitNoDataError
} from '../services/HealthKitErrors';
import { 
  HealthMetrics, 
  HealthDataState, 
  SleepScoreComponents
} from '../types/health';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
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
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Heart rate authorization not granted');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No heart rate data available');
        } else {
          console.log('❌ Heart rate fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        hrv = await HealthKitService.getHeartRateVariability();
        console.log('✅ REAL HRV fetched successfully:', hrv, 'ms');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 HRV authorization not granted');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No HRV data available');
        } else {
          console.log('❌ HRV fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        temperature = await HealthKitService.getBodyTemperature();
        console.log('✅ REAL temperature fetched successfully:', temperature, '°C');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Temperature authorization not granted');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No temperature data available');
        } else {
          console.log('❌ Temperature fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        steps = await HealthKitService.getSteps();
        console.log('✅ REAL steps fetched successfully:', steps, 'steps');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Steps authorization not granted');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No steps data available');
        } else {
          console.log('❌ Steps fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      // Calculate stress score with real data only
      console.log('🧠 Calculating stress score with:', {
        heartRate: heartRate > 0 ? `REAL: ${heartRate} bpm` : 'MISSING',
        hrv: hrv > 0 ? `REAL: ${hrv} ms` : 'MISSING',
        temperature: temperature > 0 ? `REAL: ${temperature}°C` : 'MISSING',
        steps: steps > 0 ? `REAL: ${steps} steps` : 'MISSING'
      });
      
      const stressData = StressService.calculateStressScore(
        heartRate,
        hrv,
        temperature,
        steps
      );

      if (!stressData.isRealData) {
        console.log('⚠️ Stress score calculated with incomplete data - score will be 0');
      }

      return stressData;
    } catch (error) {
      console.error('Stress score calculation failed:', error);
      // Return zero score when calculation fails
      return StressService.calculateStressScore(0, 0, 0, 0);
    }
  }, []);

  const calculateSleepScore = useCallback(async (
    heartRate: number,
    heartRateVariability: number,
    bloodOxygen: number,
    wristTemperature: number,
    respirationRate: number
  ): Promise<SleepScoreComponents> => {
    try {
      console.log('🧠 Sleep score calculated with real HealthKit data');
      const detailedSleepData = await HealthKitService.getDetailedSleepData();
      
      // Check if there's actual sleep data (total sleep > 0)
      const totalSleepHours = detailedSleepData.coreSleep + detailedSleepData.asleepSleep + 
                              detailedSleepData.deepSleep + detailedSleepData.remSleep;
      
      // If no real sleep data, return empty components
      if (totalSleepHours === 0 || detailedSleepData.timeInBed === 0) {
        console.log('📊 No sleep data available - returning zero score');
        return SleepScoreService.createEmptyComponents();
      }
      
      const sleepScoreData = HealthKitDataMapper.mapDetailedSleepToSleepScoreData(
        detailedSleepData,
        {
          heartRate,
          heartRateVariability,
          bloodOxygen,
          wristTemperature,
          respirationRate,
        }
      );

      console.log('✅ Sleep data mapped successfully:', {
        coreSleep: `${sleepScoreData.stages.asleepCore} min`,
        deepSleep: `${sleepScoreData.stages.asleepDeep} min`,
        remSleep: `${sleepScoreData.stages.asleepREM} min`,
        awakenings: sleepScoreData.fragmentation.awakenings,
      });

      const sleepScoreComponents = SleepScoreService.calculateSleepScore(sleepScoreData);

      console.log('🧠 Sleep score calculated with real HealthKit data:', {
        coreSleep: `${detailedSleepData.coreSleep}h`,
        deepSleep: `${detailedSleepData.deepSleep}h`,
        remSleep: `${detailedSleepData.remSleep}h`,
        sleepEfficiency: `${detailedSleepData.sleepEfficiency}%`,
        awakenings: detailedSleepData.awakenings,
        final: sleepScoreComponents.final,
        duration: sleepScoreComponents.duration,
        efficiency: sleepScoreComponents.efficiency,
        restfulness: sleepScoreComponents.restfulness,
        stageBalance: sleepScoreComponents.stageBalance,
        timing: sleepScoreComponents.timing,
        restoration: sleepScoreComponents.restoration
      });

      return sleepScoreComponents;
    } catch (error) {
      console.log('❌ Sleep score calculation failed:', error);
      return SleepScoreService.createEmptyComponents();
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
      const [steps, distance, calories, weight, height] = await Promise.all([
        HealthKitService.getSteps(),
        HealthKitService.getDistance(),
        HealthKitService.getActiveCalories(),
        HealthKitService.getWeight(),
        HealthKitService.getHeight(),
      ]);

      // Fetch heart rate individually with error handling
      let heartRate = 0;
      try {
        heartRate = await HealthKitService.getHeartRate();
        console.log('✅ REAL heart rate fetched successfully:', heartRate, 'bpm');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Heart rate authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No heart rate data available - using default value');
        } else {
          console.log('❌ Heart rate fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      // Fetch readiness data types individually with error handling
      let heartRateVariability = 0;
      let bodyTemperature = 0;
      let restingHeartRate = 0;
      let sleepData = { totalSleep: 0, sleepStages: [] as any[] };

      try {
        heartRateVariability = await HealthKitService.getHeartRateVariability();
        console.log('✅ REAL HRV fetched successfully:', heartRateVariability, 'ms');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 HRV authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No HRV data available - using default value');
        } else {
          console.log('❌ HRV fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        bodyTemperature = await HealthKitService.getBodyTemperature();
        console.log('✅ REAL body temperature fetched successfully:', bodyTemperature, '°C');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Body temperature authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No body temperature data available - using default value');
        } else {
          console.log('❌ Body temperature fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        restingHeartRate = await HealthKitService.getRestingHeartRate();
        console.log('✅ REAL resting heart rate fetched successfully:', restingHeartRate, 'bpm');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Resting heart rate authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No resting heart rate data available - using default value');
        } else {
          console.log('❌ Resting heart rate fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        sleepData = await HealthKitService.getSleepData();
        console.log('✅ REAL sleep data fetched successfully:', sleepData.totalSleep, 'hours');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Sleep data authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No sleep data available - using default value');
        } else {
          console.log('❌ Sleep data fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      // Fetch detailed sleep analysis data
      let detailedSleepData = {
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

      try {
        detailedSleepData = await HealthKitService.getDetailedSleepData();
        console.log('✅ REAL detailed sleep data fetched successfully:', {
          coreSleep: `${detailedSleepData.coreSleep}h`,
          deepSleep: `${detailedSleepData.deepSleep}h`,
          remSleep: `${detailedSleepData.remSleep}h`,
          efficiency: `${detailedSleepData.sleepEfficiency}%`
        });
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Detailed sleep data authorization not granted - using default values');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No detailed sleep data available - using default values');
        } else {
          console.log('❌ Detailed sleep data fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      // Fetch advanced sleep sensor data (device-dependent)
      let bloodOxygen = 0;
      let wristTemperature = 0;
      let respirationRate = 0;

      try {
        bloodOxygen = await HealthKitService.getBloodOxygen();
        console.log('✅ REAL blood oxygen fetched successfully:', bloodOxygen, '%');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Blood oxygen authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No blood oxygen data available - using default value');
        } else {
          console.log('❌ Blood oxygen fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        wristTemperature = await HealthKitService.getWristTemperature();
        console.log('✅ REAL wrist temperature fetched successfully:', wristTemperature, '°C');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Wrist temperature authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No wrist temperature data available - using default value');
        } else {
          console.log('❌ Wrist temperature fetch failed:', error instanceof Error ? error.message : String(error));
        }
      }

      try {
        respirationRate = await HealthKitService.getRespirationRate();
        console.log('✅ REAL respiration rate fetched successfully:', respirationRate, 'bpm');
      } catch (error) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 Respiration rate authorization not granted - using default value');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No respiration rate data available - using default value');
        } else {
          console.log('❌ Respiration rate fetch failed:', error instanceof Error ? error.message : String(error));
        }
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
        sleepDuration: `${sleepData.totalSleep.toFixed(1)} hours`,
        coreSleep: `${detailedSleepData.coreSleep}h`,
        deepSleep: `${detailedSleepData.deepSleep}h`,
        remSleep: `${detailedSleepData.remSleep}h`,
        sleepEfficiency: `${detailedSleepData.sleepEfficiency}%`,
        awakenings: `${detailedSleepData.awakenings}`,
        bloodOxygen: bloodOxygen > 0 ? `${bloodOxygen}%` : 'N/A',
        wristTemperature: wristTemperature > 0 ? `${wristTemperature}°C` : 'N/A',
        respirationRate: respirationRate > 0 ? `${respirationRate} bpm` : 'N/A'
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
      const sleepScoreComponents = await calculateSleepScore(
        heartRate,
        heartRateVariability,
        bloodOxygen,
        wristTemperature,
        respirationRate
      );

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
        // Sleep Analysis (HealthKit)
        coreSleep: detailedSleepData.coreSleep,
        asleepSleep: detailedSleepData.asleepSleep,
        deepSleep: detailedSleepData.deepSleep,
        remSleep: detailedSleepData.remSleep,
        awakeTime: detailedSleepData.awakeTime,
        timeInBed: detailedSleepData.timeInBed,
        sleepEfficiency: detailedSleepData.sleepEfficiency,
        // Sleep Quality
        sleepStartTime: detailedSleepData.sleepStartTime,
        sleepEndTime: detailedSleepData.sleepEndTime,
        sleepStartDate: detailedSleepData.sleepStartDate,
        sleepEndDate: detailedSleepData.sleepEndDate,
        awakenings: detailedSleepData.awakenings,
        // Advanced Sleep Sensors (Device-Dependent)
        bloodOxygen: bloodOxygen > 0 ? bloodOxygen : undefined,
        wristTemperature: wristTemperature > 0 ? wristTemperature : undefined,
        respirationRate: respirationRate > 0 ? respirationRate : undefined,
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
