// Manual HealthKit bridge implementation
import { NativeModules, Platform } from 'react-native';
import { 
  HealthKitNoDataError, 
  HealthKitNotInitializedError,
  HealthKitAuthorizationError,
  parseHealthKitError 
} from './HealthKitErrors';
import { calculateSleepEfficiency } from '../utils/SleepEfficiencyCalculator';
import { SleepTraceReporter } from './SleepTraceReporter';
import { 
  ingestSleepSamplesWithRepair,
  getSelectedSource, 
  SourceType,
  SleepCompleteness,
} from './SleepIngestionService';

// Try to get the native module directly
const { AppleHealthKit } = NativeModules;

// ============================================================================
// Type Definitions
// ============================================================================

export interface HealthKitDateRange {
  startDate: string; // ISO string
  endDate: string;   // ISO string
  limit?: number;
}

export interface HealthKitSample {
  value: number | string;
  startDate: string;
  endDate: string;
  valueType?: string;
  sourceRevision?: {
    source: { name: string };
  };
  metadata?: Record<string, any>;
}

export interface HealthKitResult {
  value: number;
  startDate?: string;
  endDate?: string;
}

export interface SleepAnalysisResult {
  coreSleep: number;
  asleepSleep: number;
  deepSleep: number;
  remSleep: number;
  awakeTime: number;
  timeInBed: number;
  sleepEfficiency: number;
  sleepStartTime: string;
  sleepEndTime: string;
  sleepStartDate: string;
  sleepEndDate: string;
  awakenings: number;
  rawSamples?: HealthKitSample[];
  sourceType?: SourceType | null;
  // Gap repair status
  sleepCompleteness?: SleepCompleteness;
  repairedMinutes?: number;
}

export interface SleepDataResult {
  totalSleep: number;
  sleepStages: HealthKitSample[];
}

export interface HealthKitPermissions {
  [key: string]: boolean | string;
}

type HealthKitCallback<T> = (error: string, result: T) => void;
type HealthKitSamplesCallback = HealthKitCallback<HealthKitSample[]>;
type HealthKitResultCallback = HealthKitCallback<HealthKitResult>;

export interface HealthKitBridge {
  isAvailable: (callback: (error: string, available: boolean) => void) => void;
  initHealthKit: (permissions: HealthKitPermissions, callback: (error: string) => void) => void;
  getStepCount: (options: HealthKitDateRange, callback: HealthKitResultCallback) => void;
  getDistanceWalkingRunning: (options: HealthKitDateRange, callback: HealthKitResultCallback) => void;
  getActiveEnergyBurned: (options: HealthKitDateRange, callback: HealthKitResultCallback) => void;
  getHeartRateSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getHeartRateVariabilitySamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getSleepSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getBodyTemperatureSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWeightSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getHeightSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getVo2MaxSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWorkoutSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Advanced sleep sensors (optional - may not be available on all devices)
  getOxygenSaturationSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWristTemperatureSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getRespiratoryRateSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Resting Heart Rate (optional - may not be available in all react-native-health versions)
  getRestingHeartRateSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Generic samples method for step data
  getSamples?: (options: { type: string; startDate: string; endDate: string; limit?: number }, callback: HealthKitSamplesCallback) => void;
  // Daily step statistics (1-day buckets, cumulative sum)
  getDailyStepStatistics?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Physical Effort (iOS 17+ only)
  getPhysicalEffortSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // User characteristics (profile data)
  getDateOfBirth?: (options: null, callback: (err: string, results: { value: string; age: number }) => void) => void;
  getBiologicalSex?: (options: null, callback: (err: string, results: { value: string }) => void) => void;
}

// ============================================================================
// Constants
// ============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;

const DEFAULT_DATE_RANGES = {
  ALL_TIME: new Date(2024, 0, 1), // January 1, 2024
  YEAR: 365,
  DAYS_90: 90,
  DAYS_60: 60,
  DAYS_7: 7,
  DAYS_1: 1,
} as const;

/** Local date string YYYY-MM-DD for step deduplication. */
function getLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Deduplicate step samples so we don't sum Watch + Whoop + Oura for the same day.
 * For each date, uses only the source that contributed the most steps (dominant device).
 * Native react-native-health returns sourceName (and start/end), not sourceRevision.
 */
export function deduplicateStepSamplesBySource(
  samples: Array<{
    startDate?: string;
    start?: string;
    value?: number;
    quantity?: number;
    sourceName?: string;
    sourceRevision?: { source: { name: string } };
  }>
): Map<string, number> {
  const byDateBySource = new Map<string, Map<string, number>>();
  for (const sample of samples) {
    const dateStr = sample.startDate ?? sample.start;
    if (!dateStr) continue;
    const dateKey = getLocalDateKey(new Date(dateStr));
    const steps = typeof (sample.quantity ?? sample.value) === 'number'
      ? (sample.quantity ?? sample.value)!
      : 0;
    const source = sample.sourceName ?? sample.sourceRevision?.source?.name ?? 'Unknown';
    if (!byDateBySource.has(dateKey)) byDateBySource.set(dateKey, new Map());
    const bySource = byDateBySource.get(dateKey)!;
    bySource.set(source, (bySource.get(source) ?? 0) + steps);
  }
  const byDate = new Map<string, number>();
  byDateBySource.forEach((bySource, dateKey) => {
    let maxTotal = 0;
    bySource.forEach((total) => {
      if (total > maxTotal) maxTotal = total;
    });
    byDate.set(dateKey, maxTotal);
  });
  return byDate;
}

const SLEEP_STAGE_VALUES = {
  INBED: 0,
  ASLEEP: 1,
  AWAKE: 2,
  CORE: 3,
  DEEP: 4,
  REM: 5,
} as const;

const SLEEP_STAGE_STRINGS = {
  INBED: 'INBED',
  AWAKE: 'AWAKE',
  CORE: 'CORE',
  ASLEEP: 'ASLEEP',
  DEEP: 'DEEP',
  REM: 'REM',
} as const;

const RESTING_HEART_RATE_RANGE = {
  MIN: 40,
  MAX: 100,
} as const;

const DEFAULT_SLEEP_ANALYSIS: SleepAnalysisResult = {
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
  rawSamples: [],
};

// ============================================================================
// HealthKitService Class
// ============================================================================

class HealthKitService {
  private healthKit: HealthKitBridge | null = null;
  private isInitialized = false;
  private permissionsRequested = false;

  // ============================================================================
  // Request Caching & Deduplication
  // ============================================================================

  private requestCache = new Map<string, { data: any; timestamp: number; ttl: number }>();
  private pendingRequests = new Map<string, Promise<any>>();
  private readonly DEFAULT_CACHE_TTL = 60000;      // 1 minute
  private readonly HISTORICAL_CACHE_TTL = 300000;  // 5 minutes
  private readonly MAX_CACHE_SIZE = 50;

  // Per-day sedentary cache (much smaller than raw samples)
  // Key: local date string "YYYY-MM-DD", Value: hourly breakdown + timestamp
  // NOTE: No TTL needed - historical days are immutable once complete
  private sedentaryCache = new Map<string, { hourly: number[], total: number, timestamp: number }>();

  private normalizeDateForKey(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  // Helper to get local date string (YYYY-MM-DD) for sedentary cache keys
  private getLocalDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Helper to normalize date to local midnight (start of day)
  private normalizeToLocalMidnight(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);
    return normalized;
  }

  // Helper to normalize date to end of local day (23:59:59.999)
  private normalizeToEndOfDay(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(23, 59, 59, 999);
    return normalized;
  }

  private getCacheKey(type: string, startDate: Date, endDate: Date): string {
    return `${type}-${this.normalizeDateForKey(startDate)}-${this.normalizeDateForKey(endDate)}`;
  }

  private getCached<T>(key: string): T | null {
    const cached = this.requestCache.get(key);
    if (cached && cached.data !== null && cached.data !== undefined) {
      if (Date.now() - cached.timestamp < cached.ttl) {
        console.log(`[HealthKit] Cache HIT: ${key}`);
        return cached.data;
      }
      this.requestCache.delete(key);
    }
    return null;
  }

  private setCache(key: string, data: any, ttl: number = this.DEFAULT_CACHE_TTL): void {
    if (this.requestCache.size >= this.MAX_CACHE_SIZE) {
      const firstKey = this.requestCache.keys().next().value;
      if (firstKey) this.requestCache.delete(firstKey);
    }
    this.requestCache.set(key, { data, timestamp: Date.now(), ttl });
    console.log(`[HealthKit] Cache SET: ${key}`);
  }

  clearCache(): void {
    console.log('[HealthKit] Clearing all caches');
    this.requestCache.clear();
    this.sedentaryCache.clear();
  }

  constructor() {
    console.log('[CRASH-TRACE] 🏗️ HealthKitService constructor called');
    this.initializeHealthKit();
    console.log('[CRASH-TRACE] 🏗️ HealthKitService constructor completed, healthKit=', this.healthKit ? 'exists' : 'NULL');
  }

  // ============================================================================
  // Initialization & Availability
  // ============================================================================

  private initializeHealthKit(): void {
    console.log('[CRASH-TRACE] 🔧 initializeHealthKit called, Platform.OS=', Platform.OS);

    if (Platform.OS !== 'ios') {
      console.log('[CRASH-TRACE] 🔧 Not iOS, skipping HealthKit init');
      return;
    }

    console.log('[CRASH-TRACE] 🔧 AppleHealthKit available=', AppleHealthKit ? 'yes' : 'NO');
    if (AppleHealthKit) {
      this.healthKit = AppleHealthKit;
      console.log('[CRASH-TRACE] 🔧 healthKit assigned successfully');
    } else {
      console.log('[CRASH-TRACE] ❌ AppleHealthKit is falsy, healthKit will remain null');
    }
  }

  async isAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(false);
        return;
      }

      this.healthKit.isAvailable((error: string, available: boolean) => {
        if (error) {
          resolve(false);
        } else {
          resolve(available);
        }
      });
    });
  }

  async initialize(permissions: HealthKitPermissions): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(false);
        return;
      }

      this.healthKit.initHealthKit(permissions, (error: string) => {
        if (error) {
          // IMPORTANT: HealthKit may return an error even if permissions were granted
          // This is because Apple doesn't let apps know if permissions were denied
          // We should still mark as initialized and try to fetch data
          this.isInitialized = true;
          this.permissionsRequested = true;
          resolve(true);
        } else {
          this.isInitialized = true;
          this.permissionsRequested = true;
          resolve(true);
        }
      });
    });
  }

  /**
   * Check if permissions have been requested (not if they were granted)
   * Note: HealthKit doesn't allow checking if permissions were actually granted
   */
  hasRequestedPermissions(): boolean {
    return this.permissionsRequested;
  }

  /**
   * Verify permissions by attempting to fetch data
   * This is the only reliable way to check HealthKit permissions
   */
  async verifyPermissions(): Promise<boolean> {
    try {
      const steps = await this.getSteps();
      return true;
    } catch (error) {
      return false;
    }
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Returns ISO timestamps covering the previous calendar day up to now.
   * This captures an entire night's sleep even if the user opens the app late.
   */
  private getPreviousMidnightWindow(): HealthKitDateRange {
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - 1);

    return {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    };
  }

  /**
   * Get date range for today's sleep (matching Apple Health app behavior)
   * Apple Health groups sleep by the calendar day when you wake up
   * This queries from yesterday 6 PM to now to capture overnight sleep that ends today
   */
  private getTodaySleepWindow(): HealthKitDateRange {
    const endDate = new Date();
    const startDate = new Date(endDate);
    
    // Start from yesterday at 6 PM to capture overnight sleep
    startDate.setDate(startDate.getDate() - 1);
    startDate.setHours(18, 0, 0, 0); // 6 PM yesterday

    return {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    };
  }

  /**
   * Create a date range for the last N days
   */
  private createDateRange(days: number): HealthKitDateRange {
    return {
      startDate: new Date(Date.now() - days * MS_PER_DAY).toISOString(),
        endDate: new Date().toISOString(),
      };
  }

  /**
   * Create a date range from a specific start date to now
   */
  private createDateRangeFromDate(startDate: Date): HealthKitDateRange {
    return {
      startDate: startDate.toISOString(),
      endDate: new Date().toISOString(),
    };
  }

  /**
   * Check if HealthKit is available and initialized
   */
  private ensureHealthKitAvailable(): void {
    console.log('[CRASH-TRACE] 🔍 ensureHealthKitAvailable: healthKit=', this.healthKit ? 'exists' : 'NULL');
    if (!this.healthKit) {
      console.log('[CRASH-TRACE] ❌ healthKit is NULL - about to throw HealthKitNotInitializedError');
      throw new HealthKitNotInitializedError();
    }
  }

  /**
   * Wrap a callback-based HealthKit method in a Promise
   */
  private promisifyHealthKitCall<T>(
    method: (options: HealthKitDateRange, callback: HealthKitCallback<T>) => void,
    options: HealthKitDateRange,
    errorMetric: string
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();
      
      method.call(this.healthKit!, options, (error: string, result: T) => {
        if (error) {
          reject(parseHealthKitError(error, errorMetric));
        } else {
          resolve(result);
        }
      });
    });
  }

  /**
   * Wrap a callback-based HealthKit method that returns samples
   */
  private promisifySamplesCall(
    method: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void,
    options: HealthKitDateRange,
    errorMetric: string
  ): Promise<HealthKitSample[]> {
    return this.promisifyHealthKitCall(method, options, errorMetric);
  }

  /**
   * Wrap a callback-based HealthKit method that returns a single result
   */
  private promisifyResultCall(
    method: (options: HealthKitDateRange, callback: HealthKitResultCallback) => void,
    options: HealthKitDateRange,
    errorMetric: string
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();
      
      method.call(this.healthKit!, options, (error: string, result: HealthKitResult) => {
        if (error) {
          reject(parseHealthKitError(error, errorMetric));
        } else {
          resolve(result?.value || 0);
        }
      });
    });
  }

  /**
   * Get latest value from samples array
   */
  private getLatestValue(samples: HealthKitSample[] | null | undefined): number {
    if (!samples || samples.length === 0) {
      return 0;
    }
    const latest = samples[0];
    return typeof latest.value === 'number' ? latest.value : 0;
  }

  /**
   * Convert HRV value to milliseconds if needed
   * HealthKit may return HRV in seconds (values < 1) which need to be converted to milliseconds
   */
  private convertHRVToMilliseconds(value: number): number {
    // If value is less than 1, assume it's in seconds and convert to milliseconds
    // Normal HRV values are typically 20-100ms, so values < 1 are likely in seconds
    if (value > 0 && value < 1) {
      return value * 1000;
    }
    return value;
  }

  /**
   * Check if error is a permission error
   */
  private isPermissionError(error: string): boolean {
    if (!error || typeof error.toLowerCase !== 'function') {
      return false;
    }
    const lower = error.toLowerCase();
    return lower.includes('permission') || 
           lower.includes('authorization') || 
           lower.includes('not authorized');
  }

  // ============================================================================
  // Basic Metrics - Steps, Distance, Calories
  // ============================================================================

  async getSteps(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      const options = this.createDateRangeFromDate(DEFAULT_DATE_RANGES.ALL_TIME);

      this.healthKit!.getStepCount(options, (error: string, result: HealthKitResult) => {
        if (error) {
          if (this.isPermissionError(error)) {
            reject(new Error('HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic'));
          } else {
            reject(parseHealthKitError(error, 'steps'));
          }
        } else {
          resolve(result?.value ?? 0);
        }
      });
    });
  }

  async getDistance(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = this.createDateRangeFromDate(DEFAULT_DATE_RANGES.ALL_TIME);

      this.healthKit.getDistanceWalkingRunning(options, (error: string, result: HealthKitResult) => {
        if (error) {
          resolve(0);
        } else {
          resolve(result?.value || 0);
        }
      });
    });
  }

  async getActiveCalories(): Promise<number> {
    return new Promise((resolve, reject) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      // Query for today's active energy (matching Apple Health app behavior)
      // Apple Health shows Active Energy for the current calendar day
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Start of today
      today.setMinutes(0, 0, 0);
      today.setSeconds(0, 0);
      const now = new Date();

      const options = {
        startDate: today.toISOString(),
        endDate: now.toISOString(),
      };


      this.healthKit.getActiveEnergyBurned(options, (error: string, result: HealthKitResult | HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'active calories'));
        } else {
          let calories = 0;
          
          // Check if result is an array of samples (the actual data structure)
          if (Array.isArray(result)) {
            // Sum all sample values
            calories = result.reduce((sum: number, sample: HealthKitSample) => {
              const value = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
              return sum + value;
            }, 0);
          } else if (result && typeof result === 'object' && 'value' in result) {
            // Fallback: if it's a single aggregated result
            calories = (result as HealthKitResult).value || 0;
          } else {
            calories = 0;
          }
          
          if (calories > 0) {
            resolve(calories);
          } else {
            
            // Try querying last 7 days to see if we can get any data at all
            const sevenDaysAgo = new Date(today);
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            
            const fallbackOptions = {
              startDate: sevenDaysAgo.toISOString(),
              endDate: now.toISOString(),
            };
            
            
            if (!this.healthKit) {
              resolve(0);
              return;
            }
            
            this.healthKit.getActiveEnergyBurned(fallbackOptions, (fallbackError: string, fallbackResult: HealthKitResult | HealthKitSample[]) => {
              if (fallbackError) {
                resolve(0);
              } else {
                let fallbackCalories = 0;
                
                // Check if result is an array of samples
                if (Array.isArray(fallbackResult)) {
                  // Sum all sample values
                  fallbackCalories = fallbackResult.reduce((sum: number, sample: HealthKitSample) => {
                    const value = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
                    return sum + value;
                  }, 0);
                } else if (fallbackResult && typeof fallbackResult === 'object' && 'value' in fallbackResult) {
                  // Fallback: if it's a single aggregated result
                  fallbackCalories = (fallbackResult as HealthKitResult).value || 0;
                }
                
                if (fallbackCalories > 0) {
                  // Return average per day as estimate for today
                  resolve(Math.round(fallbackCalories / 7));
                } else {
                  resolve(0);
                }
              }
            });
          }
        }
      });
    });
  }

  /**
   * Get raw active energy samples for aggregation by day
   * Used for historical data when getActiveEnergyBurned() doesn't work for past dates
   */
  async getActiveEnergySamples(startDate: Date, endDate: Date): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit?.getSamples) {
        console.log('[HealthKit] getSamples not available for ActiveEnergyBurned');
        resolve([]);
        return;
      }
      
      const options = {
        type: 'ActiveEnergyBurned',
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      this.healthKit.getSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.log('[HealthKit] Error getting active energy samples:', error);
          resolve([]);
        } else {
          // Normalize samples to consistent format (handle both start/startDate)
          const samples: HealthKitSample[] = (results || []).map((sample: any) => ({
            value: typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0,
            startDate: sample.startDate || sample.start,
            endDate: sample.endDate || sample.end,
          }));
          console.log(`[HealthKit] Got ${samples.length} active energy samples`);
          resolve(samples);
        }
      });
    });
  }

  // ============================================================================
  // Heart Rate & HRV
  // ============================================================================

  async getHeartRate(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_7);


      this.healthKit!.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'heart rate'));
        } else {
          if (results && results.length > 0) {
            const latestHeartRate = typeof results[0].value === 'number' ? results[0].value : 0;
            resolve(latestHeartRate);
          } else {
            reject(new HealthKitNoDataError('heart rate'));
          }
        }
      });
    });
  }

  async getHeartRateVariability(): Promise<number> {
    this.ensureHealthKitAvailable();

    // Always ensure initialization before making the request
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      await this.initialize(HEALTH_PERMISSIONS);
      // Small delay to ensure permission dialog has time to appear if needed
      await new Promise<void>(resolve => setTimeout(resolve, 500));
    }

    const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

    return new Promise((resolve, reject) => {
      this.healthKit!.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          const parsedError = parseHealthKitError(error, 'HRV');
          
          // If authorization not determined, try re-initializing once more
          if (parsedError instanceof HealthKitAuthorizationError && 
              (error.includes('Authorization not determined') || error.includes('Code=5'))) {
            // Re-initialize and retry once
            this.initialize(HEALTH_PERMISSIONS).then(() => {
              // Retry the request
              this.healthKit!.getHeartRateVariabilitySamples(options, (retryError: string, retryResults: HealthKitSample[]) => {
                if (retryError) {
                  reject(parseHealthKitError(retryError, 'HRV'));
                } else {
                  const latestHRV = this.getLatestValue(retryResults);
                  const convertedHRV = this.convertHRVToMilliseconds(latestHRV);
                  if (convertedHRV > 0) {
                    resolve(convertedHRV);
                  } else {
                    reject(new HealthKitNoDataError('HRV'));
                  }
                }
              });
            }).catch((initError) => {
              reject(parsedError);
            });
          } else {
            reject(parsedError);
          }
        } else {
          const latestHRV = this.getLatestValue(results);
          const convertedHRV = this.convertHRVToMilliseconds(latestHRV);
          if (convertedHRV > 0) {
            resolve(convertedHRV);
          } else {
            reject(new HealthKitNoDataError('HRV'));
          }
        }
      });
    });
  }

  async getRestingHeartRate(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_7);


      this.getRestingHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'resting heart rate'));
        } else {
          if (results && results.length > 0) {
            const latestRHR = typeof results[0].value === 'number' ? results[0].value : 0;
            resolve(latestRHR);
          } else {
            reject(new HealthKitNoDataError('resting heart rate'));
          }
        }
      });
    });
  }

  async getHistoricalHeartRateData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);

      this.healthKit.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Get heart rate samples within a specific date range.
   * Optimized for querying HR data during workout windows.
   * 
   * @param startDate - Start of the range
   * @param endDate - End of the range
   * @returns Array of HR samples within the range
   */
  async getHeartRateSamplesInRange(startDate: Date, endDate: Date): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options: HealthKitDateRange = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };

      this.healthKit.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('[HealthKit] Error getting HR samples in range:', error);
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Get HR metadata for invalidation (Progressive Loading Plan).
   * Returns latest sample timestamp and count in range. Used to detect HR backfill.
   */
  async getHeartRateMetadataInRange(
    startDate: Date,
    endDate: Date
  ): Promise<{ latestTimestamp: string | null; count: number }> {
    const samples = await this.getHeartRateSamplesInRange(startDate, endDate);
    if (!samples || samples.length === 0) {
      return { latestTimestamp: null, count: 0 };
    }
    let latest = 0;
    for (const s of samples) {
      const t = new Date(s.startDate).getTime();
      if (t > latest) latest = t;
    }
    return {
      latestTimestamp: latest > 0 ? new Date(latest).toISOString() : null,
      count: samples.length,
    };
  }

  /**
   * Calculate Time to Nadir (TTN) - hours from sleep start to lowest heart rate
   * Used in Readiness v1.3 calculation
   * @param sleepStartDate ISO string of sleep start time
   * @param sleepEndDate ISO string of sleep end time
   * @returns TTN in hours, or null if insufficient data
   */
  async calculateTTN(sleepStartDate: string, sleepEndDate: string): Promise<number | null> {
    if (!this.healthKit) {
      return null;
    }

    const sleepStart = new Date(sleepStartDate).getTime();
    const sleepEnd = new Date(sleepEndDate).getTime();

    // Validate sleep window
    if (isNaN(sleepStart) || isNaN(sleepEnd) || sleepEnd <= sleepStart) {
      return null;
    }

    // Fetch last 2 days of HR data to cover sleep window
    const hrSamples = await this.getHistoricalHeartRateData(2);

    if (!hrSamples || hrSamples.length === 0) {
      return null;
    }

    // Filter HR samples within sleep window
    const sleepHrSamples = hrSamples.filter(sample => {
      const sampleTime = new Date(sample.startDate).getTime();
      return sampleTime >= sleepStart && sampleTime <= sleepEnd;
    });

    if (sleepHrSamples.length === 0) {
      return null;
    }

    // Find minimum HR and its timestamp
    let minHr = Infinity;
    let minHrTimestamp = sleepStart;

    for (const sample of sleepHrSamples) {
      const value = typeof sample.value === 'number' ? sample.value : parseFloat(sample.value as string);
      if (!isNaN(value) && value > 0 && value < minHr) {
        minHr = value;
        minHrTimestamp = new Date(sample.startDate).getTime();
      }
    }

    // If no valid HR found, return null
    if (minHr === Infinity) {
      return null;
    }

    // Calculate TTN in hours
    const ttnMs = minHrTimestamp - sleepStart;
    const ttnHours = ttnMs / (1000 * 60 * 60);

    // Sanity check: TTN should be positive and reasonable (0-12 hours)
    if (ttnHours < 0 || ttnHours > 12) {
      return null;
    }

    return ttnHours;
  }

  /**
   * Get historical Oxygen Saturation samples for sleep charts
   * Values are 0-1 fractional (not percentage)
   */
  async getOxygenSaturationSamples(days: number = DEFAULT_DATE_RANGES.DAYS_7): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit?.getOxygenSaturationSamples) {
        console.log('[HealthKit] getOxygenSaturationSamples not available');
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);

      this.healthKit.getOxygenSaturationSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('[HealthKit] Error getting SpO2 samples:', error);
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  async getHistoricalHRVData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    const dateRange = this.createDateRange(days);
    const key = this.getCacheKey('hrv', new Date(dateRange.startDate), new Date(dateRange.endDate));
    
    const cached = this.getCached<HealthKitSample[]>(key);
    if (cached) return cached;
    
    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`[HealthKit] Dedup HIT: ${key}`);
      return pending;
    }
    
    const promise = this._fetchHistoricalHRVInternal(days, dateRange);
    this.pendingRequests.set(key, promise);
    
    try {
      const result = await promise;
      this.setCache(key, result, this.HISTORICAL_CACHE_TTL);
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  private async _fetchHistoricalHRVInternal(days: number, dateRange: HealthKitDateRange): Promise<HealthKitSample[]> {
    // Ensure HealthKit is initialized before making the request (same as getHeartRateVariability)
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        // Small delay to ensure permission dialog has time to appear if needed
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        return [];
      }
    }

    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      this.healthKit.getHeartRateVariabilitySamples(dateRange, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve([]);
        } else {
          // Convert HRV values from seconds to milliseconds if needed
          const convertedResults = (results || []).map(sample => {
            const value = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
            // If value is less than 1, assume it's in seconds and convert to milliseconds
            const convertedValue = value > 0 && value < 1 ? value * 1000 : value;
            return {
              ...sample,
              value: convertedValue,
            };
          });
          resolve(convertedResults);
        }
      });
    });
  }

  /**
   * Get historical Active Energy samples for activity load calculations
   */
  async getHistoricalActiveEnergyData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);

      // Note: HealthKit's getActiveEnergyBurned returns a single aggregated value
      // We need to use samples if available, but for now we'll query daily totals
      // This is a limitation - we'd need to query day by day to get daily breakdowns
      this.healthKit.getActiveEnergyBurned(options, (error: string, result: HealthKitResult) => {
        if (error) {
          resolve([]);
        } else {
          // Convert single result to sample format for consistency
          // Note: This gives us total for the period, not daily breakdown
          const samples: HealthKitSample[] = result?.value ? [{
            value: result.value,
            startDate: options.startDate,
            endDate: options.endDate,
          }] : [];
          resolve(samples);
        }
      });
    });
  }

  /**
   * Get daily Active Energy totals for the last N days
   * This queries each day individually to get daily breakdowns
   * Returns array from oldest to newest (index 0 = N days ago, last index = today)
   * 
   * IMPORTANT: react-native-health's getActiveEnergyBurned method appears to only work
   * for "today" queries, not historical date ranges. This is a known limitation.
   * 
   * Workaround: We query each day individually, but if all return 0, it likely means
   * the method doesn't support historical queries. In that case, we fall back to
   * using today's value multiplied by the number of days.
   */
  async getDailyActiveEnergyTotals(days: number): Promise<number[]> {
    if (!this.healthKit) {
      return [];
    }

    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    today.setMinutes(0, 0, 0);


    // Query each day individually
    // i=0: today (from today 00:00 to now)
    // i=1: yesterday (from yesterday 00:00 to today 00:00)
    // i=2: day before yesterday, etc.
    const promises: Promise<number>[] = [];
    for (let i = 0; i < days; i++) {
      const dayStart = new Date(today);
      dayStart.setDate(dayStart.getDate() - i);
      dayStart.setHours(0, 0, 0, 0);
      
      // For today (i=0), use current time as end. For past days, use start of next day
      const dayEnd = i === 0 ? now : new Date(dayStart);
      if (i > 0) {
        dayEnd.setDate(dayEnd.getDate() + 1);
        dayEnd.setHours(0, 0, 0, 0);
      }

      const dayLabel = dayStart.toISOString().split('T')[0];
      const promise = new Promise<number>((resolve) => {
        const options = {
          startDate: dayStart.toISOString(),
          endDate: dayEnd.toISOString(),
        };

        // Log the exact query being made for debugging
        if (i < 3) {
        }

        this.healthKit!.getActiveEnergyBurned(options, (error: string, result: HealthKitResult) => {
          if (error) {
            // Don't resolve 0 on error - this might indicate a permission or method issue
            resolve(0);
          } else {
            const value = result?.value || 0;
            if (value > 0) {
            } else if (i < 7) {
              // Log zeros for recent days to help debug
            }
            resolve(value);
          }
        });
      });

      promises.push(promise);
    }

    try {
      const results = await Promise.all(promises);
      // Results are in reverse chronological order (today first, oldest last)
      // Reverse to get chronological order (oldest first, today last)
      const reversed = results.reverse();
      const total = reversed.reduce((sum, val) => sum + val, 0);
      const nonZeroDays = reversed.filter(val => val > 0).length;
      if (nonZeroDays === 0) {
      }
      return reversed;
    } catch (error) {
      console.error('❌ Error in getDailyActiveEnergyTotals:', error);
      return [];
    }
  }

  // ============================================================================
  // Body Measurements
  // ============================================================================

  async getWeight(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.YEAR);

      this.healthKit.getWeightSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve(0);
        } else {
          resolve(this.getLatestValue(results));
        }
      });
    });
  }

  async getHeight(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.YEAR);

      this.healthKit.getHeightSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve(0);
        } else {
          resolve(this.getLatestValue(results));
        }
      });
    });
  }

  /**
   * Get lean body mass samples from HealthKit
   * Returns mass in kg
   */
  async getLeanBodyMassSamples(
    options: HealthKitDateRange,
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    // Use getSamples with type identifier
    const samplesOptions = {
      ...options,
      type: 'LeanBodyMass',
    };

    if (this.healthKit.getSamples) {
      this.healthKit.getSamples(samplesOptions, (error: string, results: any[]) => {
        if (error) {
          callback(error, []);
        } else {
          const samples: HealthKitSample[] = (results || []).map((sample: any) => ({
            value: typeof sample.value === 'number' ? sample.value : parseFloat(sample.value) || 0,
            startDate: sample.startDate,
            endDate: sample.endDate,
            valueType: 'HKQuantityTypeIdentifierLeanBodyMass',
          }));
          callback('', samples);
        }
      });
    } else {
      callback('getSamples not available', []);
    }
  }

  /**
   * Get body fat percentage samples from HealthKit
   * Returns percentage as decimal (0.0-1.0) or percentage (0-100) depending on source
   */
  async getBodyFatPercentageSamples(
    options: HealthKitDateRange,
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    const samplesOptions = {
      ...options,
      type: 'BodyFatPercentage',
    };

    if (this.healthKit.getSamples) {
      this.healthKit.getSamples(samplesOptions, (error: string, results: any[]) => {
        if (error) {
          callback(error, []);
        } else {
          const samples: HealthKitSample[] = (results || []).map((sample: any) => {
            let value = typeof sample.value === 'number' ? sample.value : parseFloat(sample.value) || 0;
            // Normalize to percentage (0-100) if returned as decimal
            if (value > 0 && value <= 1) {
              value = value * 100;
            }
            return {
              value,
              startDate: sample.startDate,
              endDate: sample.endDate,
              valueType: 'HKQuantityTypeIdentifierBodyFatPercentage',
            };
          });
          callback('', samples);
        }
      });
    } else {
      callback('getSamples not available', []);
    }
  }

  // ============================================================================
  // Temperature
  // ============================================================================

  async getBodyTemperature(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getBodyTemperatureSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'body temperature'));
        } else {
          const latestTemp = this.getLatestValue(results);
          if (latestTemp > 0) {
            resolve(latestTemp);
          } else {
            reject(new HealthKitNoDataError('body temperature'));
          }
        }
      });
    });
  }

  async getHistoricalTemperatureData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);

      this.healthKit.getBodyTemperatureSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  // ============================================================================
  // Sleep Analysis
  // ============================================================================

  async getSleepData(): Promise<SleepDataResult> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve({ totalSleep: 0, sleepStages: [] });
        return;
      }

      const options = this.getPreviousMidnightWindow();

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve({ totalSleep: 0, sleepStages: [] });
        } else {
          const totalSleep = this.calculateTotalSleepTime(results || []);
          resolve({ totalSleep, sleepStages: results || [] });
        }
      });
    });
  }

  async getDetailedSleepData(): Promise<SleepAnalysisResult> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(DEFAULT_SLEEP_ANALYSIS);
        return;
      }

      // Use today's sleep window to match Apple Health app behavior
      // This queries from yesterday 6 PM to now to capture sleep that ends today
      const options = this.getTodaySleepWindow();

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve(DEFAULT_SLEEP_ANALYSIS);
        } else {
          // Filter to only include sleep sessions that ended today (matching Apple Health)
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const tomorrow = new Date(today);
          tomorrow.setDate(tomorrow.getDate() + 1);

          const todaySleepSamples = (results || []).filter(sample => {
            const endDate = new Date(sample.endDate);
            // Include sleep sessions that ended today (between today 00:00 and tomorrow 00:00)
            return endDate >= today && endDate < tomorrow;
          });

          // Use ingestion service to select highest-priority source, deduplicate, and repair gaps
          // This prevents double-counting when multiple sources are present
          console.log('[HealthKitBridge] Raw samples before ingestion:', todaySleepSamples.length);
          const ingestionResult = ingestSleepSamplesWithRepair(todaySleepSamples);
          const ingestedSamples = ingestionResult.samples;
          console.log('[HealthKitBridge] Samples after ingestion:', ingestedSamples.length);
          console.log('[HealthKitBridge] Sleep completeness:', ingestionResult.completeness, 'repaired:', ingestionResult.repairedMinutes);
          
          // Log awake samples specifically
          const awakeSamples = ingestedSamples.filter(s => {
            const val = String(s.value).toUpperCase();
            return val === 'AWAKE' || val === '2';
          });
          console.log('[HealthKitBridge] Awake samples in ingested:', awakeSamples.length);
          
          // Determine source type from ingested samples
          const sourceType = getSelectedSource(ingestedSamples);
          
          const sleepAnalysis = this.parseSleepStages(ingestedSamples);
          sleepAnalysis.rawSamples = ingestedSamples;
          sleepAnalysis.sourceType = sourceType;
          sleepAnalysis.sleepCompleteness = ingestionResult.completeness;
          sleepAnalysis.repairedMinutes = ingestionResult.repairedMinutes;

          // DEBUG: Log parsed sleep analysis
          const totalSleepHours = sleepAnalysis.coreSleep + sleepAnalysis.asleepSleep + sleepAnalysis.deepSleep + sleepAnalysis.remSleep;
          console.log(`[HealthKitBridge] Parsed sleep: core=${sleepAnalysis.coreSleep?.toFixed(2)}h, asleep=${sleepAnalysis.asleepSleep?.toFixed(2)}h, deep=${sleepAnalysis.deepSleep?.toFixed(2)}h, rem=${sleepAnalysis.remSleep?.toFixed(2)}h, awake=${sleepAnalysis.awakeTime?.toFixed(2)}h`);
          console.log(`[HealthKitBridge] Total sleep: ${totalSleepHours?.toFixed(2)}h = ${Math.round(totalSleepHours * 60)} min`);
          
          resolve(sleepAnalysis);
        }
      });
    });
  }

  async getHistoricalSleepData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Get sleep periods for a specific calendar date
   * Queries a wide range (day-1 to day+1) to capture overnight sleep
   * Returns raw samples for filtering stress windows
   */
  async getSleepPeriodsForDate(date: Date): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      // Query from day-1 at 6 PM to day+1 at noon to capture all overnight sleep
      const startDate = new Date(date);
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(18, 0, 0, 0); // 6 PM previous day

      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      endDate.setHours(12, 0, 0, 0); // Noon next day

      const options: HealthKitDateRange = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('[HealthKit] Error getting sleep periods for date:', error);
          resolve([]);
        } else {
          // Filter to only actual sleep samples (not "in bed" or "awake")
          const sleepSamples = (results || []).filter(sample => {
            const value = typeof sample.value === 'string' ? sample.value : String(sample.value);
            // Include asleep, core, deep, REM sleep stages
            return value.includes('Asleep') || 
                   value.includes('Core') || 
                   value.includes('Deep') || 
                   value.includes('REM') ||
                   value === '1'; // Legacy asleep value
          });
          resolve(sleepSamples);
        }
      });
    });
  }

  /**
   * Get ALL sleep samples for a date (no stage filter).
   * Same range as getSleepPeriodsForDate (day-1 6PM → day+1 noon).
   * Used for SleepFinalizationService: episode selection and analysis need INBED, AWAKE, etc.
   */
  async getSleepSamplesForDate(date: Date): Promise<HealthKitSample[]> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const startDate = new Date(date);
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(18, 0, 0, 0);

      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      endDate.setHours(12, 0, 0, 0);

      const options: HealthKitDateRange = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('[HealthKit] Error getting sleep samples for date:', error);
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Parse sleep samples into SleepAnalysisResult (ingest + parse stages).
   * Used when we have pre-filtered samples (e.g. for a specific episode).
   */
  async getSleepAnalysisFromSamples(samples: HealthKitSample[]): Promise<SleepAnalysisResult> {
    if (!samples || samples.length === 0) {
      return { ...DEFAULT_SLEEP_ANALYSIS };
    }
    const ingestionResult = ingestSleepSamplesWithRepair(samples);
    const ingestedSamples = ingestionResult.samples;
    const sleepAnalysis = this.parseSleepStages(ingestedSamples);
    sleepAnalysis.rawSamples = ingestedSamples;
    sleepAnalysis.sourceType = getSelectedSource(ingestedSamples);
    sleepAnalysis.sleepCompleteness = ingestionResult.completeness;
    sleepAnalysis.repairedMinutes = ingestionResult.repairedMinutes;
    return sleepAnalysis;
  }

  /**
   * Calculate total sleep time from sleep samples
   */
  private calculateTotalSleepTime(samples: HealthKitSample[]): number {
    if (!samples || samples.length === 0) {
      return 0;
    }

    let totalSleep = 0;
    samples.forEach((sample) => {
      const start = new Date(sample.startDate);
      const end = new Date(sample.endDate);
      totalSleep += (end.getTime() - start.getTime()) / MS_PER_HOUR;
    });

    return totalSleep;
  }

  /**
   * Parse sleep stages from HealthKit sleep samples
   * Uses centralized sleep efficiency calculation for consistency
   */
  private parseSleepStages(samples: HealthKitSample[]): SleepAnalysisResult {
    const result: SleepAnalysisResult = { ...DEFAULT_SLEEP_ANALYSIS };

    if (!samples || samples.length === 0) {
      return result;
    }

    // Use centralized sleep efficiency calculation
    const sleepResult = calculateSleepEfficiency(samples);
    // Fire-and-forget: SleepTraceReporter handles rate limiting + event emission.
    // tracePayload is non-null only when flag is active and session is suspicious.
    SleepTraceReporter.reportIfNeeded(sleepResult.tracePayload ?? null).catch(() => {});

    // Count awakenings separately (AWAKE samples)
    let awakenings = 0;
    samples.forEach((sample) => {
      const stageValue = this.normalizeSleepStageValue(sample.value);
      if (stageValue === SLEEP_STAGE_VALUES.AWAKE) {
        awakenings++;
      }
    });

    // Sort samples by start time for start/end time calculation
    const sortedSamples = [...samples].sort((a, b) => 
      new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );

    const startDateObj = new Date(sortedSamples[0].startDate);
    const endDateObj = new Date(sortedSamples[sortedSamples.length - 1].endDate);

    // Round all durations to nearest minute to preserve minute-level precision
    const roundToNearestMinute = (hours: number) => Math.round(hours * 60) / 60;

    // Map centralized result to SleepAnalysisResult format
    // Note: SleepAnalysisResult expects timeInBed in hours, but centralized function returns minutes
    result.coreSleep = roundToNearestMinute(sleepResult.coreSleep);
    result.asleepSleep = roundToNearestMinute(sleepResult.asleepSleep);
    result.deepSleep = roundToNearestMinute(sleepResult.deepSleep);
    result.remSleep = roundToNearestMinute(sleepResult.remSleep);
    result.awakeTime = roundToNearestMinute(sleepResult.awakeTime);
    result.timeInBed = roundToNearestMinute(sleepResult.timeInBed / 60); // Convert minutes to hours
    result.sleepEfficiency = sleepResult.efficiency;
    result.sleepStartTime = startDateObj.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    result.sleepEndTime = endDateObj.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    result.sleepStartDate = startDateObj.toISOString();
    result.sleepEndDate = endDateObj.toISOString();
    result.awakenings = awakenings;

    return result;
  }

  /**
   * Normalize sleep stage value to numeric enum
   * HealthKit returns only these exact 6 sleep stage values:
   * 'INBED', 'AWAKE', 'CORE', 'ASLEEP', 'DEEP', 'REM'
   */
  private normalizeSleepStageValue(value: number | string): number | null {
    if (typeof value === 'number') {
      return value;
    }

    const normalized = value.toString().toUpperCase();

    switch (normalized) {
      case SLEEP_STAGE_STRINGS.INBED:
        return SLEEP_STAGE_VALUES.INBED;
      case SLEEP_STAGE_STRINGS.AWAKE:
        return SLEEP_STAGE_VALUES.AWAKE;
      case SLEEP_STAGE_STRINGS.CORE:
        return SLEEP_STAGE_VALUES.CORE;
      case SLEEP_STAGE_STRINGS.ASLEEP:
        return SLEEP_STAGE_VALUES.ASLEEP;
      case SLEEP_STAGE_STRINGS.DEEP:
        return SLEEP_STAGE_VALUES.DEEP;
      case SLEEP_STAGE_STRINGS.REM:
        return SLEEP_STAGE_VALUES.REM;
      default:
        console.warn(`Unknown sleep stage value: ${value}`);
        return null;
    }
  }

  // ============================================================================
  // Advanced Sensors (Optional)
  // ============================================================================

  async getBloodOxygen(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      if (!this.healthKit!.getOxygenSaturationSamples) {
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getOxygenSaturationSamples!(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'blood oxygen'));
        } else if (!results || results.length === 0) {
          reject(new HealthKitNoDataError('blood oxygen'));
        } else {
          const latestReading = results[results.length - 1];
          const value = typeof latestReading.value === 'number' ? latestReading.value : 0;
          resolve(value);
        }
      });
    });
  }

  async getWristTemperature(): Promise<number> {
    const dateRange = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_7);
    const key = this.getCacheKey('wristTemp', new Date(dateRange.startDate), new Date(dateRange.endDate));
    
    const cached = this.getCached<number>(key);
    if (cached !== null && cached > 0) return cached;
    
    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`[HealthKit] Dedup HIT: ${key}`);
      return pending;
    }
    
    const promise = this._fetchWristTemperatureInternal(dateRange);
    this.pendingRequests.set(key, promise);
    
    try {
      const result = await promise;
      if (result > 0) {
        this.setCache(key, result, this.DEFAULT_CACHE_TTL);
      }
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  private _fetchWristTemperatureInternal(dateRange: HealthKitDateRange): Promise<number> {
    const TIMEOUT_MS = 5000;
    
    const temperaturePromise = new Promise<number>((resolve, reject) => {
      console.log('[HealthKit] 🌡️ getWristTemperature called');
      this.ensureHealthKitAvailable();

      const tryBodyTemperatureFallback = () => {
        console.log('[HealthKit] 🌡️ Trying body temperature fallback...');
        this.healthKit!.getBodyTemperatureSamples(dateRange, (error: string, results: HealthKitSample[]) => {
          if (error) {
            reject(new HealthKitNoDataError('temperature (all methods failed)'));
          } else if (!results || results.length === 0) {
            reject(new HealthKitNoDataError('temperature'));
          } else {
            const latestReading = results[results.length - 1];
            const value = typeof latestReading.value === 'number' ? latestReading.value : 0;
            console.log(`[HealthKit] ✅ Body temp: ${value}°C`);
            resolve(value);
          }
        });
      };

      if (this.healthKit?.getWristTemperatureSamples) {
        console.log('[HealthKit] 🌡️ Using dedicated getWristTemperatureSamples...');
        this.healthKit.getWristTemperatureSamples(dateRange, (error: string, results: HealthKitSample[]) => {
          if (!error && results && results.length > 0) {
            const latestReading = results[results.length - 1];
            const value = typeof latestReading.value === 'number' ? latestReading.value : 0;
            if (value > 0) {
              console.log(`[HealthKit] ✅ Wrist temp: ${value}°C`);
              resolve(value);
              return;
            }
          }
          tryBodyTemperatureFallback();
        });
      } else {
        tryBodyTemperatureFallback();
      }
    });
    
    const timeoutPromise = new Promise<never>((_, reject) => 
      setTimeout(() => {
        console.log('[HealthKit] ⏰ Wrist temperature timed out after 5s');
        reject(new HealthKitNoDataError('temperature (timeout)'));
      }, TIMEOUT_MS)
    );
    
    return Promise.race([temperaturePromise, timeoutPromise]);
  }

  async getRespirationRate(): Promise<number> {
    const TIMEOUT_MS = 5000; // 5 second timeout to prevent hanging
    
    const respirationPromise = new Promise<number>((resolve, reject) => {
      this.ensureHealthKitAvailable();

      if (!this.healthKit!.getRespiratoryRateSamples) {
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getRespiratoryRateSamples!(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          reject(parseHealthKitError(error, 'respiration rate'));
        } else if (!results || results.length === 0) {
          reject(new HealthKitNoDataError('respiration rate'));
        } else {
          const latestReading = results[results.length - 1];
          const value = typeof latestReading.value === 'number' ? latestReading.value : 0;
          resolve(value);
        }
      });
    });
    
    // Race against timeout to prevent hanging
    const timeoutPromise = new Promise<never>((_, reject) => 
      setTimeout(() => {
        console.log('[HealthKit] ⏰ Respiration rate fetch timed out after 5s');
        reject(new HealthKitNoDataError('respiration rate (timeout)'));
      }, TIMEOUT_MS)
    );
    
    return Promise.race([respirationPromise, timeoutPromise]);
  }

  /**
   * Get raw step samples for sedentary hours calculation
   */
  async getStepSamples(startDate: Date, endDate: Date): Promise<any[]> {
    const key = this.getCacheKey('steps', startDate, endDate);
    
    const cached = this.getCached<any[]>(key);
    if (cached) return cached;
    
    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`[HealthKit] Dedup HIT: ${key}`);
      return pending;
    }
    
    const promise = this._fetchStepSamplesInternal(startDate, endDate);
    this.pendingRequests.set(key, promise);
    
    try {
      const result = await promise;
      const isHistorical = (endDate.getTime() - startDate.getTime()) > 86400000;
      this.setCache(key, result, isHistorical ? this.HISTORICAL_CACHE_TTL : this.DEFAULT_CACHE_TTL);
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  /**
   * Get daily step statistics (pre-aggregated by HealthKit)
   */
  async getDailyStepStatistics(startDate: Date, endDate: Date): Promise<HealthKitSample[]> {
    const key = this.getCacheKey('dailySteps', startDate, endDate);
    const cached = this.getCached<HealthKitSample[]>(key);
    if (cached) return cached;

    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`[HealthKit] Dedup HIT: ${key}`);
      return pending;
    }

    const promise = new Promise<HealthKitSample[]>((resolve) => {
      if (!this.healthKit?.getDailyStepStatistics) {
        console.log('[HealthKit] getDailyStepStatistics not available');
        resolve([]);
        return;
      }

      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };

      this.healthKit.getDailyStepStatistics(options, (error: string, results: HealthKitSample[]) => {
        if (error || !results) {
          console.log('[HealthKit] Daily step statistics fetch error:', error);
          resolve([]);
          return;
        }
        resolve(results);
      });
    });

    this.pendingRequests.set(key, promise);
    try {
      const result = await promise;
      const isHistorical = (endDate.getTime() - startDate.getTime()) > 86400000;
      this.setCache(key, result, isHistorical ? this.HISTORICAL_CACHE_TTL : this.DEFAULT_CACHE_TTL);
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  private _fetchStepSamplesInternal(startDate: Date, endDate: Date): Promise<any[]> {
    return new Promise((resolve) => {
      if (!this.healthKit?.getSamples) {
        console.log('[HealthKit] getSamples not available');
        resolve([]);
        return;
      }
      
      const options = {
        type: 'StepCount',
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 15000,
      };
      
      this.healthKit.getSamples(options, (error: string, results: any[]) => {
        if (error || !results) {
          console.log('[HealthKit] Step samples fetch error:', error);
          resolve([]);
          return;
        }
        console.log(`[HealthKit] Fetched ${results.length} step samples`);
        resolve(results);
      });
    });
  }

  // ============================================================================
  // Sedentary Hours Caching
  // ============================================================================

  /**
   * Get sedentary hours for a date range with caching.
   * Returns Map<dateKey, {hourly: number[16], total: number}>
   * Uses sedentaryCache for historical days, always recomputes today.
   */
  async getSedentaryHoursForRange(startDate: Date, endDate: Date): Promise<Map<string, {hourly: number[], total: number}>> {
    // NO deduplication - each range is independent
    // First load: both 30d and 90d hit HealthKit (different cache keys)
    // Subsequent loads: sedentaryCache short-circuits
    
    // 1. Normalize dates to local midnight (prevents off-by-one from time components)
    const normalizedStart = this.normalizeToLocalMidnight(startDate);
    const normalizedEnd = this.normalizeToLocalMidnight(endDate);
    
    // 2. Guard against inverted range (upstream date math error)
    //    IMPORTANT: This guard runs BEFORE any HealthKit fetch or cache population
    if (normalizedStart > normalizedEnd) {
      console.warn('[HealthKit] getSedentaryHoursForRange: startDate > endDate, returning empty');
      return new Map();
    }
    
    const todayKey = this.getLocalDateKey(new Date());
    const result = new Map<string, {hourly: number[], total: number}>();
    const uncachedDays: string[] = [];
    
    // 3. Check sedentaryCache for each day in range
    for (let d = new Date(normalizedStart); d <= normalizedEnd; d.setDate(d.getDate() + 1)) {
      const key = this.getLocalDateKey(d);
      
      if (key === todayKey) {
        // Today is never cached - will compute fresh below
        uncachedDays.push(key);
        continue;
      }
      
      const cached = this.sedentaryCache.get(key);
      if (cached) {
        // Cache HIT - use cached value
        result.set(key, { hourly: cached.hourly, total: cached.total });
      } else {
        // Cache MISS - need to compute
        uncachedDays.push(key);
      }
    }
    
    // 4. SHORT-CIRCUIT: If all days cached, return without HealthKit fetch
    if (uncachedDays.length === 0) {
      console.log('[HealthKit] Sedentary cache HIT - all days cached');
      return result;
    }
    
    console.log(`[HealthKit] Sedentary cache MISS - ${uncachedDays.length} days to compute`);
    
    // 5. Fetch raw samples for the FULL range WITH NORMALIZED BOUNDS
    //    IMPORTANT: Use normalized dates to ensure complete day coverage
    //    Otherwise, if endDate is mid-day, samples for last day would be incomplete
    const fetchStart = normalizedStart;  // Already normalized above
    const fetchEnd = this.normalizeToEndOfDay(endDate);
    const rawSamples = await this.getStepSamples(fetchStart, fetchEnd);
    
    // 6. Compute sedentary hours per day (auto-detects today for partial-day logic)
    const computed = this.computeSedentaryFromSamples(rawSamples);
    
    // 7. Cache results and merge into result Map
    computed.forEach((value, dateKey) => {
      // Only cache historical days (not today)
      if (dateKey !== todayKey) {
        this.sedentaryCache.set(dateKey, { ...value, timestamp: Date.now() });
      }
      result.set(dateKey, value);
    });
    
    return result;
  }

  /**
   * Get sedentary hours for a single day.
   * Returns {hourly: number[16], total: number} or null if no data.
   * For today: only counts completed waking hours in total.
   */
  async getSedentaryHoursForDay(date: Date): Promise<{hourly: number[], total: number} | null> {
    const WAKING_START = 6;  // 6 AM
    
    const dateKey = this.getLocalDateKey(date);
    const todayKey = this.getLocalDateKey(new Date());
    const isToday = dateKey === todayKey;
    
    // For TODAY: Check if before waking hours (preserve existing null behavior)
    if (isToday) {
      const currentHour = new Date().getHours();
      if (currentHour < WAKING_START) {
        // Before 6 AM - no waking hours yet, return null
        console.log('[HealthKit] getSedentaryHoursForDay: before 6am, returning null');
        return null;
      }
    }
    
    // For HISTORICAL: check cache first
    if (!isToday) {
      const cached = this.sedentaryCache.get(dateKey);
      if (cached) {
        return { hourly: cached.hourly, total: cached.total };
      }
    }
    
    // Fetch raw samples for this day (normalized to full day)
    const dayStart = this.normalizeToLocalMidnight(date);
    const dayEnd = this.normalizeToEndOfDay(date);
    
    const rawSamples = await this.getStepSamples(dayStart, dayEnd);
    if (!rawSamples || rawSamples.length === 0) {
      return null;
    }
    
    // Compute sedentary hours (auto-detects today for partial-day logic)
    const computed = this.computeSedentaryFromSamples(rawSamples);
    const dayResult = computed.get(dateKey);
    
    if (!dayResult) return null;
    
    // Cache historical days only (not today)
    if (!isToday) {
      this.sedentaryCache.set(dateKey, { ...dayResult, timestamp: Date.now() });
    }
    
    return dayResult;
    
    // Example at noon (hour 12): 6 COMPLETED hours (6-11), current hour 12 not counted
    //   hourly=[1,0,1,1,0,0, 0,0,0,0,0,0,0,0,0,0], total=3 (only hours 6-11 summed)
    //          ^--hours 6-11--^ ^--hours 12-21 (not yet)--^
  }

  /**
   * Compute sedentary hours from raw step samples.
   * Returns Map<dateKey, {hourly: number[16], total: number}>
   * Auto-detects today for partial-day total calculation.
   */
  private computeSedentaryFromSamples(
    samples: any[]
  ): Map<string, {hourly: number[], total: number}> {
    const SEDENTARY_THRESHOLD = 250;
    const WAKING_START = 6;   // 6 AM
    const WAKING_END = 22;    // 10 PM (exclusive)
    // Array indices 0-15 map to hours 6-21 (16 values total)
    
    // IMPORTANT: Capture single timestamp to avoid midnight boundary race
    // If we called new Date() twice, date could flip between calls
    const now = new Date();
    const todayKey = this.getLocalDateKey(now);
    const currentHour = now.getHours();
    
    const result = new Map<string, {hourly: number[], total: number}>();
    
    if (!samples || samples.length === 0) {
      return result;
    }
    
    // Step 1: Get all unique dates from samples (LOCAL time)
    const dates = new Set<string>();
    samples.forEach(sample => {
      const dateStr = sample.start || sample.startDate;
      if (dateStr) {
        dates.add(this.getLocalDateKey(new Date(dateStr)));
      }
    });
    
    // Step 2: Initialize hourly steps for each date (hours 6-21)
    const hourlySteps = new Map<string, number>();
    dates.forEach(date => {
      for (let hour = WAKING_START; hour < WAKING_END; hour++) {
        const hourKey = `${date}-${hour.toString().padStart(2, '0')}`;
        hourlySteps.set(hourKey, 0);
      }
    });
    
    // Step 3: Add steps from samples (LOCAL time, assign to start hour)
    samples.forEach(sample => {
      const dateStr = sample.start || sample.startDate;
      if (!dateStr) return;
      
      const start = new Date(dateStr);
      const dateKey = this.getLocalDateKey(start);
      const hour = start.getHours(); // Local hour
      
      // Only count waking hours
      if (hour >= WAKING_START && hour < WAKING_END) {
        const hourKey = `${dateKey}-${hour.toString().padStart(2, '0')}`;
        const stepCount = sample.quantity ?? sample.value ?? 0;
        hourlySteps.set(hourKey, (hourlySteps.get(hourKey) || 0) + stepCount);
      }
    });
    
    // Step 4: Build hourly sedentary arrays per day
    // Array of 16 values (hours 6-21), 1 = sedentary, 0 = active
    dates.forEach(dateKey => {
      const hourlyFlags: number[] = [];
      for (let hour = WAKING_START; hour < WAKING_END; hour++) {
        const hourKeyStr = `${dateKey}-${hour.toString().padStart(2, '0')}`;
        const steps = hourlySteps.get(hourKeyStr) || 0;
        hourlyFlags.push(steps < SEDENTARY_THRESHOLD ? 1 : 0);
      }
      
      // Calculate total - AUTO-DETECT partial day for today
      let total: number;
      if (dateKey === todayKey) {
        // Today: sum only COMPLETED hours (0 to currentHour-WAKING_START-1)
        // Example at hour 12: sum indices 0-5 (hours 6-11), skip indices 6-15
        const completedHours = Math.max(0, Math.min(currentHour - WAKING_START, 16));
        total = hourlyFlags.slice(0, completedHours).reduce((a, b) => a + b, 0);
      } else {
        // Historical day: sum ALL 16 hourly values
        total = hourlyFlags.reduce((a, b) => a + b, 0);
      }
      
      result.set(dateKey, { hourly: hourlyFlags, total });
    });
    
    return result;
  }

  // ============================================================================
  // VO2 Max
  // ============================================================================

  async getVO2MaxSamples(days: number = DEFAULT_DATE_RANGES.DAYS_90): Promise<HealthKitSample[]> {
    // Ensure HealthKit is initialized before making the request
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      await this.initialize(HEALTH_PERMISSIONS);
      await new Promise<void>(resolve => setTimeout(resolve, 500));
    }

    const dateRange = this.createDateRange(days);
    const key = this.getCacheKey('vo2max', new Date(dateRange.startDate), new Date(dateRange.endDate));
    
    const cached = this.getCached<HealthKitSample[]>(key);
    if (cached) return cached;
    
    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`[HealthKit] Dedup HIT: ${key}`);
      return pending;
    }
    
    const promise = this._fetchVO2MaxInternal(days, dateRange);
    this.pendingRequests.set(key, promise);
    
    try {
      const result = await promise;
      this.setCache(key, result, this.HISTORICAL_CACHE_TTL);
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  private _fetchVO2MaxInternal(days: number, dateRange: HealthKitDateRange): Promise<HealthKitSample[]> {
    return new Promise((resolve, reject) => {
      console.log('[HealthKit] getVO2MaxSamples called, days:', days);
      
      this.ensureHealthKitAvailable();

      if (!this.isInitialized) {
        console.log('[HealthKit] ❌ Not initialized');
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options: HealthKitDateRange = {
        ...dateRange,
        limit: 1000,
      };
      
      console.log('[HealthKit] VO2Max query options:', JSON.stringify(options));

      if (typeof this.healthKit!.getVo2MaxSamples !== 'function') {
        console.log('[HealthKit] ❌ getVo2MaxSamples method not found');
        reject(new HealthKitNoDataError('VO2Max not available'));
        return;
      }

      console.log('[HealthKit] Calling native getVo2MaxSamples...');
      this.healthKit!.getVo2MaxSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('[HealthKit] ❌ VO2Max error:', error);
          reject(parseHealthKitError(error, 'VO2Max'));
        } else {
          console.log('[HealthKit] ✅ VO2Max results:', results?.length || 0, 'samples');
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Generate fallback VO₂ max data - REMOVED
   * This method generated random sample data which caused inconsistent fitness scores.
   * Now throws an error instead to ensure only real HealthKit data is used.
   */

  // ============================================================================
  // Physical Effort (iOS 17+)
  // ============================================================================

  async getPhysicalEffortSamples(days: number = DEFAULT_DATE_RANGES.DAYS_7): Promise<HealthKitSample[]> {
    console.log('[CRASH-TRACE] 10️⃣ getPhysicalEffortSamples entered, days:', days);
    console.log('[CRASH-TRACE] 11️⃣ isInitialized=', this.isInitialized, ', healthKit=', this.healthKit ? 'exists' : 'NULL');
    
    return new Promise((resolve, reject) => {
      console.log('[CRASH-TRACE] 12️⃣ Inside Promise executor...');
      console.log('[HealthKit] getPhysicalEffortSamples called, days:', days);
      
      console.log('[CRASH-TRACE] 13️⃣ About to call ensureHealthKitAvailable...');
      this.ensureHealthKitAvailable();
      console.log('[CRASH-TRACE] 14️⃣ ensureHealthKitAvailable passed');

      if (!this.isInitialized) {
        console.log('[CRASH-TRACE] 15️⃣ ❌ Not initialized - returning empty result');
        console.log('[HealthKit] ❌ Not initialized');
        resolve([]);
        return;
      }
      console.log('[CRASH-TRACE] 16️⃣ isInitialized check passed');

      const options: HealthKitDateRange = {
        ...this.createDateRange(days),
        limit: 1000,
      };
      
      console.log('[HealthKit] Physical Effort query options:', JSON.stringify(options));

      // Check if the method exists on the native module (iOS 17+ only)
      if (typeof this.healthKit!.getPhysicalEffortSamples !== 'function') {
        console.log('[HealthKit] ❌ getPhysicalEffortSamples method not found - likely iOS < 17');
        resolve([]);  // Return empty array instead of rejecting
        return;
      }

      console.log('[CRASH-TRACE] 17️⃣ About to call NATIVE getPhysicalEffortSamples...');
      console.log('[HealthKit] Calling native getPhysicalEffortSamples...');
      this.healthKit!.getPhysicalEffortSamples(options, (error: string, results: HealthKitSample[]) => {
        console.log('[CRASH-TRACE] 18️⃣ Native callback received, error=', error ? 'yes' : 'no');
        if (error) {
          console.log('[HealthKit] ❌ Physical Effort native error:', error);
          reject(parseHealthKitError(error, 'PhysicalEffort'));
        } else {
          console.log('[HealthKit] ✅ Physical Effort native results:', results?.length || 0, 'samples');
          if (results && results.length > 0) {
            console.log('[HealthKit] First Physical Effort sample:', JSON.stringify(results[0], null, 2));
          }
          resolve(results || []);
        }
      });
    });
  }

  // ============================================================================
  // Readiness (Delegates to ReadinessService)
  // ============================================================================

  async getReadiness(): Promise<number> {
    try {
      const { calculateReadiness } = require('./ReadinessService');
      const { sampleDataService } = require('./SampleDataService');
      
      if (sampleDataService.shouldUseReadinessSampleData()) {
        const sampleData = sampleDataService.getReadinessSampleData();
        if (sampleData) {
          const readinessComponents = calculateReadiness(sampleData);
          return readinessComponents.final;
        }
      }
      
      return 0;
    } catch (error) {
      return 0;
    }
  }

  async getReadinessComponents(): Promise<{
    recovery: number;
    sleepBalance: number;
    activityBalance: number;
    acuteActivity: number;
    tempPenalty: number;
    final: number;
  }> {
    const defaultComponents = {
        recovery: 0,
        sleepBalance: 0,
        activityBalance: 0,
        acuteActivity: 0,
        tempPenalty: 0,
        final: 0,
      };

    try {
      const { calculateReadiness } = require('./ReadinessService');
      const { sampleDataService } = require('./SampleDataService');
      
      if (sampleDataService.shouldUseReadinessSampleData()) {
        const sampleData = sampleDataService.getReadinessSampleData();
        if (sampleData) {
          return calculateReadiness(sampleData);
        }
      }
      
      return defaultComponents;
    } catch (error) {
      return defaultComponents;
    }
  }

  // ============================================================================
  // Stability Data Fetcher Methods (Callback-based for compatibility)
  // ============================================================================
  
  /**
   * Get HRV samples for stability calculations
   */
  async getHeartRateVariabilitySamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    // Ensure HealthKit is initialized before making the request (same as getHeartRateVariability)
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        // Small delay to ensure permission dialog has time to appear if needed
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        callback('HealthKit initialization failed', []);
        return;
      }
    }

    this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
      if (error) {
        callback(error, []);
        return;
      }

      if (results && results.length > 0) {
        // Convert HRV values from seconds to milliseconds if needed
        // HealthKit may return HRV in seconds (values < 1) which need to be converted to milliseconds
        const convertedResults = results.map(sample => {
          const value = typeof sample.value === 'number' ? sample.value : parseFloat(sample.value) || 0;
          // If value is less than 1, assume it's in seconds and convert to milliseconds
          // Normal HRV values are typically 20-100ms, so values < 1 are likely in seconds
          const convertedValue = value > 0 && value < 1 ? value * 1000 : value;
          return {
            ...sample,
            value: convertedValue,
          };
        });

        callback('', convertedResults);
      } else {
        callback('', results || []);
      }
    });
  }

  /**
   * Get Resting Heart Rate samples for stability calculations
   */
  async getRestingHeartRateSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    let callbackCalled = false;

    // Helper function for fallback method
    const executeFallback = () => {
      if (callbackCalled || !this.healthKit) return;
      
      // Fallback: Use heart rate samples and filter for resting periods
      // This won't work for manually entered RestingHeartRate data, but is a fallback
      this.healthKit.getHeartRateSamples(options, (hrError: string, hrResults: HealthKitSample[]) => {
        if (callbackCalled) return;
        
        if (hrError) {
          callbackCalled = true;
          callback(hrError, []);
          return;
        }

        if (!hrResults) {
          callbackCalled = true;
          callback('', []);
          return;
        }

        // Filter for resting heart rate (simplified - would need more sophisticated filtering)
        const restingSamples: HealthKitSample[] = hrResults
          .filter(sample => {
            const value = typeof sample.value === 'number' ? sample.value : 0;
            return value >= RESTING_HEART_RATE_RANGE.MIN && value <= RESTING_HEART_RATE_RANGE.MAX;
          })
          .map(sample => ({
            startDate: sample.startDate,
            endDate: sample.endDate,
            value: typeof sample.value === 'number' ? sample.value : 0,
            valueType: 'HKQuantityTypeIdentifierRestingHeartRate',
          }));

        callbackCalled = true;
        callback('', restingSamples);
      });
    };

    // First, try to use the native getRestingHeartRateSamples method if available
    if (this.healthKit.getRestingHeartRateSamples) {
      this.healthKit.getRestingHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (callbackCalled) return;
        
        if (error) {
          executeFallback();
        } else if (results && results.length > 0) {
          callbackCalled = true;
          callback('', results);
        } else {
          // No results from native method, use fallback
          executeFallback();
        }
      });
    } else {
      // No native method available, use fallback directly
      executeFallback();
    }
  }

  /**
   * Get sleep samples for stability calculations
   */
  async getSleepSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    this.healthKit.getSleepSamples(options, callback);
  }

  /**
   * Get wrist temperature samples for stability calculations
   */
  async getWristTemperatureSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    // Check if wrist temperature is available
    if (this.healthKit.getWristTemperatureSamples) {
      this.healthKit.getWristTemperatureSamples(options, callback);
    } else {
      // Fallback to body temperature
      this.healthKit.getBodyTemperatureSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          callback(error, []);
          return;
        }

        // Convert body temperature to wrist temperature format
        const wristTempSamples: HealthKitSample[] = results.map(sample => ({
          startDate: sample.startDate,
          endDate: sample.endDate,
          value: typeof sample.value === 'number' ? sample.value : 0,
          valueType: 'HKQuantityTypeIdentifierAppleSleepingWristTemperature',
        }));

        callback('', wristTempSamples);
      });
    }
  }

  /**
   * Get respiratory rate samples for stability calculations
   */
  async getRespiratoryRateSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    if (this.healthKit.getRespiratoryRateSamples) {
      this.healthKit.getRespiratoryRateSamples(options, callback);
    } else {
      callback('Respiratory rate not available', []);
    }
  }

  /**
   * Get body temperature samples for stability calculations
   */
  async getBodyTemperatureSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    this.healthKit.getBodyTemperatureSamples(options, callback);
  }

  /**
   * Get workout samples for training load calculations
   */
  async getWorkoutSamples(
    options: HealthKitDateRange, 
    callback: HealthKitSamplesCallback
  ): Promise<void> {
    if (!this.healthKit) {
      callback('HealthKit not available', []);
      return;
    }

    // Ensure HealthKit is initialized
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        callback('HealthKit initialization failed', []);
        return;
      }
    }

    // Log all available methods on the native module for debugging
    const availableMethods = Object.keys(this.healthKit).filter(key => 
      typeof (this.healthKit as any)[key] === 'function'
    );
    const workoutMethods = availableMethods.filter(m => m.toLowerCase().includes('workout') || m.toLowerCase().includes('sample'));

    // Try getAnchoredWorkouts first (correct method for react-native-health)
    const getAnchoredWorkoutsMethod = (this.healthKit as any).getAnchoredWorkouts;

    if (getAnchoredWorkoutsMethod) {
      console.log('[HealthKit] Using getAnchoredWorkouts method');
      
      getAnchoredWorkoutsMethod.call(this.healthKit, options, (error: any, results: any) => {
        // Handle error object (HKErrorResponse = { message?: string })
        if (error) {
          const errorMsg = error.message || 'Unknown workout fetch error';
          console.log('[HealthKit] getAnchoredWorkouts error:', errorMsg);
          callback(errorMsg, []);
          return;
        }
        
        // Results format: { anchor: string, data: Array<HKWorkoutQueriedSampleType> }
        const workouts = results?.data || [];
        console.log(`[HealthKit] Got ${workouts.length} workouts from HealthKit`);
        
        if (workouts.length > 0) {
          console.log('[HealthKit] First workout:', JSON.stringify(workouts[0], null, 2));
        }
        
        // Filter out invalid workouts and map to HealthKitSample format
        const samples: HealthKitSample[] = workouts
          .filter((workout: any) => {
            // Require start and end times for valid workout
            const isValid = workout.start && workout.end;
            if (!isValid) {
              console.log('[HealthKit] Skipping invalid workout (missing start/end):', workout.id);
            }
            return isValid;
          })
          .map((workout: any) => {
            // Convert activityName ("Running") to HK format ("HKWorkoutActivityTypeRunning")
            const activityName = workout.activityName || 'Other';
            const activityHKType = `HKWorkoutActivityType${activityName.replace(/\s+/g, '')}`;
            
            return {
              value: activityHKType,
              startDate: workout.start,
              endDate: workout.end,
              valueType: 'HKWorkoutTypeIdentifier',
              metadata: workout.metadata || {},
              sourceRevision: { source: { name: workout.sourceName || 'Unknown' } },
              distance: workout.distance || 0,
              totalEnergyBurned: workout.calories || 0,
              duration: workout.duration || 0,
              uuid: workout.id || `${workout.start}_${activityHKType}`,
              activityType: activityHKType,
            };
          });
        
        console.log(`[HealthKit] Returning ${samples.length} valid workout samples`);
        callback('', samples);
      });
    } else {
      // Fallback: try getSamples with type 'Workout'
      const getSamplesMethod = (this.healthKit as any).getSamples;
      
      if (getSamplesMethod) {
        console.log('[HealthKit] Falling back to getSamples method');
        const samplesOptions = { ...options, type: 'Workout' };
        
        getSamplesMethod.call(this.healthKit, samplesOptions, (error: string, results: any[]) => {
          if (error) {
            callback(error, []);
          } else {
            const samples: HealthKitSample[] = (results || []).map((workout: any) => ({
              value: workout.activityType || workout.value || 'HKWorkoutActivityTypeOther',
              startDate: workout.startDate || workout.start,
              endDate: workout.endDate || workout.end,
              valueType: 'HKWorkoutTypeIdentifier',
              metadata: workout.metadata || {},
              sourceRevision: workout.sourceRevision || workout.source,
            }));
            callback('', samples);
          }
        });
      } else {
        console.warn('⚠️ [HealthKitBridge] No workout methods found in native module');
        console.warn('📋 [HealthKitBridge] Available methods:', availableMethods);
        callback('Workout methods not available in native module', []);
      }
    }
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  getNativeModule(): HealthKitBridge | null {
    return this.healthKit;
  }

  async testHealthKitConnection(): Promise<{ working: boolean; error?: string }> {
    try {
      if (!this.healthKit) {
        return { working: false, error: 'HealthKit native module not available' };
      }

      const isAvailable = await this.isAvailable();
      if (!isAvailable) {
        return { working: false, error: 'HealthKit not available on device' };
      }

      return { working: true };
    } catch (error) {
      return { 
        working: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  async testPermissionsWithDataFetch(): Promise<{ success: boolean; error?: string }> {
    try {
      await this.getSteps();
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  async checkPermissions(): Promise<{ [key: string]: string }> {
    // This is a placeholder - in a real implementation, you'd check actual permission status
    // For now, return a basic status
    return {
      Steps: 'granted',
      HeartRate: 'granted',
      HeartRateVariability: 'granted',
      SleepAnalysis: 'granted',
      BodyTemperature: 'granted',
      Weight: 'granted',
      Height: 'granted',
    };
  }

  // ============================================================================
  // User Characteristics (Profile Data)
  // ============================================================================

  async getDateOfBirth(): Promise<{ value: string; age: number } | null> {
    return new Promise((resolve) => {
      if (!this.healthKit?.getDateOfBirth) {
        resolve(null);
        return;
      }
      this.healthKit.getDateOfBirth(null, (error: string, results: { value: string; age: number }) => {
        if (error || !results?.value) {
          resolve(null);
        } else {
          resolve(results);
        }
      });
    });
  }

  async getBiologicalSex(): Promise<'male' | 'female' | 'other' | 'unknown'> {
    return new Promise((resolve) => {
      if (!this.healthKit?.getBiologicalSex) {
        resolve('unknown');
        return;
      }
      this.healthKit.getBiologicalSex(null, (error: string, results: { value: string }) => {
        if (error || !results?.value) {
          resolve('unknown');
        } else {
          resolve(results.value as 'male' | 'female' | 'other' | 'unknown');
        }
      });
    });
  }

  getConstants() {
    // Return basic constants since we can't access the wrapper module's constants
    return {
      Permissions: {
        Steps: 'Steps',
        DistanceWalkingRunning: 'DistanceWalkingRunning',
        ActiveEnergyBurned: 'ActiveEnergyBurned',
        HeartRate: 'HeartRate',
        HeartRateVariabilityRMSSD: 'HeartRateVariabilityRMSSD',
        SleepAnalysis: 'SleepAnalysis',
        BodyTemperature: 'BodyTemperature',
        Weight: 'Weight',
        Height: 'Height',
      }
    };
  }
}

export default new HealthKitService();
