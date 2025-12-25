/**
 * useTrainingLoad Hook
 * React hook for training load data management
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrainingLoadMetrics,
  UserProfile,
  WorkoutData,
  CalibrationParameters,
  TrainingLoadHistory,
} from '../types/trainingLoad';
import { TrainingLoadService } from '../services/TrainingLoadService';
import { PersonalizationEngine } from '../services/PersonalizationEngine';
import { WorkoutDataFetcher } from '../services/WorkoutDataFetcher';
import { RollupCalculator } from '../services/RollupCalculator';
import { sampleDataService } from '../services/SampleDataService';

interface TrainingLoadState {
  metrics: TrainingLoadMetrics | null;
  userProfile: UserProfile | null;
  calibration: CalibrationParameters | null;
  workoutHistory: WorkoutData[];
  history: TrainingLoadHistory[];
  loading: boolean;
  error: string | null;
  initialized: boolean;
}

interface UseTrainingLoadReturn {
  // State
  metrics: TrainingLoadMetrics | null;
  userProfile: UserProfile | null;
  calibration: CalibrationParameters | null;
  workoutHistory: WorkoutData[];
  history: TrainingLoadHistory[];
  loading: boolean;
  error: string | null;
  initialized: boolean;

  // Actions
  initialize: (profile?: Partial<UserProfile>) => Promise<void>;
  refresh: () => Promise<void>;
  processWorkout: (workout: WorkoutData) => Promise<void>;
  updateUserProfile: (profile: Partial<UserProfile>) => void;
  updateCalibration: (calibration: CalibrationParameters) => void;
  loadHistory: (days: number) => Promise<void>;
  exportData: () => any;
  importData: (data: any) => void;
}

export const useTrainingLoad = (): UseTrainingLoadReturn => {
  const [state, setState] = useState<TrainingLoadState>({
    metrics: null,
    userProfile: null,
    calibration: null,
    workoutHistory: [],
    history: [],
    loading: false,
    error: null,
    initialized: false,
  });

  const serviceRef = useRef<TrainingLoadService | null>(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);


  /**
   * Initialize training load service
   */
  const initialize = useCallback(async (profileInput?: Partial<UserProfile>) => {
    if (!isMountedRef.current) return;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      // Create or update user profile
      let profile: UserProfile;
      if (profileInput) {
        profile = {
          ...PersonalizationEngine.createDefaultProfile(profileInput.age, profileInput.sex),
          ...profileInput,
        };
      } else {
        // Load from storage or create default
        profile = await loadUserProfileFromStorage() || 
                   PersonalizationEngine.createDefaultProfile();
      }

      // Validate profile
      const validation = PersonalizationEngine.validateProfile(profile);
      if (!validation.valid) {
        throw new Error(`Invalid user profile: ${validation.errors.join(', ')}`);
      }

      // Check if sample data should be used
      if (sampleDataService.shouldUseTrainingLoadSampleData()) {
        const sampleData = sampleDataService.getTrainingLoadSampleData();
        
        if (isMountedRef.current && sampleData) {
          setState(prev => ({
            ...prev,
            metrics: sampleData,
            userProfile: profile,
            calibration: null,
            workoutHistory: [],
            loading: false,
            initialized: true,
          }));
          return;
        }
      }

      // Load calibration from storage
      const calibration = await loadCalibrationFromStorage();

      // Create service instance
      serviceRef.current = new TrainingLoadService(profile, undefined, calibration);

      // Load workout history
      await serviceRef.current.loadWorkoutHistory(28);

      // Calculate current metrics
      const result = await serviceRef.current.calculateTrainingLoad();

      if (!result.success) {
        throw new Error(result.error || 'Failed to calculate training load');
      }

      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          metrics: result.data || null,
          userProfile: profile,
          calibration: calibration,
          workoutHistory: serviceRef.current?.getWorkoutHistory() || [],
          loading: false,
          initialized: true,
        }));

        // Save to storage
        await saveToStorage(profile, calibration);
      }
    } catch (error) {
      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Failed to initialize training load',
        }));
      }
    }
  }, []);

  /**
   * Refresh training load data
   */
  const refresh = useCallback(async () => {
    const runId = `trainingLoad-${Date.now()}`;
    const start = Date.now();
    console.log(`[Refresh][trainingLoad][${runId}] start`);

    if (!isMountedRef.current) return;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      // Check if sample data should be used
      if (sampleDataService.shouldUseTrainingLoadSampleData()) {
        const sampleData = sampleDataService.getTrainingLoadSampleData();
        
        if (isMountedRef.current && sampleData) {
          setState(prev => ({
            ...prev,
            metrics: sampleData,
            loading: false,
          }));
          return;
        }
      }

      // Use real data if no service available
      if (!serviceRef.current) {
        throw new Error('Training load service not initialized');
      }

      // Reload workout history
      await serviceRef.current.loadWorkoutHistory(28);

      // Recalculate metrics
      const result = await serviceRef.current.calculateTrainingLoad();

      if (!result.success) {
        throw new Error(result.error || 'Failed to refresh training load');
      }

      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          metrics: result.data || null,
          workoutHistory: serviceRef.current?.getWorkoutHistory() || [],
          loading: false,
        }));
        console.log(`[Refresh][trainingLoad][${runId}] success in ${Date.now() - start}ms`);
      }
    } catch (error) {
      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Failed to refresh training load',
        }));
        console.error(`[Refresh][trainingLoad][${runId}] failed in ${Date.now() - start}ms:`, error);
      }
    }
  }, []);

  /**
   * Process a single workout
   */
  const processWorkout = useCallback(async (workout: WorkoutData) => {
    if (!serviceRef.current || !isMountedRef.current) return;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      const result = await serviceRef.current.processWorkout(workout);

      if (!result.success) {
        throw new Error(result.error || 'Failed to process workout');
      }

      // Recalculate metrics
      const metricsResult = await serviceRef.current.calculateTrainingLoad();

      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          metrics: metricsResult.data || null,
          workoutHistory: serviceRef.current?.getWorkoutHistory() || [],
          loading: false,
        }));
      }
    } catch (error) {
      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Failed to process workout',
        }));
      }
    }
  }, []);

  /**
   * Update user profile
   */
  const updateUserProfile = useCallback((profile: Partial<UserProfile>) => {
    if (!serviceRef.current) return;

    serviceRef.current.updateUserProfile(profile);
    const updatedProfile = serviceRef.current.getUserProfile();

    setState(prev => ({
      ...prev,
      userProfile: updatedProfile,
    }));

    // Save to storage
    saveUserProfileToStorage(updatedProfile);
  }, []);

  /**
   * Update calibration
   */
  const updateCalibration = useCallback((calibration: CalibrationParameters) => {
    if (!serviceRef.current) return;

    serviceRef.current.updateCalibration(calibration);

    setState(prev => ({
      ...prev,
      calibration,
    }));

    // Save to storage
    saveCalibrationToStorage(calibration);
  }, []);

  /**
   * Load historical data
   */
  const loadHistory = useCallback(async (days: number) => {
    if (!serviceRef.current || !isMountedRef.current) return;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const workouts = serviceRef.current.getWorkoutHistory();
      const history = RollupCalculator.generateHistory(
        workouts,
        startDate.toISOString(),
        endDate.toISOString()
      );

      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          history,
          loading: false,
        }));
      }
    } catch (error) {
      if (isMountedRef.current) {
        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Failed to load history',
        }));
      }
    }
  }, []);

  /**
   * Export training load data
   */
  const exportData = useCallback(() => {
    if (!serviceRef.current) return null;
    return serviceRef.current.exportData();
  }, []);

  /**
   * Import training load data
   */
  const importData = useCallback((data: any) => {
    if (!serviceRef.current) return;

    serviceRef.current.importData(data);

    setState(prev => ({
      ...prev,
      userProfile: data.userProfile || prev.userProfile,
      calibration: data.calibration || prev.calibration,
      workoutHistory: data.workoutHistory || prev.workoutHistory,
    }));
  }, []);

  /**
   * Force refresh training load data (useful when sample data state changes)
   */
  const forceRefresh = useCallback(async () => {
    if (!state.initialized) return;
    
    // Re-initialize to pick up any sample data changes
    await initialize();
  }, [state.initialized, initialize]);

  return {
    // State
    metrics: state.metrics,
    userProfile: state.userProfile,
    calibration: state.calibration,
    workoutHistory: state.workoutHistory,
    history: state.history,
    loading: state.loading,
    error: state.error,
    initialized: state.initialized,

    // Actions
    initialize,
    refresh,
    forceRefresh,
    processWorkout,
    updateUserProfile,
    updateCalibration,
    loadHistory,
    exportData,
    importData,
  };
};

// Storage helpers (implement based on your storage solution)
async function loadUserProfileFromStorage(): Promise<UserProfile | null> {
  try {
    // TODO: Implement AsyncStorage or similar
    // const stored = await AsyncStorage.getItem('training_load_profile');
    // return stored ? JSON.parse(stored) : null;
    return null;
  } catch (error) {
    console.error('Error loading user profile:', error);
    return null;
  }
}

async function saveUserProfileToStorage(profile: UserProfile): Promise<void> {
  try {
    // TODO: Implement AsyncStorage or similar
    // await AsyncStorage.setItem('training_load_profile', JSON.stringify(profile));
  } catch (error) {
    console.error('Error saving user profile:', error);
  }
}

async function loadCalibrationFromStorage(): Promise<CalibrationParameters | null> {
  try {
    // TODO: Implement AsyncStorage or similar
    // const stored = await AsyncStorage.getItem('training_load_calibration');
    // return stored ? JSON.parse(stored) : null;
    return null;
  } catch (error) {
    console.error('Error loading calibration:', error);
    return null;
  }
}

async function saveCalibrationToStorage(calibration: CalibrationParameters): Promise<void> {
  try {
    // TODO: Implement AsyncStorage or similar
    // await AsyncStorage.setItem('training_load_calibration', JSON.stringify(calibration));
  } catch (error) {
    console.error('Error saving calibration:', error);
  }
}

async function saveToStorage(profile: UserProfile, calibration: CalibrationParameters): Promise<void> {
  await Promise.all([
    saveUserProfileToStorage(profile),
    saveCalibrationToStorage(calibration),
  ]);
}

