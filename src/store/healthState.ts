import { HealthMetrics, ReadinessComponents, SleepScoreComponents, StressScoreComponents, ReadinessData } from '../types/health';
import { StressData } from '../services/StressService';

/**
 * Normalized health state structure
 */
export interface NormalizedHealthState {
  // Core data entities
  entities: {
    metrics: HealthMetrics | null;
    readinessComponents: ReadinessComponents | null;
    sleepScoreComponents: SleepScoreComponents | null;
    stressScoreComponents: StressScoreComponents | null;
    stressData: StressData | null;
    readinessData: ReadinessData | null;
  };
  
  // UI state
  ui: {
    loading: boolean;
    error: string | null;
    permissionState: 'checking' | 'granted' | 'denied' | 'not_requested';
  };
  
  // Metadata
  meta: {
    lastFetch: number | null;
    fetchCount: number;
    isInitialized: boolean;
  };
}

/**
 * Initial state
 */
export const initialHealthState: NormalizedHealthState = {
  entities: {
    metrics: null,
    readinessComponents: null,
    sleepScoreComponents: null,
    stressScoreComponents: null,
    stressData: null,
    readinessData: null,
  },
  ui: {
    loading: false,
    error: null,
    permissionState: 'not_requested',
  },
  meta: {
    lastFetch: null,
    fetchCount: 0,
    isInitialized: false,
  },
};

/**
 * Selectors for accessing normalized state
 */
export const healthSelectors = {
  // Entity selectors
  getMetrics: (state: NormalizedHealthState) => state.entities.metrics,
  getReadinessComponents: (state: NormalizedHealthState) => state.entities.readinessComponents,
  getSleepScoreComponents: (state: NormalizedHealthState) => state.entities.sleepScoreComponents,
  getStressScoreComponents: (state: NormalizedHealthState) => state.entities.stressScoreComponents,
  getStressData: (state: NormalizedHealthState) => state.entities.stressData,
  getReadinessData: (state: NormalizedHealthState) => state.entities.readinessData,

  // UI selectors
  isLoading: (state: NormalizedHealthState) => state.ui.loading,
  getError: (state: NormalizedHealthState) => state.ui.error,
  getPermissionState: (state: NormalizedHealthState) => state.ui.permissionState,

  // Meta selectors
  getLastFetch: (state: NormalizedHealthState) => state.meta.lastFetch,
  getFetchCount: (state: NormalizedHealthState) => state.meta.fetchCount,
  isInitialized: (state: NormalizedHealthState) => state.meta.isInitialized,

  // Computed selectors
  hasValidData: (state: NormalizedHealthState) => {
    return !!(
      state.entities.metrics &&
      state.entities.readinessComponents &&
      state.entities.sleepScoreComponents &&
      state.entities.stressData
    );
  },

  // Metric-specific selectors
  getMainMetrics: (state: NormalizedHealthState) => {
    const metrics = state.entities.metrics;
    if (!metrics) return null;
    
    return {
      recovery: metrics.recovery,
      strain: metrics.strain,
      sleep: metrics.sleep,
      readiness: metrics.readiness,
      stressScore: metrics.stressScore,
    };
  },

  getSecondaryMetrics: (state: NormalizedHealthState) => {
    const metrics = state.entities.metrics;
    if (!metrics) return null;
    
    return {
      heartRate: metrics.heartRate,
      steps: metrics.steps,
      calories: metrics.calories,
    };
  },

  // Derived state selectors
  getDataAge: (state: NormalizedHealthState) => {
    if (!state.meta.lastFetch) return null;
    return Date.now() - state.meta.lastFetch;
  },

  isDataStale: (state: NormalizedHealthState, maxAge: number = 300000) => { // 5 minutes default
    const dataAge = healthSelectors.getDataAge(state);
    return dataAge ? dataAge > maxAge : true;
  },
};

/**
 * Action types for state updates
 */
export type HealthAction = 
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_PERMISSION_STATE'; payload: 'checking' | 'granted' | 'denied' | 'not_requested' }
  | { type: 'SET_METRICS'; payload: HealthMetrics }
  | { type: 'SET_READINESS_COMPONENTS'; payload: ReadinessComponents }
  | { type: 'SET_SLEEP_SCORE_COMPONENTS'; payload: SleepScoreComponents }
  | { type: 'SET_STRESS_SCORE_COMPONENTS'; payload: StressScoreComponents }
  | { type: 'SET_STRESS_DATA'; payload: StressData }
  | { type: 'SET_READINESS_DATA'; payload: ReadinessData }
  | { type: 'RESET_STATE' }
  | { type: 'UPDATE_META'; payload: Partial<NormalizedHealthState['meta']> };

/**
 * Reducer for normalized health state
 */
export const healthReducer = (
  state: NormalizedHealthState = initialHealthState,
  action: HealthAction
): NormalizedHealthState => {
  switch (action.type) {
    case 'SET_LOADING':
      return {
        ...state,
        ui: { ...state.ui, loading: action.payload },
      };

    case 'SET_ERROR':
      return {
        ...state,
        ui: { ...state.ui, error: action.payload },
      };

    case 'SET_PERMISSION_STATE':
      return {
        ...state,
        ui: { ...state.ui, permissionState: action.payload },
      };

    case 'SET_METRICS':
      return {
        ...state,
        entities: { ...state.entities, metrics: action.payload },
        meta: { ...state.meta, lastFetch: Date.now(), isInitialized: true },
      };

    case 'SET_READINESS_COMPONENTS':
      return {
        ...state,
        entities: { ...state.entities, readinessComponents: action.payload },
      };

    case 'SET_SLEEP_SCORE_COMPONENTS':
      return {
        ...state,
        entities: { ...state.entities, sleepScoreComponents: action.payload },
      };

    case 'SET_STRESS_SCORE_COMPONENTS':
      return {
        ...state,
        entities: { ...state.entities, stressScoreComponents: action.payload },
      };

    case 'SET_STRESS_DATA':
      return {
        ...state,
        entities: { ...state.entities, stressData: action.payload },
      };

    case 'SET_READINESS_DATA':
      return {
        ...state,
        entities: { ...state.entities, readinessData: action.payload },
      };

    case 'UPDATE_META':
      return {
        ...state,
        meta: { ...state.meta, ...action.payload },
      };

    case 'RESET_STATE':
      return initialHealthState;

    default:
      return state;
  }
};

