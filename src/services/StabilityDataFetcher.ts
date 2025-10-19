import {
  StabilityData,
  StabilityNightData,
  StabilityConfig,
} from '../types/health';
import { STABILITY_CONFIG, STABILITY_HEALTHKIT_IDENTIFIERS } from '../constants/healthConstants';
import HealthKitService from './HealthKitBridge';

/**
 * Stability Data Fetcher
 * 
 * Collects and processes historical health data for stability calculations:
 * 1. Fetches 30d/90d historical data from HealthKit
 * 2. Filters nights based on quality criteria
 * 3. Detects illness-suspect nights
 * 4. Calculates personal baselines
 * 5. Processes sleep timing and efficiency
 * 6. Handles missing data gracefully
 */
export class StabilityDataFetcher {
  private static readonly config: StabilityConfig = STABILITY_CONFIG;
  private static readonly healthKit = HealthKitService;

  /**
   * Fetch complete stability data for calculations
   */
  static async fetchStabilityData(): Promise<StabilityData> {
    try {
      console.log('🔄 Fetching stability data...');
      
      // For now, return sample data to avoid HealthKit issues
      // TODO: Implement proper HealthKit data fetching when permissions are stable
      console.log('⚠️ Using sample stability data (HealthKit integration pending)');
      
      return this.createSampleStabilityData();
      
    } catch (error) {
      console.error('❌ Error fetching stability data:', error);
      return this.createFallbackStabilityData();
    }
  }

  /**
   * Fetch night-level data for a date range
   */
  private static async fetchNightData(startDate: Date, endDate: Date): Promise<StabilityNightData[]> {
    try {
      // Fetch all required data types in parallel
      const [hrvData, rhrData, sleepData, wristTempData] = await Promise.all([
        this.fetchHRVData(startDate, endDate),
        this.fetchRHRData(startDate, endDate),
        this.fetchSleepData(startDate, endDate),
        this.fetchWristTemperatureData(startDate, endDate),
      ]);

      // Group data by date and create night records
      const nightsMap = new Map<string, Partial<StabilityNightData>>();

      // Process HRV data
      hrvData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.hrv = sample.value;
      });

      // Process RHR data
      rhrData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.rhr = sample.value;
      });

      // Process sleep data
      sleepData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        
        // Calculate sleep metrics
        const sleepMetrics = this.calculateSleepMetrics(sample);
        Object.assign(night, sleepMetrics);
      });

      // Process wrist temperature data
      wristTempData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.wristTemperature = sample.value;
      });

      // Convert to array and fill missing values
      return Array.from(nightsMap.values()).map(night => ({
        date: night.date!,
        hrv: night.hrv || 0,
        rhr: night.rhr || 0,
        sleepEfficiency: night.sleepEfficiency || 0,
        sleepOnset: night.sleepOnset || '00:00:00',
        sleepWake: night.sleepWake || '00:00:00',
        timeInBed: night.timeInBed || 0,
        wristTemperature: night.wristTemperature,
        isIllnessSuspect: false, // Will be calculated later
        weight: 1.0,
      }));
    } catch (error) {
      console.error('Error fetching night data:', error);
      return [];
    }
  }

  /**
   * Fetch HRV data (SDNN) from HealthKit
   */
  private static async fetchHRVData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve, reject) => {
        this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: any[]) => {
          if (error) {
            console.warn('HRV data fetch error:', error);
            resolve([]);
            return;
          }
          
          // Filter for SDNN samples and aggregate by night
          const sdnnSamples = results
            .filter(sample => sample.valueType === 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN')
            .map(sample => ({
              startDate: sample.startDate,
              endDate: sample.endDate,
              value: sample.value,
            }));

          resolve(sdnnSamples);
        });
      });
    } catch (error) {
      console.error('Error fetching HRV data:', error);
      return [];
    }
  }

  /**
   * Fetch Resting Heart Rate data from HealthKit
   */
  private static async fetchRHRData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve, reject) => {
        this.healthKit.getRestingHeartRateSamples(options, (error: string, results: any[]) => {
          if (error) {
            console.warn('RHR data fetch error:', error);
            resolve([]);
            return;
          }
          
          resolve(results.map(sample => ({
            startDate: sample.startDate,
            endDate: sample.endDate,
            value: sample.value,
          })));
        });
      });
    } catch (error) {
      console.error('Error fetching RHR data:', error);
      return [];
    }
  }

  /**
   * Fetch sleep data from HealthKit
   */
  private static async fetchSleepData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve, reject) => {
        this.healthKit.getSleepSamples(options, (error: string, results: any[]) => {
          if (error) {
            console.warn('Sleep data fetch error:', error);
            resolve([]);
            return;
          }
          
          // Filter for Apple Watch sleep data
          const appleWatchSleep = results.filter(sample => 
            sample.sourceName === 'Apple Watch' || 
            sample.sourceName === 'Sleep'
          );

          resolve(appleWatchSleep);
        });
      });
    } catch (error) {
      console.error('Error fetching sleep data:', error);
      return [];
    }
  }

  /**
   * Fetch wrist temperature data from HealthKit
   */
  private static async fetchWristTemperatureData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve, reject) => {
        // Try wrist temperature first, fallback to body temperature
        this.healthKit.getWristTemperatureSamples?.(options, (error: string, results: any[]) => {
          if (error || !results || results.length === 0) {
            // Fallback to body temperature
            this.healthKit.getBodyTemperatureSamples(options, (fallbackError: string, fallbackResults: any[]) => {
              if (fallbackError) {
                console.warn('Temperature data fetch error:', fallbackError);
                resolve([]);
                return;
              }
              resolve(fallbackResults || []);
            });
            return;
          }
          
          resolve(results);
        });
      });
    } catch (error) {
      console.error('Error fetching temperature data:', error);
      return [];
    }
  }

  /**
   * Calculate sleep metrics from HealthKit sleep sample
   */
  private static calculateSleepMetrics(sleepSample: any): Partial<StabilityNightData> {
    try {
      const startTime = new Date(sleepSample.startDate);
      const endTime = new Date(sleepSample.endDate);
      const timeInBed = (endTime.getTime() - startTime.getTime()) / (1000 * 60); // minutes

      // Calculate sleep efficiency (simplified)
      const sleepEfficiency = sleepSample.value === 'HKCategoryValueSleepAnalysisAsleep' ? 
        Math.min(100, (timeInBed / 480) * 100) : 0; // Assume 8 hours ideal sleep

      return {
        sleepEfficiency,
        sleepOnset: this.formatTime(startTime),
        sleepWake: this.formatTime(endTime),
        timeInBed,
      };
    } catch (error) {
      console.error('Error calculating sleep metrics:', error);
      return {
        sleepEfficiency: 0,
        sleepOnset: '00:00:00',
        sleepWake: '00:00:00',
        timeInBed: 0,
      };
    }
  }

  /**
   * Process and filter night data
   */
  private static processNightData(nights: StabilityNightData[]): StabilityNightData[] {
    return nights
      .filter(night => night.timeInBed >= this.config.minTimeInBed)
      .map(night => ({
        ...night,
        isIllnessSuspect: this.detectIllnessNight(night),
        weight: this.calculateNightWeight(night),
      }));
  }

  /**
   * Detect illness-suspect nights
   */
  private static detectIllnessNight(night: StabilityNightData): boolean {
    // Simplified illness detection - would need proper baseline calculation
    const rhrZ = 0; // Would calculate from personal baseline
    const tempZ = night.wristTemperature ? Math.abs(night.wristTemperature) : 0;
    
    return (
      (rhrZ > this.config.illnessRhrZThreshold || tempZ > this.config.illnessTempThreshold) &&
      night.sleepEfficiency < this.config.illnessSeThreshold
    );
  }

  /**
   * Calculate night weight for EWMA
   */
  private static calculateNightWeight(night: StabilityNightData): number {
    return night.isIllnessSuspect ? this.config.illnessNightWeight : 1.0;
  }

  /**
   * Fetch baseline data for personal baselines calculation
   */
  private static async fetchBaselineData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      // Fetch the same data types for baseline calculation
      const [hrvData, rhrData, sleepData] = await Promise.all([
        this.fetchHRVData(startDate, endDate),
        this.fetchRHRData(startDate, endDate),
        this.fetchSleepData(startDate, endDate),
      ]);

      return [...hrvData, ...rhrData, ...sleepData];
    } catch (error) {
      console.error('Error fetching baseline data:', error);
      return [];
    }
  }

  /**
   * Calculate personal baselines (rolling 21d)
   */
  private static calculatePersonalBaselines(baselineData: any[]): StabilityData['personalBaselines'] {
    try {
      // Group data by type and calculate baselines
      const hrvValues = baselineData
        .filter(sample => sample.valueType === 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN')
        .map(sample => sample.value)
        .filter(val => val > 0);

      const rhrValues = baselineData
        .filter(sample => sample.valueType === 'HKQuantityTypeIdentifierRestingHeartRate')
        .map(sample => sample.value)
        .filter(val => val > 0);

      const seValues = baselineData
        .filter(sample => sample.valueType === 'HKCategoryTypeIdentifierSleepAnalysis')
        .map(sample => sample.sleepEfficiency || 0)
        .filter(val => val > 0);

      return {
        hrvMean: this.calculateMean(hrvValues),
        hrvSD: this.calculateStandardDeviation(hrvValues),
        rhrMean: this.calculateMean(rhrValues),
        rhrSD: this.calculateStandardDeviation(rhrValues),
        seMean: this.calculateMean(seValues),
        seSD: this.calculateStandardDeviation(seValues),
        lastUpdated: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error calculating personal baselines:', error);
      return {
        hrvMean: 0,
        hrvSD: 0,
        rhrMean: 0,
        rhrSD: 0,
        seMean: 0,
        seSD: 0,
        lastUpdated: new Date().toISOString(),
      };
    }
  }

  /**
   * Calculate window statistics
   */
  private static calculateWindowStats(nights: StabilityNightData[], windowDays: number): any {
    const validNights = nights.length;
    const missingNights = windowDays - validNights;

    return {
      windowDays,
      validNights,
      missingNights,
      // Additional stats would be calculated by HealthStabilityService
    };
  }

  /**
   * Assess data quality
   */
  private static assessDataQuality(nights: StabilityNightData[]): StabilityData['dataQuality'] {
    const totalNights = 30; // Expected nights in 30d window
    const validNights = nights.length;
    const dataAvailability = validNights / totalNights;

    const getQualityLevel = (availability: number): 'excellent' | 'good' | 'fair' | 'poor' => {
      if (availability >= this.config.dataQualityThresholds.excellent) return 'excellent';
      if (availability >= this.config.dataQualityThresholds.good) return 'good';
      if (availability >= this.config.dataQualityThresholds.fair) return 'fair';
      return 'poor';
    };

    return {
      hrvDataQuality: getQualityLevel(dataAvailability),
      sleepDataQuality: getQualityLevel(dataAvailability),
      rhrDataQuality: getQualityLevel(dataAvailability),
    };
  }

  /**
   * Detect sparse HRV data
   */
  private static detectSparseHRV(nights: StabilityNightData[]): boolean {
    const nightsWithHRV = nights.filter(night => night.hrv > 0).length;
    const nightsWithSleep = nights.filter(night => night.timeInBed > 0).length;
    
    return nightsWithHRV < 3 && nightsWithSleep >= 10;
  }

  /**
   * Utility functions
   */
  private static formatDate(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toISOString().split('T')[0];
  }

  private static formatTime(date: Date): string {
    return date.toTimeString().split(' ')[0];
  }

  private static calculateMean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  private static calculateStandardDeviation(values: number[]): number {
    if (values.length === 0) return 0;
    const mean = this.calculateMean(values);
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  /**
   * Create sample stability data for testing/demo purposes
   */
  private static createSampleStabilityData(): StabilityData {
    const now = new Date();
    const sampleNights30d: StabilityNightData[] = [];
    const sampleNights90d: StabilityNightData[] = [];

    // Generate 30 days of sample data
    for (let i = 0; i < 30; i++) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = date.toISOString().split('T')[0];
      
      // Generate realistic sample data with some variability
      const baseHRV = 45 + Math.random() * 20; // 45-65 ms
      const baseRHR = 55 + Math.random() * 10; // 55-65 bpm
      const baseSE = 85 + Math.random() * 10; // 85-95%
      
      const night: StabilityNightData = {
        date: dateStr,
        hrv: Math.round(baseHRV),
        rhr: Math.round(baseRHR),
        sleepEfficiency: Math.round(baseSE),
        sleepOnset: '23:30:00',
        sleepWake: '07:00:00',
        timeInBed: 450, // 7.5 hours
        wristTemperature: Math.random() * 0.5 - 0.25, // Small temp variation
        isIllnessSuspect: Math.random() < 0.1, // 10% chance of illness
        weight: 1.0,
      };
      
      sampleNights30d.push(night);
      if (i < 90) {
        sampleNights90d.push(night);
      }
    }

    return {
      nights30d: sampleNights30d,
      nights90d: sampleNights90d,
      personalBaselines: {
        hrvMean: 55,
        hrvSD: 8,
        rhrMean: 60,
        rhrSD: 5,
        seMean: 90,
        seSD: 5,
        lastUpdated: now.toISOString(),
      },
      windowStats30d: {
        windowDays: 30,
        validNights: 30,
        missingNights: 0,
        hrvMedian: 55,
        hrvMAD: 5,
        hrvSD: 7.4,
        rhrMedian: 60,
        rhrMAD: 3,
        rhrSD: 4.4,
        seMedian: 90,
        seMAD: 3,
        seSD: 4.4,
        sleepTimingVariability: 15,
        weeklyHrvSD: 3,
        weeklyRhrSD: 2,
        weekToWeekSwing: 2.5,
        outOfRangeNights: 3,
        multiSignalDisruptions: 1,
        orr30: 0.1,
        msd30: 0.03,
      },
      windowStats90d: {
        windowDays: 90,
        validNights: 90,
        missingNights: 0,
        hrvMedian: 55,
        hrvMAD: 5,
        hrvSD: 7.4,
        rhrMedian: 60,
        rhrMAD: 3,
        rhrSD: 4.4,
        seMedian: 90,
        seMAD: 3,
        seSD: 4.4,
        sleepTimingVariability: 15,
        weeklyHrvSD: 3,
        weeklyRhrSD: 2,
        weekToWeekSwing: 2.5,
        outOfRangeNights: 9,
        multiSignalDisruptions: 3,
        orr30: 0.1,
        msd30: 0.03,
      },
      hasSparseHRV: false,
      illnessNightsCount: 3,
      totalNightsAnalyzed: 30,
      dataQuality: {
        hrvDataQuality: 'excellent',
        sleepDataQuality: 'excellent',
        rhrDataQuality: 'excellent',
      },
    };
  }

  /**
   * Create fallback data for error cases
   */
  private static createFallbackStabilityData(): StabilityData {
    return {
      nights30d: [],
      nights90d: [],
      personalBaselines: {
        hrvMean: 0,
        hrvSD: 0,
        rhrMean: 0,
        rhrSD: 0,
        seMean: 0,
        seSD: 0,
        lastUpdated: new Date().toISOString(),
      },
      windowStats30d: {
        windowDays: 30,
        validNights: 0,
        missingNights: 30,
        hrvMedian: 0,
        hrvMAD: 0,
        hrvSD: 0,
        rhrMedian: 0,
        rhrMAD: 0,
        rhrSD: 0,
        seMedian: 0,
        seMAD: 0,
        seSD: 0,
        sleepTimingVariability: 0,
        weeklyHrvSD: 0,
        weeklyRhrSD: 0,
        weekToWeekSwing: 0,
        outOfRangeNights: 0,
        multiSignalDisruptions: 0,
        orr30: 0,
        msd30: 0,
      },
      windowStats90d: {
        windowDays: 90,
        validNights: 0,
        missingNights: 90,
        hrvMedian: 0,
        hrvMAD: 0,
        hrvSD: 0,
        rhrMedian: 0,
        rhrMAD: 0,
        rhrSD: 0,
        seMedian: 0,
        seMAD: 0,
        seSD: 0,
        sleepTimingVariability: 0,
        weeklyHrvSD: 0,
        weeklyRhrSD: 0,
        weekToWeekSwing: 0,
        outOfRangeNights: 0,
        multiSignalDisruptions: 0,
        orr30: 0,
        msd30: 0,
      },
      hasSparseHRV: false,
      illnessNightsCount: 0,
      totalNightsAnalyzed: 0,
      dataQuality: {
        hrvDataQuality: 'poor',
        sleepDataQuality: 'poor',
        rhrDataQuality: 'poor',
      },
    };
  }
}
