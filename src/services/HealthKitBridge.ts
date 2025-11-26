// Manual HealthKit bridge implementation
import { NativeModules, Platform } from 'react-native';
import { 
  HealthKitNoDataError, 
  HealthKitNotInitializedError,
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
  // Advanced sleep sensors (optional - may not be available on all devices)
  getBloodOxygenSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getWristTemperatureSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
  getRespirationRateSamples?: (options: HealthKitDateRange, callback: HealthKitSamplesCallback) => void;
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
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = this.createDateRangeFromDate(DEFAULT_DATE_RANGES.ALL_TIME);

      this.healthKit.getActiveEnergyBurned(options, (error: string, result: HealthKitResult) => {
        if (error) {
          console.log('Error getting calories:', error);
          resolve(0);
        } else {
          resolve(result?.value || 0);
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
    return new Promise((resolve, reject) => {
      // Check if sample data is loaded and should be used instead of real data
      const { sampleDataService } = require('./SampleDataService');
      if (sampleDataService.shouldUseSampleData()) {
        const hrvData = sampleDataService.getHRVSampleData();
        if (hrvData) {
          console.log('📊 Using loaded HRV sample data:', hrvData.value, 'ms');
          resolve(hrvData.value);
          return;
        }
      }

      this.ensureHealthKitAvailable();

      // If not initialized, attempt a best-effort initialization with app defaults
      if (!this.isInitialized) {
        try {
          const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
          this.initialize(HEALTH_PERMISSIONS).then(() => {
            // no-op; we'll proceed with the request regardless of init result
          });
        } catch (e) {
          // Proceed; we'll rely on error parsing below
        }
      }

      const options = this.createDateRange(DEFAULT_DATE_RANGES.DAYS_1);

      this.healthKit!.getHeartRateVariabilitySamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting HRV:', error);
          reject(parseHealthKitError(error, 'HRV'));
        } else {
          const latestHRV = this.getLatestValue(results);
          if (latestHRV > 0) {
            resolve(latestHRV);
          } else {
            reject(new HealthKitNoDataError('HRV'));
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
          console.log(`✅ Retrieved ${results?.length || 0} HRV samples`);
          resolve(results || []);
        }
      });
    });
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

      const options = this.getPreviousMidnightWindow();

      this.healthKit.getSleepSamples(options, (error: string, results: HealthKitSample[]) => {
        if (error) {
          console.log('Error getting detailed sleep data:', error);
          resolve(DEFAULT_SLEEP_ANALYSIS);
        } else {
          const sleepAnalysis = this.parseSleepStages(results || []);
          console.log('🔍 Sleep analysis results:', results);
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

    this.healthKit.getHeartRateVariabilitySamples(options, callback);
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

    // Use heart rate samples and filter for resting periods
    this.healthKit.getHeartRateSamples(options, (error: string, results: HealthKitSample[]) => {
      if (error) {
        callback(error, []);
        return;
      }

      // Filter for resting heart rate (simplified - would need more sophisticated filtering)
      const restingSamples: HealthKitSample[] = results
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

      callback('', restingSamples);
    });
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
