import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { HealthMetrics, HealthDataState } from '../types/health';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';

export const useHealthData = () => {
  const [state, setState] = useState<HealthDataState>({
    metrics: null,
    readinessComponents: null,
    loading: false,
    error: null,
  });

  const fetchHealthData = useCallback(async () => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      // Check if HealthKit is available
      const isAvailable = await HealthKitService.isAvailable();
      if (!isAvailable) {
        throw new Error('HealthKit is not available on this device');
      }

      // Initialize HealthKit with permissions
      const constants = HealthKitService.getConstants();
      const permissions = {
        permissions: {
          read: [
            constants.Permissions.Steps,
            constants.Permissions.DistanceWalkingRunning,
            constants.Permissions.ActiveEnergyBurned,
            constants.Permissions.HeartRate,
            constants.Permissions.Weight,
            constants.Permissions.Height,
          ],
          write: [],
        },
      };

      const initialized = await HealthKitService.initialize(permissions);
      if (!initialized) {
        throw new Error('Failed to initialize HealthKit permissions');
      }

      // Fetch all health data
      const [steps, distance, calories, heartRate, weight, height] = await Promise.all([
        HealthKitService.getSteps(),
        HealthKitService.getDistance(),
        HealthKitService.getActiveCalories(),
        HealthKitService.getHeartRate(),
        HealthKitService.getWeight(),
        HealthKitService.getHeight(),
      ]);

      // Calculate readiness separately since it requires special handling
      const readiness = await HealthKitService.getReadiness();
      const readinessComponents = await HealthKitService.getReadinessComponents();

      const healthData: HealthMetrics = {
        steps,
        distance,
        calories,
        heartRate,
        readiness,
        weight,
        height,
        bloodPressureSystolic: 0, // Not implemented yet
        bloodPressureDiastolic: 0, // Not implemented yet
      };

      setState(prev => ({ ...prev, metrics: healthData, readinessComponents, loading: false }));
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch health data';
      setState(prev => ({ ...prev, error: errorMessage, loading: false }));
      Alert.alert('Error', errorMessage);
    }
  }, []);

  useEffect(() => {
    fetchHealthData();
  }, [fetchHealthData]);

  return {
    ...state,
    refetch: fetchHealthData,
  };
};
