import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { FitnessService } from '../services/FitnessService';
import { sampleDataService } from '../services/SampleDataService';
import { 
  HealthKitAuthorizationError,
  HealthKitNoDataError
} from '../services/HealthKitErrors';
import { 
  FitnessData, 
  FitnessBand, 
  FitnessStatus,
  VO2MaxSample
} from '../types/health';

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
      // Check if sample data should be used
      if (sampleDataService.shouldUseFitnessSampleData()) {
        const sampleFitnessData = sampleDataService.getFitnessSampleData();
        if (sampleFitnessData) {
          console.log('📊 Using fitness sample data from SampleDataService');
          return { fitnessData: sampleFitnessData, isRealData: false };
        }
      }

      // Fetch real VO₂ max data from HealthKit
      let vo2MaxSamples: VO2MaxSample[] = [];
      let isRealData = false;

      try {
        const rawSamples = await HealthKitService.getVO2MaxSamples(90);
        console.log('✅ REAL VO₂ max samples fetched successfully:', rawSamples.length);
        
        // Transform raw HealthKit samples to our format
        vo2MaxSamples = rawSamples.map((sample: any) => ({
          value: sample.value,
          date: sample.startDate,
          source: sample.sourceRevision?.source?.name || 'Apple Watch',
          testType: sample.metadata?.HKVO2MaxTestType || 'predicted',
          metadata: sample.metadata
        })).filter((sample: VO2MaxSample) => 
          sample.source === 'Apple Watch' && 
          sample.testType === 'predicted'
        );
        
        isRealData = vo2MaxSamples.length > 0;
        console.log(`✅ Filtered to ${vo2MaxSamples.length} Apple Watch predicted samples`);
        
      } catch (error: unknown) {
        if (error instanceof HealthKitAuthorizationError) {
          console.log('🔒 VO₂ max authorization not granted');
        } else if (error instanceof HealthKitNoDataError) {
          console.log('📊 No VO₂ max data available');
        } else {
          console.log('⚠️ Error fetching VO₂ max data:', error);
        }
        
        // No fallback data - only show data when sample data is loaded through settings
        console.log('📊 No fitness data available - load sample data through settings to see fitness metrics');
        throw new Error('No fitness data available');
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

      console.log('✅ Fitness score calculated:', {
        score: fitnessData.components.fitnessScore,
        band: fitnessData.components.fitnessBand,
        status: fitnessData.components.status,
        vo2Max: fitnessData.components.vo2MaxSmoothed,
        samples: fitnessData.components.validSamples30d
      });

      return { fitnessData, isRealData };

    } catch (error: unknown) {
      console.error('❌ Error calculating fitness score:', error);
      throw error;
    }
  }, []);

  const fetchFitnessData = useCallback(async () => {
    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      const { fitnessData, isRealData } = await calculateFitnessScore();
      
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
      console.error('❌ Error fetching fitness data:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch fitness data';
      setState(prev => ({
        ...prev,
        loading: false,
        error: errorMessage,
      }));
    }
  }, [calculateFitnessScore]);

  const refreshFitnessData = useCallback(() => {
    console.log('🔄 Refreshing fitness data...');
    fetchFitnessData();
  }, [fetchFitnessData]);

  // Initial data fetch
  useEffect(() => {
    fetchFitnessData();
  }, [fetchFitnessData]);

  // Auto-refresh every 5 minutes when app is active
  useEffect(() => {
    const interval = setInterval(() => {
      if (!state.loading) {
        fetchFitnessData();
      }
    }, 5 * 60 * 1000); // 5 minutes

    return () => clearInterval(interval);
  }, [fetchFitnessData, state.loading]);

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
