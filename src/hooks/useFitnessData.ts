import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HealthKitService from '../services/HealthKitBridge';
import { FitnessService } from '../services/FitnessService';
import { 
  HealthKitAuthorizationError,
  HealthKitNoDataError,
  HealthKitNotInitializedError
} from '../services/HealthKitErrors';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import { 
  FitnessData, 
  FitnessBand, 
  FitnessStatus,
  VO2MaxSample
} from '../types/health';
import AnalyticsService from '../services/AnalyticsService';

export interface FitnessState {
  fitnessData: FitnessData | null;
  fitnessScore: number | undefined;
  fitnessBand: FitnessBand;
  fitnessStatus: FitnessStatus;
  vo2MaxValue: number;
  loading: boolean;
  error: string | null;
  isRealData: boolean;
}

export const useFitnessData = () => {
  const [state, setState] = useState<FitnessState>({
    fitnessData: null,
    fitnessScore: undefined,
    fitnessBand: 'Low',
    fitnessStatus: 'collecting',
    vo2MaxValue: 0,
    loading: false,
    error: null,
    isRealData: false,
  });

  const calculateFitnessScore = useCallback(async (): Promise<{ fitnessData: FitnessData; isRealData: boolean }> => {
    try {
      // Fetch real VO₂ max data from HealthKit only
      let vo2MaxSamples: VO2MaxSample[] = [];
      let isRealData = false;

      try {
        // Ensure HealthKit is initialized before fetching
        await HealthKitService.initialize(HEALTH_PERMISSIONS);
        
        const rawSamples = await HealthKitService.getVO2MaxSamples(90);
        
        // Log raw HealthKit data for verification
        console.log('📊 HealthKit VO₂ max data verification:');
        console.log(`   Total raw samples from HealthKit: ${rawSamples.length}`);
        if (rawSamples.length > 0) {
          console.log(`   First sample:`, {
            value: rawSamples[0].value,
            date: rawSamples[0].startDate,
            source: rawSamples[0].sourceRevision?.source?.name,
            testType: rawSamples[0].metadata?.HKVO2MaxTestType,
          });
          console.log(`   Last sample:`, {
            value: rawSamples[rawSamples.length - 1].value,
            date: rawSamples[rawSamples.length - 1].startDate,
            source: rawSamples[rawSamples.length - 1].sourceRevision?.source?.name,
            testType: rawSamples[rawSamples.length - 1].metadata?.HKVO2MaxTestType,
          });
        }
        
        // Transform raw HealthKit samples to our format
        // Note: HealthKit returns sourceName directly, not nested in sourceRevision
        const allSamples = rawSamples.map((sample: any) => ({
          value: sample.value,
          timestamp: sample.startDate,
          source: sample.sourceName || sample.sourceRevision?.source?.name || 'Unknown',
          testType: String(sample.metadata?.HKVO2MaxTestType ?? 'unknown'),
        }));
        
        // Log first few samples for debugging
        console.log(`   Total samples from HealthKit: ${allSamples.length}`);
        if (allSamples.length > 0) {
          console.log(`   First sample: value=${allSamples[0].value}, source="${allSamples[0].source}"`);
        }
        
        // Filter: accept any sample with a valid VO2Max value (15-80 range is physiologically valid)
        vo2MaxSamples = allSamples.filter((sample: VO2MaxSample) => {
          const hasValidValue = sample.value >= 15 && sample.value <= 80;
          return hasValidValue;
        });
        
        // Log filtered samples
        console.log(`   ✅ Valid samples after filtering: ${vo2MaxSamples.length}`);
        
        // Track raw VO2Max data for diagnostics
        AnalyticsService.trackHealthKitRaw({
          vo2MaxSamples: vo2MaxSamples.length,
          hasError: false,
        });
        
        isRealData = vo2MaxSamples.length > 0;
        
        if (!isRealData) {
          console.warn('⚠️ No valid VO₂ max samples found after filtering');
          console.warn('   Raw sample count was:', rawSamples.length);
          throw new HealthKitNoDataError('No VO₂ max samples found from Apple Watch');
        }
        
        console.log(`✅ Using ${vo2MaxSamples.length} real HealthKit VO₂ max samples`);
        
      } catch (error: unknown) {
        console.log('[Fitness] VO2Max fetch failed:', error?.constructor?.name);
        console.log('[Fitness] Message:', error instanceof Error ? error.message : String(error));
        
        // Don't throw - return graceful error message for card to display
        if (error instanceof HealthKitAuthorizationError) {
          throw new Error('HealthKit authorization required for fitness data');
        } else if (error instanceof HealthKitNoDataError) {
          throw new Error('No VO₂ max data available. Please perform walking workouts with your Apple Watch to generate fitness data.');
        } else if (error instanceof HealthKitNotInitializedError) {
          throw new Error('HealthKit not initialized. Please restart the app.');
        } else {
          throw new Error('Failed to fetch fitness data from HealthKit');
        }
      }

      // Get user demographics (simplified - in production, this would come from user profile)
      const userAge = 30; // Default age
      const userSex: 'male' | 'female' = 'male'; // Default sex

      // Calculate fitness score using FitnessService
      const fitnessData = FitnessService.calculateFitnessScore(
        vo2MaxSamples,
        userAge,
        userSex
      );

      return { fitnessData, isRealData };

    } catch (error: unknown) {
      console.log('[Fitness] Error calculating fitness score:', error);
      throw error;
    }
  }, []);

  const fetchFitnessData = useCallback(async () => {
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    const cacheKey = `fitness_${todayStr}`;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      // Cache-first: try cache for today
      const cachedRaw = await AsyncStorage.getItem(cacheKey);
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw) as { fitnessData: FitnessData; isRealData: boolean };
          if (cached.fitnessData?.components) {
            setState(prev => ({
              ...prev,
              fitnessData: cached.fitnessData,
              fitnessScore: cached.fitnessData.components.fitnessScore,
              fitnessBand: cached.fitnessData.components.fitnessBand,
              fitnessStatus: cached.fitnessData.components.status,
              vo2MaxValue: cached.fitnessData.components.vo2MaxSmoothed,
              isRealData: cached.isRealData,
              loading: false,
              error: null,
            }));
            return;
          }
        } catch {
          // invalid cache
        }
      }

      const { fitnessData, isRealData } = await calculateFitnessScore();

      await AsyncStorage.setItem(cacheKey, JSON.stringify({ fitnessData, isRealData }));

      setState(prev => ({
        ...prev,
        fitnessData,
        fitnessScore: fitnessData.components.fitnessScore,
        fitnessBand: fitnessData.components.fitnessBand,
        fitnessStatus: fitnessData.components.status,
        vo2MaxValue: fitnessData.components.vo2MaxSmoothed,
        isRealData: isRealData,
        loading: false,
        error: null,
      }));
    } catch (err: unknown) {
      console.log('[Fitness] Error fetching fitness data:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch fitness data';
      setState(prev => ({
        ...prev,
        loading: false,
        error: errorMessage,
      }));
    }
  }, [calculateFitnessScore]);

  const refreshFitnessData = useCallback(() => {
    fetchFitnessData();
  }, [fetchFitnessData]);

  // Initial data fetch (cache-first: loads from cache if available for today)
  useEffect(() => {
    fetchFitnessData();
  }, [fetchFitnessData]);

  return {
    // State
    fitnessData: state.fitnessData,
    fitnessScore: state.fitnessScore,
    fitnessBand: state.fitnessBand,
    fitnessStatus: state.fitnessStatus,
    vo2MaxValue: state.vo2MaxValue,
    loading: state.loading,
    error: state.error,
    isRealData: state.isRealData,
    
    // Actions
    refreshFitnessData,
    fetchFitnessData,
    
    // Computed values
    isProvisional: state.fitnessStatus === 'provisional',
    isStable: state.fitnessStatus === 'stable',
    isCollecting: state.fitnessStatus === 'collecting',
    isFrozen: state.fitnessStatus === 'frozen_due_to_gap',
    
    // Band info
    bandInfo: FitnessService.getFitnessBandInfo(state.fitnessBand),
  };
};

export default useFitnessData;
