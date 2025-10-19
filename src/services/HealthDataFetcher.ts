import { HealthKitService } from './HealthKitBridge';
import { HealthKitAuthorizationError, HealthKitNoDataError, HealthKitError } from './HealthKitErrors';
import { validateHealthMetric, createValidatedHealthMetrics } from '../types/healthValidators';
import { HealthMetrics } from '../types/health';

/**
 * Configuration for data fetching
 */
export interface FetchConfig {
  timeRange: {
    days: number;
  };
  retryAttempts: number;
  timeoutMs: number;
  validateData: boolean;
}

export interface FetchResult<T> {
  data: T;
  isRealData: boolean;
  timestamp: number;
  source: 'healthkit' | 'sample' | 'fallback';
  errors: string[];
}

export interface HealthDataFetchResult {
  basicMetrics: FetchResult<Partial<HealthMetrics>>;
  readinessData: FetchResult<any>;
  sleepData: FetchResult<any>;
  stressData: FetchResult<any>;
  allErrors: string[];
  fetchDuration: number;
}

/**
 * Unified health data fetching service with consistent error handling
 */
export class HealthDataFetcher {
  private static readonly DEFAULT_CONFIG: FetchConfig = {
    timeRange: { days: 7 },
    retryAttempts: 2,
    timeoutMs: 10000,
    validateData: true,
  };

  /**
   * Fetch all health data with unified error handling
   */
  static async fetchAllHealthData(config: Partial<FetchConfig> = {}): Promise<HealthDataFetchResult> {
    const finalConfig = { ...this.DEFAULT_CONFIG, ...config };
    const startTime = Date.now();
    const allErrors: string[] = [];

    try {
      // Fetch basic metrics with consistent error handling
      const basicMetrics = await this.fetchBasicMetrics(finalConfig);
      allErrors.push(...basicMetrics.errors);

      // Fetch complex metrics
      const [readinessData, sleepData, stressData] = await Promise.allSettled([
        this.fetchReadinessData(finalConfig),
        this.fetchSleepData(finalConfig),
        this.fetchStressData(finalConfig),
      ]);

      const readinessResult = readinessData.status === 'fulfilled' 
        ? readinessData.value 
        : { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback' as const, errors: ['Readiness data fetch failed'] };
      
      const sleepResult = sleepData.status === 'fulfilled' 
        ? sleepData.value 
        : { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback' as const, errors: ['Sleep data fetch failed'] };
      
      const stressResult = stressData.status === 'fulfilled' 
        ? stressData.value 
        : { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback' as const, errors: ['Stress data fetch failed'] };

      allErrors.push(...readinessResult.errors, ...sleepResult.errors, ...stressResult.errors);

      return {
        basicMetrics,
        readinessData: readinessResult,
        sleepData: sleepResult,
        stressData: stressResult,
        allErrors,
        fetchDuration: Date.now() - startTime,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during data fetch';
      allErrors.push(errorMessage);
      
      return {
        basicMetrics: { data: {}, isRealData: false, timestamp: Date.now(), source: 'fallback', errors: [errorMessage] },
        readinessData: { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback', errors: [errorMessage] },
        sleepData: { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback', errors: [errorMessage] },
        stressData: { data: null, isRealData: false, timestamp: Date.now(), source: 'fallback', errors: [errorMessage] },
        allErrors,
        fetchDuration: Date.now() - startTime,
      };
    }
  }

  /**
   * Fetch basic health metrics with consistent error handling
   */
  private static async fetchBasicMetrics(config: FetchConfig): Promise<FetchResult<Partial<HealthMetrics>>> {
    const errors: string[] = [];
    const metrics: Partial<HealthMetrics> = {};

    // Define fetch operations with their validation rules
    const fetchOperations = [
      { key: 'steps' as keyof HealthMetrics, fetcher: () => HealthKitService.getSteps(), validator: (val: any) => validateHealthMetric('steps', val) },
      { key: 'distance' as keyof HealthMetrics, fetcher: () => HealthKitService.getDistance(), validator: (val: any) => validateHealthMetric('distance', val) },
      { key: 'calories' as keyof HealthMetrics, fetcher: () => HealthKitService.getActiveCalories(), validator: (val: any) => validateHealthMetric('calories', val) },
      { key: 'heartRate' as keyof HealthMetrics, fetcher: () => HealthKitService.getHeartRate(), validator: (val: any) => validateHealthMetric('heartRate', val) },
      { key: 'weight' as keyof HealthMetrics, fetcher: () => HealthKitService.getWeight(), validator: (val: any) => validateHealthMetric('weight', val) },
      { key: 'height' as keyof HealthMetrics, fetcher: () => HealthKitService.getHeight(), validator: (val: any) => validateHealthMetric('height', val) },
      { key: 'heartRateVariability' as keyof HealthMetrics, fetcher: () => HealthKitService.getHeartRateVariability(), validator: (val: any) => validateHealthMetric('heartRateVariability', val) },
      { key: 'bodyTemperature' as keyof HealthMetrics, fetcher: () => HealthKitService.getBodyTemperature(), validator: (val: any) => validateHealthMetric('bodyTemperature', val) },
    ];

    // Fetch all metrics with individual error handling
    const results = await Promise.allSettled(
      fetchOperations.map(async ({ key, fetcher, validator }) => {
        try {
          const value = await this.fetchWithRetry(fetcher, config.retryAttempts, config.timeoutMs);
          
          if (config.validateData && !validator(value)) {
            throw new Error(`Invalid ${key} value: ${value}`);
          }
          
          return { key, value, isRealData: true };
        } catch (error) {
          const errorMessage = this.getErrorMessage(error, key);
          errors.push(errorMessage);
          
          // Return fallback value
          return { 
            key, 
            value: this.getFallbackValue(key), 
            isRealData: false 
          };
        }
      })
    );

    // Process results
    let isRealData = false;
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        const { key, value, isRealData: real } = result.value;
        metrics[key] = value;
        if (real) isRealData = true;
      }
    });

    return {
      data: createValidatedHealthMetrics(metrics),
      isRealData,
      timestamp: Date.now(),
      source: isRealData ? 'healthkit' : 'fallback',
      errors,
    };
  }

  /**
   * Fetch readiness data
   */
  private static async fetchReadinessData(config: FetchConfig): Promise<FetchResult<any>> {
    const errors: string[] = [];
    
    try {
      const [readiness, components] = await Promise.all([
        this.fetchWithRetry(() => HealthKitService.getReadiness(), config.retryAttempts, config.timeoutMs),
        this.fetchWithRetry(() => HealthKitService.getReadinessComponents(), config.retryAttempts, config.timeoutMs),
      ]);

      return {
        data: { readiness, components },
        isRealData: true,
        timestamp: Date.now(),
        source: 'healthkit',
        errors: [],
      };
    } catch (error) {
      const errorMessage = this.getErrorMessage(error, 'readiness');
      errors.push(errorMessage);
      
      return {
        data: null,
        isRealData: false,
        timestamp: Date.now(),
        source: 'fallback',
        errors,
      };
    }
  }

  /**
   * Fetch sleep data
   */
  private static async fetchSleepData(config: FetchConfig): Promise<FetchResult<any>> {
    const errors: string[] = [];
    
    try {
      const sleepData = await this.fetchWithRetry(() => HealthKitService.getSleepData(), config.retryAttempts, config.timeoutMs);
      
      return {
        data: sleepData,
        isRealData: true,
        timestamp: Date.now(),
        source: 'healthkit',
        errors: [],
      };
    } catch (error) {
      const errorMessage = this.getErrorMessage(error, 'sleep');
      errors.push(errorMessage);
      
      return {
        data: null,
        isRealData: false,
        timestamp: Date.now(),
        source: 'fallback',
        errors,
      };
    }
  }

  /**
   * Fetch stress data
   */
  private static async fetchStressData(config: FetchConfig): Promise<FetchResult<any>> {
    const errors: string[] = [];
    
    try {
      // Stress data requires multiple metrics
      const [heartRate, hrv, temperature, steps] = await Promise.allSettled([
        this.fetchWithRetry(() => HealthKitService.getHeartRate(), config.retryAttempts, config.timeoutMs),
        this.fetchWithRetry(() => HealthKitService.getHeartRateVariability(), config.retryAttempts, config.timeoutMs),
        this.fetchWithRetry(() => HealthKitService.getBodyTemperature(), config.retryAttempts, config.timeoutMs),
        this.fetchWithRetry(() => HealthKitService.getSteps(), config.retryAttempts, config.timeoutMs),
      ]);

      const stressInputs = {
        heartRate: heartRate.status === 'fulfilled' ? heartRate.value : 0,
        hrv: hrv.status === 'fulfilled' ? hrv.value : 0,
        temperature: temperature.status === 'fulfilled' ? temperature.value : 0,
        steps: steps.status === 'fulfilled' ? steps.value : 0,
      };

      return {
        data: stressInputs,
        isRealData: Object.values(stressInputs).some(val => val > 0),
        timestamp: Date.now(),
        source: Object.values(stressInputs).some(val => val > 0) ? 'healthkit' : 'fallback',
        errors: [],
      };
    } catch (error) {
      const errorMessage = this.getErrorMessage(error, 'stress');
      errors.push(errorMessage);
      
      return {
        data: null,
        isRealData: false,
        timestamp: Date.now(),
        source: 'fallback',
        errors,
      };
    }
  }

  /**
   * Fetch with retry logic
   */
  private static async fetchWithRetry<T>(
    fetcher: () => Promise<T>,
    retryAttempts: number,
    timeoutMs: number
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= retryAttempts; attempt++) {
      try {
        return await Promise.race([
          fetcher(),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('Request timeout')), timeoutMs)
          ),
        ]);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < retryAttempts) {
          // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        }
      }
    }
    
    throw lastError || new Error('Unknown error');
  }

  /**
   * Get user-friendly error message
   */
  private static getErrorMessage(error: unknown, metric: string): string {
    if (error instanceof HealthKitAuthorizationError) {
      return `${metric} authorization not granted`;
    }
    if (error instanceof HealthKitNoDataError) {
      return `No ${metric} data available`;
    }
    if (error instanceof HealthKitError) {
      return `${metric} error: ${error.message}`;
    }
    return `${metric} fetch failed: ${error instanceof Error ? error.message : String(error)}`;
  }

  /**
   * Get fallback value for a metric
   */
  private static getFallbackValue(metric: keyof HealthMetrics): number {
    const fallbacks: Partial<Record<keyof HealthMetrics, number>> = {
      steps: 0,
      distance: 0,
      calories: 0,
      heartRate: 70,
      weight: 70,
      height: 170,
      heartRateVariability: 30,
      bodyTemperature: 36.5,
      recovery: 0,
      strain: 0,
      sleep: 0,
      readiness: 0,
      stressScore: 0,
      bloodPressureSystolic: 120,
      bloodPressureDiastolic: 80,
      sleepDuration: 0,
      sleepDebt: 0,
      activityLoad: 0,
      restingHeartRate: 0,
    };
    
    return fallbacks[metric] || 0;
  }
}

