import {
  StabilityData,
  StabilityNightData,
  StabilityConfig,
} from '../types/health';
import { STABILITY_CONFIG, STABILITY_HEALTHKIT_IDENTIFIERS } from '../constants/healthConstants';
import HealthKitService from './HealthKitBridge';
import { calculateSleepEfficiency } from '../utils/SleepEfficiencyCalculator';
import { groupSleepSamplesIntoNights } from '../utils/SleepNightGrouper';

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
      
      // Always try to fetch real data first - same approach as stress score
      // Only use sample data if explicitly requested via SampleDataService
      try {
      
        // Fetch real data from HealthKit - same approach as stress score
        const endDate = new Date();
        const startDate30d = new Date();
        startDate30d.setDate(startDate30d.getDate() - 30);
        const startDate90d = new Date();
        startDate90d.setDate(startDate90d.getDate() - 90);
        
        const [nights30d, nights90d] = await Promise.all([
          this.fetchNightData(startDate30d, endDate),
          this.fetchNightData(startDate90d, endDate),
        ]);
        
        // Diagnostic logging - before filtering
        console.log(`[StabilityDataFetcher] 🔍 Raw nights fetched (30d): ${nights30d.length}`);
        nights30d.slice(0, 10).forEach((n, i) => {
          console.log(`[StabilityDataFetcher]   Night ${i+1} (${n.date}): timeInBed=${n.timeInBed}min, hrv=${n.hrv}, rhr=${n.rhr}`);
        });
        
        // Process and filter night data
        const processedNights30d = this.processNightData(nights30d);
        const processedNights90d = this.processNightData(nights90d);
        
        // Diagnostic logging - after filtering
        console.log(`[StabilityDataFetcher] ✅ Valid nights (timeInBed >= 180min): ${processedNights30d.length} of ${nights30d.length}`);
        
        // Calculate baselines (rolling 21d from 30d window)
        const baselineStartDate = new Date();
        baselineStartDate.setDate(baselineStartDate.getDate() - 21);
        const baselineData = await this.fetchBaselineData(baselineStartDate, endDate);
        const personalBaselines = this.calculatePersonalBaselines(baselineData);
        
        // Calculate window statistics (will be fully calculated by HealthStabilityService)
        const windowStats30d = this.calculateWindowStats(processedNights30d, 30);
        const windowStats90d = this.calculateWindowStats(processedNights90d, 90);
        
        // Assess data quality
        const dataQuality = this.assessDataQuality(processedNights30d);
        const hasSparseHRV = this.detectSparseHRV(processedNights30d);
        const illnessNightsCount = processedNights30d.filter(night => night.isIllnessSuspect).length;
        
        const stabilityData: StabilityData = {
          nights30d: processedNights30d,
          nights90d: processedNights90d,
          personalBaselines,
          windowStats30d: windowStats30d as any,
          windowStats90d: windowStats90d as any,
          hasSparseHRV,
          illnessNightsCount,
          totalNightsAnalyzed: processedNights30d.length,
          dataQuality,
        };
        
        
        return stabilityData;
      } catch (realDataError) {
        // Fallback to sample data if available
        const { sampleDataService } = require('./SampleDataService');
        if (sampleDataService.shouldUseStabilitySampleData()) {
          return this.createSampleStabilityData();
        }
        throw realDataError;
      }
    } catch (error) {
      return this.createFallbackStabilityData();
    }
  }

  /**
   * Fetch night-level data for a date range
   */
  private static async fetchNightData(startDate: Date, endDate: Date): Promise<StabilityNightData[]> {
    try {
      // Calculate target days based on date range (with buffer for missing days)
      const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      const targetDays = daysDiff + 5; // Buffer for quality filtering
      
      // Fetch all required data types in parallel
      const [hrvData, rhrData, sleepData, wristTempData, rrData, stepData] = await Promise.all([
        this.fetchHRVData(startDate, endDate),
        this.fetchRHRData(startDate, endDate),
        this.fetchSleepData(startDate, endDate, targetDays),
        this.fetchWristTemperatureData(startDate, endDate),
        this.fetchRespiratoryRateData(startDate, endDate),
        this.fetchStepData(startDate, endDate),
      ]);

      // Diagnostic logging for sleep data
      console.log(`[StabilityDataFetcher] 🛏️ Sleep samples fetched: ${sleepData.length}`);
      if (sleepData.length > 0) {
        const sources = [...new Set(sleepData.map((s: any) => s.sourceName))];
        console.log(`[StabilityDataFetcher] 🛏️ Sleep sources: ${sources.join(', ')}`);
        
        // Show date distribution of sleep samples (using local date)
        const dateDistribution = sleepData.reduce((acc: any, s: any) => {
          const d = new Date(s.startDate);
          const date = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
          acc[date] = (acc[date] || 0) + 1;
          return acc;
        }, {});
        console.log(`[StabilityDataFetcher] 🛏️ Sleep sample dates: ${Object.keys(dateDistribution).length} unique days`);
        console.log(`[StabilityDataFetcher] 🛏️ Date breakdown: ${JSON.stringify(dateDistribution)}`);
      }

      // Group data by date and create night records
      // IMPORTANT: Process sleep data FIRST to establish night periods, then align HRV/RHR to those nights
      const nightsMap = new Map<string, Partial<StabilityNightData>>();

      // Helper function to check if a timestamp falls within a sleep period
      const isInSleepPeriod = (sampleTime: Date | string, sleepStart: Date | string, sleepEnd: Date | string): boolean => {
        const sample = typeof sampleTime === 'string' ? new Date(sampleTime) : sampleTime;
        const start = typeof sleepStart === 'string' ? new Date(sleepStart) : sleepStart;
        const end = typeof sleepEnd === 'string' ? new Date(sleepEnd) : sleepEnd;
        return sample >= start && sample <= end;
      };

      // Store sleep periods with actual timestamps for accurate HRV matching
      const sleepPeriods: Array<{ date: string; sleepStart: Date; sleepEnd: Date }> = [];
      
      // Group sleep samples into nights using centralized grouping logic
      const sleepByNight = groupSleepSamplesIntoNights(sleepData);
      console.log(`[StabilityDataFetcher] 🛏️ Nights with sleep data: ${sleepByNight.size}`);
      
      // Process sleep data FIRST to establish night records with sleep periods
      
      // Calculate sleep efficiency for each night by aggregating all sleep samples
      sleepByNight.forEach((nightGroup, date) => {
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        
        // Calculate sleep metrics by aggregating all sleep samples for this night
        const sleepMetrics = this.calculateSleepMetricsFromSamples(nightGroup.samples);
        Object.assign(night, sleepMetrics);
        
        // Store actual sleep timestamps for matching HRV samples
        sleepPeriods.push({ 
          date, 
          sleepStart: nightGroup.sleepStart, 
          sleepEnd: nightGroup.sleepEnd 
        });
      });
      

      // Process HRV data - align samples with sleep nights based on actual sleep period timestamps
      const hrvByNight = new Map<string, number[]>();
      
      hrvData.forEach(sample => {
        const sampleTime = new Date(sample.startDate);
        let matched = false;
        
        // Try to match HRV sample to a sleep night based on actual sleep period timestamps
        for (const sleepPeriod of sleepPeriods) {
          if (isInSleepPeriod(sampleTime, sleepPeriod.sleepStart, sleepPeriod.sleepEnd)) {
            if (!hrvByNight.has(sleepPeriod.date)) {
              hrvByNight.set(sleepPeriod.date, []);
            }
            hrvByNight.get(sleepPeriod.date)!.push(sample.value);
            matched = true;
            break;
          }
        }
        
        // Fallback: if no sleep match found, use calendar date (for HRV samples outside sleep)
        if (!matched) {
        const date = this.formatDate(sample.startDate);
          if (!hrvByNight.has(date)) {
            hrvByNight.set(date, []);
        }
          hrvByNight.get(date)!.push(sample.value);
        }
      });
      
      
      // Assign HRV medians to night records
      let hrvNightsCount = 0;
      hrvByNight.forEach((values, date) => {
        // Ensure night record exists (create if it doesn't, for nights with HRV but no sleep)
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        
        // Calculate median HRV for the night
        const sortedValues = values.filter(v => v > 0).sort((a, b) => a - b);
        if (sortedValues.length > 0) {
          const medianIndex = Math.floor(sortedValues.length / 2);
          night.hrv = sortedValues.length % 2 === 0
            ? (sortedValues[medianIndex - 1] + sortedValues[medianIndex]) / 2
            : sortedValues[medianIndex];
          hrvNightsCount++;
          if (hrvNightsCount <= 5) { // Log first 5 nights
          }
        } else {
          if (!night.hrv) {
          night.hrv = 0;
          }
        }
      });
      

      // Process RHR data - align with sleep nights using actual sleep periods
      rhrData.forEach(sample => {
        const sampleTime = new Date(sample.startDate);
        let matched = false;
        
        // Try to match RHR sample to a sleep night using actual sleep period timestamps
        for (const sleepPeriod of sleepPeriods) {
          if (isInSleepPeriod(sampleTime, sleepPeriod.sleepStart, sleepPeriod.sleepEnd)) {
            const night = nightsMap.get(sleepPeriod.date);
            if (night) {
        night.rhr = sample.value;
              matched = true;
              break;
            }
          }
        }
        
        // Fallback: use calendar date
        if (!matched) {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
          night.rhr = sample.value;
        }
      });

      // Process wrist temperature data
      console.log(`📊 [StabilityDataFetcher] Wrist temp samples fetched: ${wristTempData.length}`);
      wristTempData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.wristTemperature = sample.value;
      });

      // Process respiratory rate data
      console.log(`📊 [StabilityDataFetcher] Respiratory rate samples fetched: ${rrData.length}`);
      rrData.forEach(sample => {
        const date = this.formatDate(sample.startDate);
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.respiratoryRate = sample.value;
      });

      // Calculate sedentary hours from step samples (now returns hourly arrays)
      console.log(`📊 [StabilityDataFetcher] Step samples fetched: ${stepData.length}`);
      const sedentaryByDay = this.calculateSedentaryHoursPerDay(stepData);
      console.log(`📊 [StabilityDataFetcher] Sedentary hours calculated for ${sedentaryByDay.size} days`);

      sedentaryByDay.forEach((sedentaryData, date) => {
        if (!nightsMap.has(date)) {
          nightsMap.set(date, { date });
        }
        const night = nightsMap.get(date)!;
        night.sedentaryHourly = sedentaryData.hourly;  // Array[16] for partial-day comparison
        night.sedentaryHours = sedentaryData.total;     // Sum for backwards compatibility
      });

      // Convert to array and fill missing values
      const nights = Array.from(nightsMap.values()).map(night => ({
        date: night.date!,
        hrv: night.hrv || 0,
        rhr: night.rhr || 0,
        sleepEfficiency: night.sleepEfficiency || 0,
        sleepOnset: night.sleepOnset || '00:00:00',
        sleepWake: night.sleepWake || '00:00:00',
        timeInBed: night.timeInBed || 0,
        wristTemperature: night.wristTemperature,
        respiratoryRate: night.respiratoryRate,
        sedentaryHours: night.sedentaryHours,
        sedentaryHourly: night.sedentaryHourly,  // Array[16] for partial-day comparison
        isIllnessSuspect: false, // Will be calculated later
        weight: 1.0,
      }));
      
      const nightsWithHRV = nights.filter(n => n.hrv > 0).length;
      if (nightsWithHRV > 0) {
        const hrvValues = nights.filter(n => n.hrv > 0).map(n => n.hrv);
      }
      
      return nights;
    } catch (error) {
      console.error('Error fetching night data:', error);
      return [];
    }
  }

  /**
   * Fetch HRV data (SDNN) from HealthKit
   * Uses the same method as stress score (getHeartRateVariabilitySamples) with proper initialization
   */
  private static async fetchHRVData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      
      // Ensure HealthKit is initialized - same as getHeartRateVariability()
      // Initialize will check internally if already initialized, so safe to call
      const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
      await this.healthKit.initialize(HEALTH_PERMISSIONS);
      // Small delay to ensure permission dialog has time to appear if needed
      await new Promise<void>(resolve => setTimeout(resolve, 500));
      
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 5000, // Increased for 90+ day windows
      };

      return new Promise((resolve) => {
        // Use getHeartRateVariabilitySamples - same method as stress score
        this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: any[]) => {
          if (error) {
            resolve([]);
            return;
          }
          
          if (!results || results.length === 0) {
            resolve([]);
            return;
          }
          
          
          // Convert HRV values from seconds to milliseconds if needed (same as getHeartRateVariability)
          const convertedSamples = results.map(sample => {
            const rawValue = typeof sample.value === 'number' ? sample.value : parseFloat(sample.value) || 0;
            // Convert from seconds to milliseconds if needed (same logic as convertHRVToMilliseconds)
            const convertedValue = rawValue > 0 && rawValue < 1 ? rawValue * 1000 : rawValue;
            return {
              startDate: sample.startDate,
              endDate: sample.endDate,
              value: convertedValue, // Now in milliseconds
              valueType: 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
            };
          });
          
          if (convertedSamples.length > 0) {
            const values = convertedSamples.map(s => s.value).filter(v => v > 0);
            if (values.length > 0) {
            }
          }
          
          resolve(convertedSamples);
        });
      });
    } catch (error) {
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
        limit: 5000, // Increased for 90+ day windows
      };

      return new Promise((resolve, reject) => {
        this.healthKit.getRestingHeartRateSamples(options, (error: string, results: any[]) => {
          if (error) {
            resolve([]);
            return;
          }
          
          if (!results || results.length === 0) {
            resolve([]);
            return;
          }
          
          const taggedSamples = results.map(sample => ({
            startDate: sample.startDate,
            endDate: sample.endDate,
            value: sample.value,
            valueType: 'HKQuantityTypeIdentifierRestingHeartRate', // Tag for baseline calculation
          }));
          
          const validValues = taggedSamples.filter(s => s.value > 0);
          if (validValues.length > 0) {
            const values = validValues.map(s => s.value);
          }
          
          resolve(taggedSamples);
        });
      });
    } catch (error) {
      console.error('Error fetching RHR data:', error);
      return [];
    }
  }

  /**
   * Fetch sleep data from HealthKit with smart pagination
   * Fetches until we have targetDays unique days of valid sleep data
   */
  private static async fetchSleepData(startDate: Date, endDate: Date, targetDays: number = 35): Promise<any[]> {
    const TARGET_UNIQUE_DAYS = targetDays;
    const BATCH_SIZE = 1000; // Increased batch size
    const MAX_BATCHES = Math.max(15, Math.ceil(targetDays / 20)); // More batches for larger windows
    
    // Calculate effective start date based on target days (with buffer)
    // Go back further to ensure we capture all historical data
    const effectiveStartDate = new Date();
    effectiveStartDate.setDate(effectiveStartDate.getDate() - Math.max(365, targetDays * 2)); // Go back up to 1 year
    
    console.log(`[StabilityDataFetcher] 🛏️ Fetching sleep data: target=${targetDays} days, maxBatches=${MAX_BATCHES}, lookback=${Math.max(365, targetDays * 2)} days`);
    
    let allSamples: any[] = [];
    let uniqueDays = new Set<string>();
    let currentEndDate = new Date(endDate);
    let batchCount = 0;
    
    try {
      while (uniqueDays.size < TARGET_UNIQUE_DAYS && batchCount < MAX_BATCHES) {
        const options = {
          startDate: effectiveStartDate.toISOString(),
          endDate: currentEndDate.toISOString(),
          limit: BATCH_SIZE,
        };
        
        const rawBatch = await this.fetchSleepBatch(options);
        if (rawBatch.length === 0) break;
        
        // Find oldest sample BEFORE filtering (for correct pagination)
        const oldestSample = rawBatch.reduce((oldest, s) => 
          new Date(s.startDate) < new Date(oldest.startDate) ? s : oldest
        );
        
        // Filter by valid sources and add valueType
        const validBatch = rawBatch
          .filter(sample => {
            const source = sample.sourceName || '';
            return source === 'Apple Watch' || source === 'Sleep' || source === 'Health' ||
                   source.includes('Watch') || source.toLowerCase().includes('sleep');
          })
          .map(sample => ({
            ...sample,
            valueType: 'HKCategoryTypeIdentifierSleepAnalysis',
          }));
        
        // Add filtered samples and count filtered unique days
        validBatch.forEach(sample => {
          allSamples.push(sample);
          const d = new Date(sample.startDate);
          const dateKey = `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getDate().toString().padStart(2,'0')}`;
          uniqueDays.add(dateKey);
        });
        
        // Move end date for pagination (use raw oldest, not filtered)
        currentEndDate = new Date(new Date(oldestSample.startDate).getTime() - 1);
        batchCount++;
        
        // Log all unique sources in this batch for debugging
        const batchSources = [...new Set(rawBatch.map((s: any) => s.sourceName || 'Unknown'))];
        console.log(`[StabilityDataFetcher] 🛏️ Batch ${batchCount}: ${rawBatch.length} raw, ${validBatch.length} valid, ${uniqueDays.size} unique days, sources: ${batchSources.join(', ')}`);
        
        // Only stop if we got significantly fewer samples AND have enough data
        if (rawBatch.length < BATCH_SIZE / 2 && uniqueDays.size >= TARGET_UNIQUE_DAYS) break;
      }
      
      console.log(`[StabilityDataFetcher] 🛏️ Total: ${allSamples.length} samples, ${uniqueDays.size} unique days`);
      return allSamples;
    } catch (error) {
      console.error('Error fetching sleep data:', error);
      return [];
    }
  }

  /**
   * Fetch a single batch of sleep samples
   */
  private static fetchSleepBatch(options: any): Promise<any[]> {
    return new Promise((resolve) => {
      this.healthKit.getSleepSamples(options, (error: string, results: any[]) => {
        if (error || !results) {
          resolve([]);
          return;
        }
        resolve(results);
      });
    });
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
   * Fetch respiratory rate data from HealthKit
   */
  private static async fetchRespiratoryRateData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve) => {
        if (!this.healthKit.getRespiratoryRateSamples) {
          console.log('[StabilityDataFetcher] ❌ getRespiratoryRateSamples method not available');
          resolve([]);
          return;
        }
        
        console.log('[StabilityDataFetcher] 🔍 Calling getRespiratoryRateSamples with:', JSON.stringify(options));
        this.healthKit.getRespiratoryRateSamples(options, (error: string, results: any[]) => {
          if (error) {
            console.log('[StabilityDataFetcher] ❌ Respiratory rate error:', error);
            resolve([]);
            return;
          }
          if (!results || results.length === 0) {
            console.log('[StabilityDataFetcher] ⚠️ Respiratory rate: no results');
            resolve([]);
            return;
          }
          console.log(`[StabilityDataFetcher] ✅ Respiratory rate: ${results.length} samples`);
          resolve(results);
        });
      });
    } catch (error) {
      console.error('Error fetching respiratory rate data:', error);
      return [];
    }
  }

  /**
   * Fetch step samples from HealthKit for sedentary hours calculation
   */
  private static async fetchStepData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      return await this.healthKit.getStepSamples(startDate, endDate);
    } catch (error) {
      console.error('Error fetching step data:', error);
      return [];
    }
  }

  /**
   * Calculate sedentary hours per day from raw step samples.
   * Sedentary hour = waking hour (6 AM - 10 PM) with < 250 steps.
   * Uses LOCAL time for date/hour calculations.
   */
  /**
   * Calculate sedentary hours per day from raw step samples.
   * Returns hourly breakdown array (16 values for hours 6-22) per day.
   * 1 = sedentary (< 250 steps), 0 = active
   */
  private static calculateSedentaryHoursPerDay(stepSamples: any[]): Map<string, { hourly: number[]; total: number }> {
    const SEDENTARY_THRESHOLD = 250;
    const WAKING_START_HOUR = 6;  // 6 AM local
    const WAKING_END_HOUR = 22;   // 10 PM local
    
    // Helper to get local date string (YYYY-MM-DD)
    const getLocalDateKey = (date: Date): string => {
      const year = date.getFullYear();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const day = date.getDate().toString().padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    // Step 1: Get all unique dates from samples (LOCAL time)
    // Note: HealthKit returns 'start'/'end' and 'quantity', not 'startDate'/'value'
    const dates = new Set<string>();
    stepSamples.forEach(sample => {
      const dateStr = sample.start || sample.startDate; // Handle both formats
      if (dateStr) {
        dates.add(getLocalDateKey(new Date(dateStr)));
      }
    });
    
    // Diagnostic: log unique dates found in step samples
    console.log(`[StabilityDataFetcher] 🚶 Step sample dates: ${dates.size} unique days`);
    if (stepSamples.length > 0) {
      console.log(`[StabilityDataFetcher] 🚶 First sample:`, JSON.stringify(stepSamples[0]));
      const sortedDates = Array.from(dates).sort();
      console.log(`[StabilityDataFetcher] 🚶 Date range: ${sortedDates[0]} to ${sortedDates[sortedDates.length - 1]}`);
    }
    
    // Step 2: Initialize all waking hours to 0 for each date
    const hourlySteps = new Map<string, number>();
    dates.forEach(date => {
      for (let hour = WAKING_START_HOUR; hour < WAKING_END_HOUR; hour++) {
        const hourKey = `${date}-${hour.toString().padStart(2, '0')}`;
        hourlySteps.set(hourKey, 0);
      }
    });
    
    // Step 3: Add steps from samples (LOCAL time, assign to start hour)
    // Note: HealthKit returns 'start' and 'quantity', not 'startDate' and 'value'
    stepSamples.forEach(sample => {
      const dateStr = sample.start || sample.startDate;
      if (!dateStr) return;
      
      const start = new Date(dateStr);
      const dateKey = getLocalDateKey(start);
      const hour = start.getHours(); // Local hour
      
      // Only count waking hours
      if (hour >= WAKING_START_HOUR && hour < WAKING_END_HOUR) {
        const hourKey = `${dateKey}-${hour.toString().padStart(2, '0')}`;
        const stepCount = sample.quantity ?? sample.value ?? 0;
        hourlySteps.set(hourKey, (hourlySteps.get(hourKey) || 0) + stepCount);
      }
    });
    
    // Step 4: Build hourly sedentary arrays per day
    // Array of 16 values (hours 6-21), 1 = sedentary, 0 = active
    const dailySedentary = new Map<string, { hourly: number[]; total: number }>();
    
    dates.forEach(date => {
      const hourlyFlags: number[] = [];
      for (let hour = WAKING_START_HOUR; hour < WAKING_END_HOUR; hour++) {
        const hourKey = `${date}-${hour.toString().padStart(2, '0')}`;
        const steps = hourlySteps.get(hourKey) || 0;
        hourlyFlags.push(steps < SEDENTARY_THRESHOLD ? 1 : 0);
      }
      const total = hourlyFlags.reduce((a, b) => a + b, 0);
      dailySedentary.set(date, { hourly: hourlyFlags, total });
    });
    
    // Initialize dates with empty arrays (fully active days - shouldn't happen but safety)
    dates.forEach(date => {
      if (!dailySedentary.has(date)) {
        dailySedentary.set(date, { hourly: new Array(16).fill(0), total: 0 });
      }
    });
    
    return dailySedentary;
  }

  /**
   * Calculate sleep metrics from aggregated HealthKit sleep samples for a night
   * Uses centralized sleep efficiency calculation for consistency
   */
  private static calculateSleepMetricsFromSamples(sleepSamples: any[]): Partial<StabilityNightData> {
    try {
      const result = calculateSleepEfficiency(sleepSamples);
      
      return {
        sleepEfficiency: result.efficiency,
        sleepOnset: result.sleepOnset,
        sleepWake: result.sleepWake,
        timeInBed: result.timeInBed,
      };
    } catch (error) {
      console.error('Error calculating sleep metrics from samples:', error);
      return {
        sleepEfficiency: 0,
        sleepOnset: '00:00:00',
        sleepWake: '00:00:00',
        timeInBed: 0,
      };
    }
  }

  /**
   * Calculate sleep metrics from HealthKit sleep sample (legacy - kept for backward compatibility)
   * @deprecated Use calculateSleepMetricsFromSamples instead for proper aggregation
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
   * Note: For baseline, we want ALL sleep data (not just Apple Watch) to get better baseline
   */
  private static async fetchBaselineData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      
      // Fetch HRV and RHR data
      const [hrvData, rhrData] = await Promise.all([
        this.fetchHRVData(startDate, endDate),
        this.fetchRHRData(startDate, endDate),
      ]);

      // Fetch ALL sleep data for baseline (don't filter by source - we need all data for baseline)
      const sleepData = await this.fetchBaselineSleepData(startDate, endDate);
      
      const allBaselineData = [...hrvData, ...rhrData, ...sleepData];
      
      // Log sample breakdown by type with detailed breakdown
      const hrvCount = allBaselineData.filter(s => s.valueType === 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN').length;
      const rhrCount = allBaselineData.filter(s => s.valueType === 'HKQuantityTypeIdentifierRestingHeartRate').length;
      const sleepCount = allBaselineData.filter(s => s.valueType === 'HKCategoryTypeIdentifierSleepAnalysis').length;
      
      // Debug: Check why sleep samples might not be counted
      const allValueTypes = [...new Set(allBaselineData.map(s => s.valueType).filter(Boolean))];
      
      return allBaselineData;
    } catch (error) {
      console.error('Error fetching baseline data:', error);
      return [];
    }
  }

  /**
   * Fetch ALL sleep data for baseline calculation (no source filtering)
   */
  private static async fetchBaselineSleepData(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };

      return new Promise((resolve, reject) => {
        this.healthKit.getSleepSamples(options, (error: string, results: any[]) => {
          
          if (error) {
            resolve([]);
            return;
          }
          
          if (!results || results.length === 0) {
            resolve([]);
            return;
          }
          
          
          // Log sample breakdown by source
          const sourceBreakdown = results.reduce((acc: any, sample: any) => {
            const source = sample.sourceName || 'Unknown';
            acc[source] = (acc[source] || 0) + 1;
            return acc;
          }, {});
          
          // Include ALL sleep samples for baseline (no source filtering)
          const allSleepSamples = results.map(sample => ({
            ...sample,
            valueType: 'HKCategoryTypeIdentifierSleepAnalysis', // Tag for baseline calculation
          }));

          resolve(allSleepSamples);
        });
      });
    } catch (error) {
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

      // Calculate sleep efficiency by aggregating sleep stages per night
      const sleepSamples = baselineData.filter(sample => sample.valueType === 'HKCategoryTypeIdentifierSleepAnalysis');
      
      // Group sleep samples by date (night)
      const sleepByNight = new Map<string, any[]>();
      sleepSamples.forEach(sample => {
        if (sample.startDate) {
          const date = this.formatDate(sample.startDate);
          if (!sleepByNight.has(date)) {
            sleepByNight.set(date, []);
          }
          sleepByNight.get(date)!.push(sample);
        }
      });
      
      
      // Calculate sleep efficiency for each night by aggregating sleep stages
      const seValues: number[] = [];
      sleepByNight.forEach((samples, date) => {
        // Filter and validate samples
        const validSamples = samples.filter((s: any) => s.startDate && s.endDate);
        if (validSamples.length === 0) return;
        
        // Find earliest start time and latest end time across all samples
        const startTimes = validSamples.map((s: any) => new Date(s.startDate).getTime());
        const endTimes = validSamples.map((s: any) => new Date(s.endDate).getTime());
        const earliestStart = new Date(Math.min(...startTimes));
        const latestEnd = new Date(Math.max(...endTimes));
        const timeInBedHours = (latestEnd.getTime() - earliestStart.getTime()) / (1000 * 60 * 60);
        
        // Debug logging for first night
        if (seValues.length === 0 && validSamples.length > 0) {
          const sampleBreakdown = validSamples.slice(0, 5).map((s: any) => ({
            value: s.value,
            start: new Date(s.startDate).toISOString(),
            end: new Date(s.endDate).toISOString(),
            duration: ((new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / (1000 * 60 * 60)).toFixed(2) + 'h',
          }));
        }
        
        let coreSleep = 0;
        let asleepSleep = 0;
        let deepSleep = 0;
        let remSleep = 0;
        
        // Aggregate sleep stages for this night
        validSamples.forEach((sample: any) => {
          const start = new Date(sample.startDate);
          const end = new Date(sample.endDate);
          const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60); // hours
          
          const value = String(sample.value || '').toUpperCase();
          
          // Aggregate sleep stages (same logic as parseSleepStages)
          switch (value) {
            case 'ASLEEP':
              asleepSleep += durationHours;
              break;
            case 'CORE':
              coreSleep += durationHours;
              break;
            case 'DEEP':
              deepSleep += durationHours;
              break;
            case 'REM':
              remSleep += durationHours;
              break;
            // INBED and AWAKE don't count as sleep, but are included in timeInBed span
          }
        });
        
        // Calculate total sleep time (sum of all sleep stages)
        const totalSleep = coreSleep + asleepSleep + deepSleep + remSleep;
        
        // Debug: Log sleep stage breakdown for first night
        if (seValues.length === 0) {
        }
        
        // Calculate sleep efficiency: (total sleep / time in bed) * 100
        // Cap at 100% (can't be more efficient than 100%)
        if (timeInBedHours > 0 && totalSleep > 0) {
          const efficiency = Math.min(100, (totalSleep / timeInBedHours) * 100);
          seValues.push(efficiency);
        }
      });
      
      // Filter out invalid efficiency values (> 100% or <= 0%)
      const validSeValues = seValues.filter(val => val > 0 && val <= 100);
      

      const baselineResult = {
        hrvMean: this.calculateMean(hrvValues),
        hrvSD: this.calculateStandardDeviation(hrvValues),
        rhrMean: this.calculateMean(rhrValues),
        rhrSD: this.calculateStandardDeviation(rhrValues),
        seMean: validSeValues.length > 0 ? this.calculateMean(validSeValues) : 0,
        seSD: validSeValues.length > 0 ? this.calculateStandardDeviation(validSeValues) : 0,
        lastUpdated: new Date().toISOString(),
      };
      
      
      return baselineResult;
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
    // Use LOCAL date, not UTC (toISOString converts to UTC which shifts dates)
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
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
        respiratoryRate: 14 + Math.random() * 4, // 14-18 breaths/min
        sedentaryHours: 6 + Math.floor(Math.random() * 8), // 6-14 sedentary hours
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
