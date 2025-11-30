import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import {
  StabilityData,
  StabilityScoreComponents,
  StabilityBand,
  StabilityStatus,
} from '../types/health';
import { HealthStabilityService } from '../services/HealthStabilityService';
import { StabilityDataFetcher } from '../services/StabilityDataFetcher';
import { sampleDataService } from '../services/SampleDataService';
import { useHealthDataFetch } from './useHealthDataFetch';

export interface StabilityState {
  data: StabilityData | null;
  components: StabilityScoreComponents | null;
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
}

export interface UseStabilityReturn {
  // State
  stabilityState: StabilityState;
  
  // Data
  stabilityScore: number;
  stabilityBand: StabilityBand;
  stabilityStatus: StabilityStatus;
  isProvisional: boolean;
  validNights30d: number;
  validNights90d: number;
  missingNights: number;
  trend30d: number;
  trend90d: number;
  
  // Actions
  fetchStabilityData: () => Promise<void>;
  refreshStabilityData: () => Promise<void>;
  clearError: () => void;
  
  // Computed values
  isLoading: boolean;
  hasError: boolean;
  hasData: boolean;
  canCalculateScore: boolean;
  
  // Component breakdown
  instabilityScores: StabilityScoreComponents['instabilityScores'] | null;
  instabilityIndex: number;
  ewmaInstability: number;
}

/**
 * Custom hook for Health Stability Monitor
 * 
 * Manages state, data fetching, and calculations for the stability monitor.
 * Provides computed values and actions for UI components.
 */
export const useHealthStability = (): UseStabilityReturn => {
  const [stabilityState, setStabilityState] = useState<StabilityState>({
    data: null,
    components: null,
    loading: false,
    error: null,
    lastUpdated: null,
  });

  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  /**
   * Fetch stability data and calculate score
   */
  const fetchStabilityData = useCallback(async (): Promise<void> => {
    if (!isMountedRef.current) return;

    setStabilityState(prev => ({ ...prev, loading: true, error: null }));

    try {
      console.log('🔄 [useHealthStability] Fetching stability data from HealthKit...');
      
      // First, check if sample data is explicitly loaded (for testing)
      const sampleState = sampleDataService.getStabilityState();
      if (sampleState.isStabilityLoaded && sampleState.stabilityData && sampleState.stabilityComponents) {
        console.log('📊 [useHealthStability] Using stability sample data');
        
        if (!isMountedRef.current) return;

        setStabilityState(prev => ({
          ...prev,
          data: sampleState.stabilityData,
          components: sampleState.stabilityComponents,
          loading: false,
          lastUpdated: new Date().toISOString(),
        }));

        console.log('✅ [useHealthStability] Stability sample data loaded successfully');
        console.log(`📊 [useHealthStability] Stability Score: ${sampleState.stabilityComponents.stabilityScore}, Band: ${sampleState.stabilityComponents.stabilityBand}`);
        return;
      }
      
      // Try to fetch real data from HealthKit (same approach as stress score)
      console.log('📊 [useHealthStability] Fetching real stability data from HealthKit...');
      const stabilityData = await StabilityDataFetcher.fetchStabilityData();
      
      console.log(`✅ [useHealthStability] Fetched stability data: ${stabilityData.nights30d.length} nights (30d), ${stabilityData.nights90d.length} nights (90d)`);
      console.log(`📊 [useHealthStability] HRV nights: ${stabilityData.nights30d.filter(n => n.hrv > 0).length} out of ${stabilityData.nights30d.length}`);
      
      // Calculate stability score from the fetched data
      const stabilityComponents = HealthStabilityService.calculateStabilityScore(stabilityData);
      
      console.log(`✅ [useHealthStability] Calculated stability score: ${stabilityComponents.stabilityScore}, Band: ${stabilityComponents.stabilityBand}`);
      console.log(`📊 [useHealthStability] HRV Variability: ${stabilityComponents.instabilityScores?.hrvVariability ?? 'N/A'}`);
      
      if (!isMountedRef.current) return;

      setStabilityState(prev => ({
        ...prev,
        data: stabilityData,
        components: stabilityComponents,
        loading: false,
        lastUpdated: new Date().toISOString(),
      }));

      console.log('✅ [useHealthStability] Stability data loaded and calculated successfully');
      
    } catch (error) {
      if (!isMountedRef.current) return;

      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch stability data';
      console.error('❌ [useHealthStability] Error fetching stability data:', errorMessage);
      
      setStabilityState(prev => ({
        ...prev,
        loading: false,
        error: errorMessage,
      }));

      // Show user-friendly error message
      Alert.alert(
        'Stability Data Error',
        'Unable to load stability data. Please check your HealthKit permissions and try again.',
        [{ text: 'OK' }]
      );
    }
  }, []);

  /**
   * Refresh stability data (force refetch)
   */
  const refreshStabilityData = useCallback(async (): Promise<void> => {
    console.log('🔄 Refreshing stability data...');
    await fetchStabilityData();
  }, [fetchStabilityData]);

  /**
   * Clear error state
   */
  const clearError = useCallback((): void => {
    setStabilityState(prev => ({ ...prev, error: null }));
  }, []);

  // Computed values
  const isLoading = stabilityState.loading;
  const hasError = !!stabilityState.error;
  const hasData = !!stabilityState.data && !!stabilityState.components;
  const canCalculateScore = hasData && stabilityState.components!.validNights30d >= 21;

  // Stability score data
  const stabilityScore = stabilityState.components?.stabilityScore || 0;
  const stabilityBand = stabilityState.components?.stabilityBand || 'Variable';
  const stabilityStatus = stabilityState.components?.status || 'collecting_data';
  const isProvisional = stabilityState.components?.isProvisional || true;
  const validNights30d = stabilityState.components?.validNights30d || 0;
  const validNights90d = stabilityState.components?.validNights90d || 0;
  const missingNights = stabilityState.components?.missingNights || 0;
  const trend30d = stabilityState.components?.trend30d || 0;
  const trend90d = stabilityState.components?.trend90d || 0;

  // Component breakdown
  const instabilityScores = stabilityState.components?.instabilityScores || null;
  const instabilityIndex = stabilityState.components?.instabilityIndex || 0;
  const ewmaInstability = stabilityState.components?.ewmaInstability || 0;

  // Auto-fetch on mount
  useEffect(() => {
    fetchStabilityData();
  }, [fetchStabilityData]);

  return {
    // State
    stabilityState,
    
    // Data
    stabilityScore,
    stabilityBand,
    stabilityStatus,
    isProvisional,
    validNights30d,
    validNights90d,
    missingNights,
    trend30d,
    trend90d,
    
    // Actions
    fetchStabilityData,
    refreshStabilityData,
    clearError,
    
    // Computed values
    isLoading,
    hasError,
    hasData,
    canCalculateScore,
    
    // Component breakdown
    instabilityScores,
    instabilityIndex,
    ewmaInstability,
  };
};

/**
 * Hook for stability data only (without calculations)
 * Useful for components that need raw data
 * 
 * Migrated to use useHealthDataFetch for consistent data fetching patterns.
 * This reduces code from ~35 lines to ~10 lines while maintaining the same API.
 */
export const useStabilityData = () => {
  return useHealthDataFetch<StabilityData>({
    fetchFn: () => StabilityDataFetcher.fetchStabilityData(),
    errorOptions: {
      skipAuthErrors: true,
    },
  });
};

/**
 * Hook for stability calculations only
 * Useful for components that have data but need calculations
 */
export const useStabilityCalculations = (data: StabilityData | null) => {
  const [components, setComponents] = useState<StabilityScoreComponents | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculateScore = useCallback(async () => {
    if (!data) {
      setComponents(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const stabilityComponents = HealthStabilityService.calculateStabilityScore(data);
      setComponents(stabilityComponents);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to calculate stability score';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [data]);

  useEffect(() => {
    calculateScore();
  }, [calculateScore]);

  return {
    components,
    loading,
    error,
    recalculate: calculateScore,
  };
};

export default useHealthStability;
