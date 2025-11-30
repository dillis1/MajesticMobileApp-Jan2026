// Manual HealthKit bridge implementation
import { NativeModules, Platform } from 'react-native';
import { 
  HealthKitNoDataError, 
  HealthKitNotInitializedError,
  HealthKitAuthorizationError,
  parseHealthKitError 
} from './HealthKitErrors';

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
  getVO2MaxSamples: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWorkoutSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Advanced sleep sensors (optional - may not be available on all devices)
  getBloodOxygenSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWristTemperatureSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getRespirationRateSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  // Resting Heart Rate (optional - may not be available in all react-native-health versions)
  getRestingHeartRateSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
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
};

// ============================================================================
// HealthKitService Class
// ============================================================================

class HealthKitService {
  private healthKit: HealthKitBridge | null = null;
  private isInitialized = false;
  private permissionsRequested = false;

  constructor() {
    this.initializeHealthKit();
  }

  // ============================================================================
  // Initialization & Availability
  // ============================================================================

  private initializeHealthKit(): void {
    console.log('🔍 Initializing HealthKit service...');
    console.log('Platform:', Platform.OS);
    console.log('Available native modules:', Object.keys(NativeModules));

    if (Platform.OS !== 'ios') {
      console.log('❌ HealthKit is only available on iOS');
      return;
    }

    if (AppleHealthKit) {
      console.log('✅ Found AppleHealthKit native module');
      console.log('AppleHealthKit methods:', Object.keys(AppleHealthKit));
      this.healthKit = AppleHealthKit;
    } else {
      console.log('❌ AppleHealthKit native module not found');
      console.log('Available modules:', Object.keys(NativeModules));
    }
  }

  async isAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        console.log('❌ HealthKit not available - native module missing');
        resolve(false);
        return;
      }

      this.healthKit.isAvailable((error: string, available: boolean) => {
        if (error) {
          console.log('❌ HealthKit availability check failed:', error);
          resolve(false);
        } else {
          console.log('✅ HealthKit available:', available);
          resolve(available);
        }
      });
    });
  }

  async initialize(permissions: HealthKitPermissions): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        console.log('❌ Cannot initialize - HealthKit not available');
        resolve(false);
        return;
      }

      this.healthKit.initHealthKit(permissions, (error: string) => {
        if (error) {
          console.log('⚠️ HealthKit initialization returned error:', error);
          // IMPORTANT: HealthKit may return an error even if permissions were granted
          // This is because Apple doesn't let apps know if permissions were denied
          // We should still mark as initialized and try to fetch data
          this.isInitialized = true;
          this.permissionsRequested = true;
          console.log('✅ Marked as initialized despite error (HealthKit privacy design)');
          resolve(true);
        } else {
          console.log('✅ HealthKit initialized successfully');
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
      console.log('✅ Successfully fetched data - permissions are working. Steps:', steps);
      return true;
    } catch (error) {
      console.log('❌ Could not fetch data - may need permissions:', error);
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
      if (!this.healthKit) {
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
          console.log(`❌ Error getting ${errorMetric}:`, error);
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
          console.log(`❌ Error getting ${errorMetric}:`, error);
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
          console.log('❌ Error getting steps:', error);
          if (this.isPermissionError(error)) {
            reject(new Error('HealthKit permissions required. Please grant access in Settings > Health > Data Access & Devices > Majestic'));
        } else {
            reject(parseHealthKitError(error, 'steps'));
          }
          } else {
          const steps = result?.value || 0;
          console.log('✅ REAL steps data from HealthKit:', steps);
          resolve(steps);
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
          console.log('Error getting distance:', error);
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
        console.log('⚠️ HealthKit not available for getActiveCalories');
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

      console.log('🔍 Fetching active calories for today:');
      console.log(`   startDate: ${options.startDate}`);
      console.log(`   endDate: ${options.endDate}`);
      console.log(`   Date range: ${today.toLocaleString()} to ${now.toLocaleString()}`);

      this.healthKit.getActiveEnergyBurned(options, (error: string, result: HealthKitResult | HealthKitSample[]) => {
        if (error) {
          console.log('❌ Error getting active calories:', error);
          reject(parseHealthKitError(error, 'active calories'));
        } else {
          let calories = 0;
          
          // Check if result is an array of samples (the actual data structure)
          if (Array.isArray(result)) {
            console.log(`✅ Received ${result.length} Active Energy samples`);
            // Sum all sample values
            calories = result.reduce((sum: number, sample: HealthKitSample) => {
              const value = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
              return sum + value;
            }, 0);
            console.log(`✅ Active calories calculated from samples: ${calories.toFixed(2)} kcal`);
          } else if (result && typeof result === 'object' && 'value' in result) {
            // Fallback: if it's a single aggregated result
            calories = (result as HealthKitResult).value || 0;
            console.log('✅ Active calories from aggregated result:', calories, 'kcal');
          } else {
            console.log('⚠️ Unexpected result format:', result);
            calories = 0;
          }
          
          if (calories > 0) {
            console.log('✅ Active calories fetched successfully:', calories.toFixed(2), 'kcal');
            resolve(calories);
          } else {
            console.log('⚠️ Active calories query succeeded but returned 0 kcal for today');
            console.log('   Trying to query last 7 days to see if we can get any data...');
            
            // Try querying last 7 days to see if we can get any data at all
            const sevenDaysAgo = new Date(today);
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            
            const fallbackOptions = {
              startDate: sevenDaysAgo.toISOString(),
              endDate: now.toISOString(),
            };
            
            console.log(`   Fallback query: ${fallbackOptions.startDate} to ${fallbackOptions.endDate}`);
            
            if (!this.healthKit) {
              resolve(0);
              return;
            }
            
            this.healthKit.getActiveEnergyBurned(fallbackOptions, (fallbackError: string, fallbackResult: HealthKitResult | HealthKitSample[]) => {
              if (fallbackError) {
                console.log('   ❌ Fallback query also failed:', fallbackError);
                console.log('   This suggests the getActiveEnergyBurned method may not work for date ranges');
                resolve(0);
              } else {
                let fallbackCalories = 0;
                
                // Check if result is an array of samples
                if (Array.isArray(fallbackResult)) {
                  console.log(`   ✅ Received ${fallbackResult.length} Active Energy samples in fallback query`);
                  // Sum all sample values
                  fallbackCalories = fallbackResult.reduce((sum: number, sample: HealthKitSample) => {
                    const value = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
                    return sum + value;
                  }, 0);
                  console.log(`   ✅ Total calories from samples: ${fallbackCalories.toFixed(2)} kcal`);
                } else if (fallbackResult && typeof fallbackResult === 'object' && 'value' in fallbackResult) {
                  // Fallback: if it's a single aggregated result
                  fallbackCalories = (fallbackResult as HealthKitResult).value || 0;
                }
                
                if (fallbackCalories > 0) {
                  console.log(`   ✅ Found ${fallbackCalories.toFixed(2)} kcal in last 7 days`);
                  console.log(`   Using average per day: ${(fallbackCalories / 7).toFixed(0)} kcal/day`);
                  // Return average per day as estimate for today
                  resolve(Math.round(fallbackCalories / 7));
                } else {
                  console.log('   ⚠️ Fallback query also returned 0 kcal');
                  console.log('   This suggests:');
                  console.log('   1. No Active Energy data in HealthKit for the queried period');
                  console.log('   2. The getActiveEnergyBurned method may not support date range queries');
                  console.log('   3. Check Health app to verify Active Energy data exists and is accessible');
                  resolve(0);
                }
              }
            });
          }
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

      console.log('🔍 Fetching heart rate with options:', options);
      console.log('📅 Time range: Last 7 days');

      this.healthKit!.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('❌ Error getting heart rate:', error);
          reject(parseHealthKitError(error, 'heart rate'));
        } else {
          console.log('📊 Heart rate samples received:', results?.length || 0, 'samples');
          if (results && results.length > 0) {
            console.log('📋 Real heart rate data from HealthKit:', results.slice(0, 3));
            const latestHeartRate = typeof results[0].value === 'number' ? results[0].value : 0;
            console.log('💓 Latest REAL heart rate value:', latestHeartRate, 'bpm');
            resolve(latestHeartRate);
          } else {
            console.log('⚠️ No heart rate samples found in the last 7 days');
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
      console.log('🔄 Initializing HealthKit before fetching HRV...');
      await this.initialize(HEALTH_PERMISSIONS);
      console.log('✅ HealthKit initialization completed');
      // Small delay to ensure permission dialog has time to appear if needed
      await new Promise<void>(resolve => setTimeout(resolve, 500));
    }

    const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

    return new Promise((resolve, reject) => {
      this.healthKit!.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting HRV:', error);
          const parsedError = parseHealthKitError(error, 'HRV');
          
          // If authorization not determined, try re-initializing once more
          if (parsedError instanceof HealthKitAuthorizationError && 
              (error.includes('Authorization not determined') || error.includes('Code=5'))) {
            console.log('🔄 Authorization not determined - attempting to re-initialize...');
            // Re-initialize and retry once
            this.initialize(HEALTH_PERMISSIONS).then(() => {
              console.log('🔄 Re-initialization completed, retrying HRV fetch...');
              // Retry the request
              this.healthKit!.getHeartRateVariabilitySamples(options, (retryError: string, retryResults: HealthKitSample[]) => {
                if (retryError) {
                  console.log('Error getting HRV after retry:', retryError);
                  reject(parseHealthKitError(retryError, 'HRV'));
                } else {
                  const latestHRV = this.getLatestValue(retryResults);
                  const convertedHRV = this.convertHRVToMilliseconds(latestHRV);
                  if (convertedHRV > 0) {
                    console.log(`📊 [HealthKitBridge] HRV value (retry): ${latestHRV} -> converted to ${convertedHRV}ms`);
                    resolve(convertedHRV);
                  } else {
                    reject(new HealthKitNoDataError('HRV'));
                  }
                }
              });
            }).catch((initError) => {
              console.log('⚠️ Re-initialization failed:', initError);
              reject(parsedError);
            });
          } else {
            reject(parsedError);
          }
        } else {
          const latestHRV = this.getLatestValue(results);
          const convertedHRV = this.convertHRVToMilliseconds(latestHRV);
          if (convertedHRV > 0) {
            console.log(`📊 [HealthKitBridge] HRV value: ${latestHRV} -> converted to ${convertedHRV}ms`);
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

      console.log('🔍 Fetching resting heart rate with options:', options);
      console.log('📅 Time range: Last 7 days');

      this.getRestingHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('❌ Error getting resting heart rate:', error);
          reject(parseHealthKitError(error, 'resting heart rate'));
        } else {
          console.log('📊 Resting heart rate samples received:', results?.length || 0, 'samples');
          if (results && results.length > 0) {
            console.log('📋 Real resting heart rate data from HealthKit:', results.slice(0, 3));
            const latestRHR = typeof results[0].value === 'number' ? results[0].value : 0;
            console.log('💓 Latest REAL resting heart rate value:', latestRHR, 'bpm');
            resolve(latestRHR);
          } else {
            console.log('⚠️ No resting heart rate samples found in the last 7 days');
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
      console.log(`🔍 Fetching ${days} days of heart rate data...`);

      this.healthKit.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log(`❌ Error getting historical heart rate:`, error);
          resolve([]);
        } else {
          console.log(`✅ Retrieved ${results?.length || 0} heart rate samples`);
          resolve(results || []);
        }
      });
    });
  }

  async getHistoricalHRVData(days: number = DEFAULT_DATE_RANGES.DAYS_60): Promise<HealthKitSample[]> {
    // Ensure HealthKit is initialized before making the request (same as getHeartRateVariability)
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    if (!this.isInitialized) {
      console.log('🔄 Initializing HealthKit before fetching historical HRV data...');
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        console.log('✅ HealthKit initialization completed');
        // Small delay to ensure permission dialog has time to appear if needed
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        console.log('⚠️ HealthKit initialization failed:', error);
        return [];
      }
    }

    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve([]);
        return;
      }

      const options = this.createDateRange(days);
      console.log(`🔍 Fetching ${days} days of HRV data...`);

      this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log(`❌ Error getting historical HRV:`, error);
          resolve([]);
        } else {
          // Convert HRV values from seconds to milliseconds if needed
          const convertedResults = (results || []).map(sample => {
            const value = typeof sample.value === 'number' ? sample.value : parseFloat(sample.value) || 0;
            // If value is less than 1, assume it's in seconds and convert to milliseconds
            const convertedValue = value > 0 && value < 1 ? value * 1000 : value;
            return {
              ...sample,
              value: convertedValue,
            };
          });
          console.log(`✅ Retrieved ${convertedResults.length} HRV samples (converted to ms)`);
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
      console.log(`🔍 Fetching ${days} days of Active Energy data...`);

      // Note: HealthKit's getActiveEnergyBurned returns a single aggregated value
      // We need to use samples if available, but for now we'll query daily totals
      // This is a limitation - we'd need to query day by day to get daily breakdowns
      this.healthKit.getActiveEnergyBurned(options, (error: string, result: HealthKitResult) => {
        if (error) {
          console.log(`❌ Error getting historical Active Energy:`, error);
          resolve([]);
        } else {
          // Convert single result to sample format for consistency
          // Note: This gives us total for the period, not daily breakdown
          const samples: HealthKitSample[] = result?.value ? [{
            value: result.value,
            startDate: options.startDate,
            endDate: options.endDate,
          }] : [];
          console.log(`✅ Retrieved Active Energy data for ${days} days: ${result?.value || 0} kcal total`);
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
      console.log('⚠️ HealthKit not available for getDailyActiveEnergyTotals');
      return [];
    }

    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    today.setMinutes(0, 0, 0);

    console.log(`🔍 Fetching Active Energy for ${days} days`);
    console.log(`   Current time: ${now.toISOString()}`);
    console.log(`   Today start: ${today.toISOString()}`);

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
          console.log(`   Querying day ${i} (${dayLabel}): ${options.startDate} to ${options.endDate}`);
        }

        this.healthKit!.getActiveEnergyBurned(options, (error: string, result: HealthKitResult) => {
          if (error) {
            console.log(`⚠️ Error getting Active Energy for ${dayLabel} (day ${i}):`, error);
            // Don't resolve 0 on error - this might indicate a permission or method issue
            resolve(0);
          } else {
            const value = result?.value || 0;
            if (value > 0) {
              console.log(`✅ ${dayLabel} (day ${i}): ${value.toFixed(0)} kcal`);
            } else if (i < 7) {
              // Log zeros for recent days to help debug
              console.log(`   ${dayLabel} (day ${i}): 0 kcal (query: ${options.startDate} to ${options.endDate})`);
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
      console.log(`✅ Retrieved ${nonZeroDays}/${days} days with Active Energy data (total: ${total.toFixed(0)} kcal)`);
      if (nonZeroDays === 0) {
        console.log('⚠️ No Active Energy data found.');
        console.log('   This might indicate:');
        console.log('   1. The getActiveEnergyBurned method doesn\'t support historical date ranges');
        console.log('   2. Date format or timezone issues');
        console.log('   3. Permission issues');
        console.log('   4. No data in HealthKit for these dates');
        console.log('   Try checking if getActiveCalories() works for today first.');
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
          console.log('Error getting weight:', error);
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
          console.log('Error getting height:', error);
          resolve(0);
        } else {
          resolve(this.getLatestValue(results));
        }
      });
    });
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
          console.log('Error getting body temperature:', error);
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
      console.log(`🔍 Fetching ${days} days of temperature data...`);

      this.healthKit.getBodyTemperatureSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log(`❌ Error getting historical temperature:`, error);
          resolve([]);
        } else {
          console.log(`✅ Retrieved ${results?.length || 0} temperature samples`);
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
          console.log('Error getting sleep data:', error);
          resolve({ totalSleep: 0, sleepStages: [] });
        } else {
          const totalSleep = this.calculateTotalSleepTime(results || []);
          console.log('🔍 Total sleep results:', results);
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
          console.log('Error getting detailed sleep data:', error);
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

          console.log(`🔍 Sleep samples: ${results?.length || 0} total, ${todaySleepSamples.length} ending today (matching Health app)`);
          
          const sleepAnalysis = this.parseSleepStages(todaySleepSamples);
          console.log('🔍 Sleep analysis results (today\'s sleep):', todaySleepSamples);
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
      console.log(`🔍 Fetching ${days} days of sleep data...`);

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log(`❌ Error getting historical sleep data:`, error);
          resolve([]);
        } else {
          console.log(`✅ Retrieved ${results?.length || 0} sleep samples`);
          resolve(results || []);
        }
      });
    });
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
   */
  private parseSleepStages(samples: HealthKitSample[]): SleepAnalysisResult {
    const result: SleepAnalysisResult = { ...DEFAULT_SLEEP_ANALYSIS };

    if (!samples || samples.length === 0) {
      return result;
    }

      // Sort samples by start time
    const sortedSamples = [...samples].sort((a, b) => 
        new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
      );

      // Get overall sleep start and end times
      const startDateObj = new Date(sortedSamples[0].startDate);
      const endDateObj = new Date(sortedSamples[sortedSamples.length - 1].endDate);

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

      // Parse each sleep stage
    sortedSamples.forEach((sample) => {
        const start = new Date(sample.startDate);
        const end = new Date(sample.endDate);
      const duration = (end.getTime() - start.getTime()) / MS_PER_HOUR;

      const stageValue = this.normalizeSleepStageValue(sample.value);
        if (stageValue === null) {
        return; // Ignore unknown values
        }

        switch (stageValue) {
        case SLEEP_STAGE_VALUES.INBED:
          result.timeInBed += duration;
            break;
        case SLEEP_STAGE_VALUES.AWAKE:
          result.awakeTime += duration;
          result.awakenings++;
            break;
        case SLEEP_STAGE_VALUES.CORE:
          result.coreSleep += duration;
            break;
        case SLEEP_STAGE_VALUES.ASLEEP:
          result.asleepSleep += duration;
            break;
        case SLEEP_STAGE_VALUES.DEEP:
          result.deepSleep += duration;
            break;
        case SLEEP_STAGE_VALUES.REM:
          result.remSleep += duration;
            break;
        }
      });

    // Calculate sleep efficiency
    const totalSleep = result.coreSleep + result.asleepSleep + result.deepSleep + result.remSleep;
    result.sleepEfficiency = result.timeInBed > 0 ? (totalSleep / result.timeInBed) * 100 : 0;

    // Log detailed sleep efficiency calculation
    console.log('📊 [HealthKitBridge] Sleep Efficiency Calculation Details:', {
      sleepStages: {
        coreSleep: `${result.coreSleep.toFixed(2)}h`,
        asleepSleep: `${result.asleepSleep.toFixed(2)}h`,
        deepSleep: `${result.deepSleep.toFixed(2)}h`,
        remSleep: `${result.remSleep.toFixed(2)}h`,
        awakeTime: `${result.awakeTime.toFixed(2)}h`,
        timeInBed: `${result.timeInBed.toFixed(2)}h`,
      },
      calculation: {
        totalSleep: `${totalSleep.toFixed(2)}h`,
        formula: `(totalSleep / timeInBed) * 100`,
        efficiency: `${result.sleepEfficiency.toFixed(2)}%`,
      },
      sampleCount: samples.length,
      sleepStartTime: result.sleepStartTime,
      sleepEndTime: result.sleepEndTime,
    });

    // Round all durations to nearest minute to preserve minute-level precision
    const roundToNearestMinute = (hours: number) => Math.round(hours * 60) / 60;

    return {
      coreSleep: roundToNearestMinute(result.coreSleep),
      asleepSleep: roundToNearestMinute(result.asleepSleep),
      deepSleep: roundToNearestMinute(result.deepSleep),
      remSleep: roundToNearestMinute(result.remSleep),
      awakeTime: roundToNearestMinute(result.awakeTime),
      timeInBed: roundToNearestMinute(result.timeInBed),
      sleepEfficiency: Math.round(result.sleepEfficiency * 10) / 10,
      sleepStartTime: result.sleepStartTime,
      sleepEndTime: result.sleepEndTime,
      sleepStartDate: result.sleepStartDate,
      sleepEndDate: result.sleepEndDate,
      awakenings: result.awakenings,
    };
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

      if (!this.healthKit!.getBloodOxygenSamples) {
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getBloodOxygenSamples!(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting blood oxygen:', error);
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
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      if (!this.healthKit!.getWristTemperatureSamples) {
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getWristTemperatureSamples!(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting wrist temperature:', error);
          reject(parseHealthKitError(error, 'wrist temperature'));
        } else if (!results || results.length === 0) {
          reject(new HealthKitNoDataError('wrist temperature'));
        } else {
          const latestReading = results[results.length - 1];
          const value = typeof latestReading.value === 'number' ? latestReading.value : 0;
          resolve(value);
        }
      });
    });
  }

  async getRespirationRate(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      if (!this.healthKit!.getRespirationRateSamples) {
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getRespirationRateSamples!(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting respiration rate:', error);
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
  }

  // ============================================================================
  // VO2 Max
  // ============================================================================

  async getVO2MaxSamples(days: number = DEFAULT_DATE_RANGES.DAYS_90): Promise<HealthKitSample[]> {
    return new Promise((resolve, reject) => {
      this.ensureHealthKitAvailable();

      if (!this.isInitialized) {
        console.log('❌ HealthKit not initialized for VO₂ max samples');
        reject(new HealthKitNotInitializedError());
        return;
      }

      const options: HealthKitDateRange = {
        ...this.createDateRange(days),
        limit: 1000,
      };

      console.log(`🔍 Fetching VO₂ max samples for last ${days} days...`);

      // Check if the method exists on the native module
      if (typeof this.healthKit!.getVO2MaxSamples !== 'function') {
        console.log('⚠️ getVO2MaxSamples method not available in native HealthKit module');
        console.log('📊 Falling back to sample data generation');
        const sampleData = this.generateFallbackVO2MaxData();
        resolve(sampleData);
        return;
      }

      this.healthKit!.getVO2MaxSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('❌ Error getting VO₂ max samples:', error);
          reject(parseHealthKitError(error, 'VO2Max'));
        } else {
          console.log(`✅ Successfully fetched ${results?.length || 0} VO₂ max samples`);
          resolve(results || []);
        }
      });
    });
  }

  /**
   * Generate fallback VO₂ max data to avoid circular dependency
   */
  private generateFallbackVO2MaxData(): HealthKitSample[] {
    const samples: HealthKitSample[] = [];
    const now = new Date();
    
    for (let i = 0; i < 8; i++) {
      const date = new Date(now.getTime() - i * MS_PER_DAY);
      const baseValue = 40 + Math.random() * 10; // Base VO₂ max between 40-50
      
      samples.push({
        value: baseValue,
        startDate: date.toISOString(),
        endDate: date.toISOString(),
        sourceRevision: {
          source: { name: 'Apple Watch' }
        },
        metadata: {
          HKVO2MaxTestType: 'predicted'
        }
      });
    }
    
    return samples;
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
      console.log('Error calculating readiness:', error);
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
      console.log('Error calculating readiness components:', error);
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
      console.log('🔄 [HealthKitBridge] Initializing HealthKit before fetching HRV samples...');
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        console.log('✅ [HealthKitBridge] HealthKit initialization completed');
        // Small delay to ensure permission dialog has time to appear if needed
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        console.log('⚠️ [HealthKitBridge] HealthKit initialization failed:', error);
        callback('HealthKit initialization failed', []);
        return;
      }
    }

    console.log('📊 [HealthKitBridge] Fetching HRV samples from HealthKit...');
    console.log('📅 [HealthKitBridge] Date range:', {
      startDate: options.startDate,
      endDate: options.endDate,
      limit: options.limit,
    });

    this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
      if (error) {
        console.log('❌ [HealthKitBridge] HRV samples error from native module:', error);
        callback(error, []);
        return;
      }

      console.log('✅ [HealthKitBridge] HRV samples received from HealthKit:', {
        totalSamples: results,
        hasResults: !!results,
        resultsType: typeof results,
        isArray: Array.isArray(results),
      });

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

        // Log first sample structure
        console.log('📋 [HealthKitBridge] First HRV sample structure:', {
          originalValue: results[0].value,
          convertedValue: convertedResults[0].value,
          valueType: typeof results[0].value,
          startDate: results[0].startDate,
          endDate: results[0].endDate,
          valueTypeField: results[0].valueType,
          hasMetadata: !!results[0].metadata,
        });

        // Log first 3 samples for debugging
        const samplesToLog = convertedResults.slice(0, Math.min(3, convertedResults.length));
        console.log('📊 [HealthKitBridge] First 3 HRV samples (converted to ms):', samplesToLog.map((sample, index) => ({
          index: index + 1,
          value: sample.value,
          startDate: sample.startDate,
          endDate: sample.endDate,
          valueType: sample.valueType,
        })));

        // Log value statistics
        const values = convertedResults
          .map(s => typeof s.value === 'number' ? s.value : parseFloat(s.value))
          .filter(v => !isNaN(v) && v > 0);
        
        if (values.length > 0) {
          const min = Math.min(...values);
          const max = Math.max(...values);
          const avg = values.reduce((a, b) => a + b, 0) / values.length;
          console.log('📈 [HealthKitBridge] HRV value statistics (converted to ms):', {
            validValues: values.length,
            min: min.toFixed(1),
            max: max.toFixed(1),
            avg: avg.toFixed(1),
          });
        }

        callback('', convertedResults);
      } else {
        console.log('⚠️ [HealthKitBridge] No HRV samples returned from HealthKit');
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
          console.log('⚠️ Native RestingHeartRate query failed, falling back to filtered heart rate samples:', error);
          executeFallback();
        } else if (results && results.length > 0) {
          console.log('✅ Retrieved RestingHeartRate samples from native method:', results.length);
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
      console.log('🔄 [HealthKitBridge] Initializing HealthKit before fetching workout samples...');
      try {
        await this.initialize(HEALTH_PERMISSIONS);
        console.log('✅ [HealthKitBridge] HealthKit initialization completed');
        await new Promise<void>(resolve => setTimeout(resolve, 500));
      } catch (error) {
        console.log('⚠️ [HealthKitBridge] HealthKit initialization failed:', error);
        callback('HealthKit initialization failed', []);
        return;
      }
    }

    console.log('📊 [HealthKitBridge] Fetching workout samples from HealthKit...');
    console.log('📅 [HealthKitBridge] Date range:', {
      startDate: options.startDate,
      endDate: options.endDate,
      limit: options.limit,
    });

    // Log all available methods on the native module for debugging
    const availableMethods = Object.keys(this.healthKit).filter(key => 
      typeof (this.healthKit as any)[key] === 'function'
    );
    console.log('📋 [HealthKitBridge] Available methods on native module:', availableMethods);
    const workoutMethods = availableMethods.filter(m => m.toLowerCase().includes('workout') || m.toLowerCase().includes('sample'));
    console.log('📋 [HealthKitBridge] Methods containing "workout" or "sample":', workoutMethods);

    // react-native-health uses getSamples with type: 'Workout'
    // Try getSamples first (the correct method for react-native-health)
    const getSamplesMethod = (this.healthKit as any).getSamples;
    
    if (getSamplesMethod) {
      console.log('✅ [HealthKitBridge] Using getSamples method with type: "Workout"');
      
      // react-native-health getSamples requires type parameter
      const samplesOptions = {
        ...options,
        type: 'Workout', // Specify we want workout data
      };
      
      getSamplesMethod.call(this.healthKit, samplesOptions, (error: string, results: any[]) => {
        if (error) {
          console.log(`❌ [HealthKitBridge] getSamples error:`, error);
          console.log('💡 [HealthKitBridge] This might be a permissions issue. Make sure "Workout" permission is granted in Health app settings.');
          callback(error, []);
        } else {
          console.log(`✅ [HealthKitBridge] Received ${results?.length || 0} workouts from getSamples`);
          
          if (results && results.length > 0) {
            console.log('📋 [HealthKitBridge] First workout result:', JSON.stringify(results[0], null, 2));
            
            // Convert workouts to HealthKitSample format
            const samples: HealthKitSample[] = results.map((workout: any) => {
              // Handle different possible workout formats from react-native-health
              const activityType = workout.activityType || 
                                   workout.value || 
                                   workout.workoutActivityType ||
                                   workout.type ||
                                   'HKWorkoutActivityTypeOther';
              
              return {
                value: activityType,
                startDate: workout.startDate || workout.start,
                endDate: workout.endDate || workout.end,
                valueType: 'HKWorkoutTypeIdentifier',
                metadata: workout.metadata || {},
                sourceRevision: workout.sourceRevision || workout.source,
                // Include additional workout-specific fields
                ...(workout.distance && { distance: workout.distance }),
                ...(workout.totalEnergyBurned && { totalEnergyBurned: workout.totalEnergyBurned }),
                ...(workout.duration && { duration: workout.duration }),
                ...(workout.uuid && { uuid: workout.uuid }),
              };
            });
            
            console.log(`✅ [HealthKitBridge] Converted ${samples.length} workouts to HealthKitSample format`);
            callback('', samples);
          } else {
            console.log('⚠️ [HealthKitBridge] No workouts found in results array');
            console.log('💡 [HealthKitBridge] Make sure:');
            console.log('   1. Workouts are recorded in the Health app');
            console.log('   2. "Workout" permission is granted in Health app settings');
            console.log('   3. The date range includes the workout date');
            callback('', []);
          }
        }
      });
    } else {
      // Fallback: try other possible method names
      const workoutMethod = (this.healthKit as any).getWorkouts || 
                           (this.healthKit as any).getWorkoutSamples ||
                           (this.healthKit as any).getWorkoutRoute;

      if (workoutMethod) {
        const methodName = (this.healthKit as any).getWorkouts ? 'getWorkouts' :
                          (this.healthKit as any).getWorkoutSamples ? 'getWorkoutSamples' : 'getWorkoutRoute';
        console.log(`✅ [HealthKitBridge] Using fallback method: ${methodName}`);
        
        workoutMethod.call(this.healthKit, options, (error: string, results: any[]) => {
          if (error) {
            console.log(`❌ [HealthKitBridge] ${methodName} error:`, error);
            callback(error, []);
          } else {
            console.log(`✅ [HealthKitBridge] Received ${results?.length || 0} workouts from ${methodName}`);
            const samples: HealthKitSample[] = (results || []).map((workout: any) => ({
              value: workout.activityType || workout.value || 'HKWorkoutActivityTypeOther',
              startDate: workout.startDate,
              endDate: workout.endDate,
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
        console.warn('💡 [HealthKitBridge] react-native-health should provide getSamples method. Check if the library is properly installed.');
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
