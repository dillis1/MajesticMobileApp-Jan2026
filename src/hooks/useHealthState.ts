import { useReducer, useCallback, useMemo } from 'react';
import { 
  NormalizedHealthState, 
  initialHealthState, 
  healthReducer, 
  healthSelectors,
  HealthAction 
} from '../store/healthState';

/**
 * Custom hook for managing normalized health state
 */
export const useHealthState = () => {
  const [state, dispatch] = useReducer(healthReducer, initialHealthState);

  // Action creators
  const actions = useMemo(() => ({
    setLoading: (loading: boolean) => 
      dispatch({ type: 'SET_LOADING', payload: loading }),
    
    setError: (error: string | null) => 
      dispatch({ type: 'SET_ERROR', payload: error }),
    
    setPermissionState: (permissionState: 'checking' | 'granted' | 'denied' | 'not_requested') => 
      dispatch({ type: 'SET_PERMISSION_STATE', payload: permissionState }),
    
    setMetrics: (metrics: any) => 
      dispatch({ type: 'SET_METRICS', payload: metrics }),
    
    setReadinessComponents: (components: any) => 
      dispatch({ type: 'SET_READINESS_COMPONENTS', payload: components }),
    
    setSleepScoreComponents: (components: any) => 
      dispatch({ type: 'SET_SLEEP_SCORE_COMPONENTS', payload: components }),
    
    setStressScoreComponents: (components: any) => 
      dispatch({ type: 'SET_STRESS_SCORE_COMPONENTS', payload: components }),
    
    setStressData: (data: any) => 
      dispatch({ type: 'SET_STRESS_DATA', payload: data }),
    
    setReadinessData: (data: any) => 
      dispatch({ type: 'SET_READINESS_DATA', payload: data }),
    
    updateMeta: (meta: Partial<NormalizedHealthState['meta']>) => 
      dispatch({ type: 'UPDATE_META', payload: meta }),
    
    resetState: () => 
      dispatch({ type: 'RESET_STATE' }),
  }), []);

  // Memoized selectors
  const selectors = useMemo(() => ({
    // Entity selectors
    metrics: healthSelectors.getMetrics(state),
    readinessComponents: healthSelectors.getReadinessComponents(state),
    sleepScoreComponents: healthSelectors.getSleepScoreComponents(state),
    stressScoreComponents: healthSelectors.getStressScoreComponents(state),
    stressData: healthSelectors.getStressData(state),
    readinessData: healthSelectors.getReadinessData(state),

    // UI selectors
    loading: healthSelectors.isLoading(state),
    error: healthSelectors.getError(state),
    permissionState: healthSelectors.getPermissionState(state),

    // Meta selectors
    lastFetch: healthSelectors.getLastFetch(state),
    fetchCount: healthSelectors.getFetchCount(state),
    isInitialized: healthSelectors.isInitialized(state),

    // Computed selectors
    hasValidData: healthSelectors.hasValidData(state),
    mainMetrics: healthSelectors.getMainMetrics(state),
    secondaryMetrics: healthSelectors.getSecondaryMetrics(state),
    dataAge: healthSelectors.getDataAge(state),
    isDataStale: healthSelectors.isDataStale(state),
  }), [state]);

  return {
    state,
    actions,
    selectors,
  };
};

