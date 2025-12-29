// Majestic Age HealthKit Data Collection Service
// Implements the specific HealthKit identifiers and fallbacks for Majestic Age calculations

import { Platform } from 'react-native';
import HealthKitService from './HealthKitBridge';
import { 
  MajesticNightData, 
  MajesticAgeData, 
  Sex 
} from '../types/majesticAge';
import { calculateSleepEfficiency } from '../utils/SleepEfficiencyCalculator';
import { getSleepSamplesForNight, groupSleepSamplesIntoNights } from '../utils/SleepNightGrouper';

export interface HealthKitMajesticData {
  // Nightly data collection
  nightlyHRV: number; // SDNN nightly median in sleep
  nightlyRHR: number; // RestingHeartRate or 5th percentile of sleep HR
  sleepDuration: number; // Total sleep duration in hours
  sleepEfficiency: number; // Total sleep ÷ time in bed
  sleepOnset: string; // Sleep start time
  sleepWake: string; // Sleep wake time
  timeInBed: number; // Time in bed in minutes
  wristTemperature?: number; // AppleSleepingWristTemperature delta
  bodyTemperature?: number; // BodyTemperature fallback
  
  // Data quality flags
  hasValidHRV: boolean;
  hasValidRHR: boolean;
  hasValidSleep: boolean;
  hasValidTemperature: boolean;
  
  // Fallback indicators
  usingHRVFallback: boolean;
  usingRHRFallback: boolean;
  usingTemperatureFallback: boolean;
}

export class MajesticAgeHealthKitService {
  
  /**
   * Collect nightly data for Majestic Age calculations
   */
  async collectNightlyData(date: string): Promise<HealthKitMajesticData> {
    const startDate = new Date(date);
    const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000); // Next day
    
    
    try {
      // Collect HRV data (preferred: nightly median in sleep, fallback: daily median)
      const hrvData = await this.collectHRVData(startDate, endDate);
      
      // Collect RHR data (preferred: RestingHeartRate, fallback: 5th percentile of sleep HR)
      const rhrData = await this.collectRHRData(startDate, endDate);
      
      // Collect sleep data (SleepAnalysis with stages)
      const sleepData = await this.collectSleepData(startDate, endDate);
      
      // Collect temperature data (preferred: AppleSleepingWristTemperature, fallback: BodyTemperature)
      const temperatureData = await this.collectTemperatureData(startDate, endDate);
      
      return {
        nightlyHRV: hrvData.value,
        nightlyRHR: rhrData.value,
        sleepDuration: sleepData.totalSleep,
        sleepEfficiency: sleepData.efficiency,
        sleepOnset: sleepData.onset,
        sleepWake: sleepData.wake,
        timeInBed: sleepData.timeInBed,
        wristTemperature: temperatureData.wristTemp,
        bodyTemperature: temperatureData.bodyTemp,
        
        hasValidHRV: hrvData.isValid,
        hasValidRHR: rhrData.isValid,
        hasValidSleep: sleepData.isValid,
        hasValidTemperature: temperatureData.isValid,
        
        usingHRVFallback: hrvData.usingFallback,
        usingRHRFallback: rhrData.usingFallback,
        usingTemperatureFallback: temperatureData.usingFallback,
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Generate sample nightly data for testing
   */
  private generateSampleNightlyData(date: string): HealthKitMajesticData {
    // Generate realistic sample data
    const baseHRV = 35 + Math.random() * 15; // 35-50ms
    const baseRHR = 55 + Math.random() * 10; // 55-65 bpm
    const sleepDuration = 7 + Math.random() * 1.5; // 7-8.5 hours
    const sleepEfficiency = 85 + Math.random() * 10; // 85-95%
    
    return {
      nightlyHRV: baseHRV,
      nightlyRHR: baseRHR,
      sleepDuration: sleepDuration,
      sleepEfficiency: sleepEfficiency,
      sleepOnset: '22:30:00',
      sleepWake: '07:00:00',
      timeInBed: sleepDuration * 60 + Math.random() * 30, // Add some variability
      wristTemperature: Math.random() * 0.5 - 0.25, // Small temperature delta
      
      hasValidHRV: true,
      hasValidRHR: true,
      hasValidSleep: true,
      hasValidTemperature: true,
      
      usingHRVFallback: true,
      usingRHRFallback: true,
      usingTemperatureFallback: true,
    };
  }
  
  /**
   * Collect HRV data with proper fallbacks
   */
  private async collectHRVData(startDate: Date, endDate: Date): Promise<{
    value: number;
    isValid: boolean;
    usingFallback: boolean;
  }> {
    try {
      // First, get all HRV samples in the date range
      const allHRVSamples = await this.getAllHRVSamples(startDate, endDate);
      
      if (allHRVSamples.length === 0) {
        return {
          value: 0,
          isValid: false,
          usingFallback: true,
        };
      }
      
      // Try to filter for sleep window if we have sleep data
      const sleepHRVSamples = await this.getHRVSamplesInSleepWindow(startDate, endDate, allHRVSamples);
      
      if (sleepHRVSamples.length >= 3) {
        // Calculate nightly median from sleep window samples
        const medianHRV = this.calculateMedian(sleepHRVSamples.map(s => s.value));
        
        return {
          value: medianHRV,
          isValid: true,
          usingFallback: false,
        };
      } else {
        // Fallback: use all HRV samples (not just sleep window) if <3 sleep samples
        const dailyHRV = this.calculateMedian(allHRVSamples.map(s => s.value));
        
        if (dailyHRV > 0) {
          return {
            value: dailyHRV,
            isValid: true,
            usingFallback: true,
          };
        } else {
          return {
            value: 0,
            isValid: false,
            usingFallback: true,
          };
        }
      }
    } catch (error) {
      return {
        value: 0,
        isValid: false,
        usingFallback: true,
      };
    }
  }
  
  /**
   * Collect RHR data with proper fallbacks
   */
  private async collectRHRData(startDate: Date, endDate: Date): Promise<{
    value: number;
    isValid: boolean;
    usingFallback: boolean;
  }> {
    try {
      // Preferred: RestingHeartRate (curated Apple RHR)
      const restingHR = await this.getRestingHeartRate(startDate, endDate);
      
      if (restingHR > 0) {
        console.log(`[MajesticAge] RHR via RestingHeartRate: ${restingHR} bpm`);
        return {
          value: restingHR,
          isValid: true,
          usingFallback: false,
        };
      } else {
        // Fallback: 5th percentile of sleep HR
        const sleepHRPercentile = await this.getSleepHRPercentile(startDate, endDate, 5);
        console.log(`[MajesticAge] RHR via sleep HR percentile fallback: ${sleepHRPercentile} bpm`);
        
        return {
          value: sleepHRPercentile,
          isValid: sleepHRPercentile > 0,
          usingFallback: true,
        };
      }
    } catch (error) {
      console.warn('[MajesticAge] RHR collection failed:', error);
      return {
        value: 0,
        isValid: false,
        usingFallback: true,
      };
    }
  }
  
  /**
   * Collect sleep data with detailed analysis
   * Uses centralized night grouping for consistency
   */
  private async collectSleepData(startDate: Date, endDate: Date): Promise<{
    totalSleep: number;
    efficiency: number;
    onset: string;
    wake: string;
    timeInBed: number;
    isValid: boolean;
  }> {
    try {
      // Get detailed sleep analysis - query a wider window to capture full sleep periods
      // Extend query window to 32 hours to capture sleep periods that span midnight
      const extendedStartDate = new Date(startDate);
      extendedStartDate.setHours(extendedStartDate.getHours() - 8); // 8 hours before to capture previous evening's sleep
      const extendedEndDate = new Date(endDate);
      extendedEndDate.setHours(extendedEndDate.getHours() + 8); // 8 hours after to capture next morning's wake
      
      const allSleepSamples = await this.getSleepAnalysisSamples(extendedStartDate, extendedEndDate);
      
      if (allSleepSamples.length === 0) {
        return {
          totalSleep: 0,
          efficiency: 0,
          onset: '00:00:00',
          wake: '00:00:00',
          timeInBed: 0,
          isValid: false,
        };
      }
      
      // Group sleep samples into nights using centralized logic
      const nightsMap = groupSleepSamplesIntoNights(allSleepSamples);
      
      // Find the night that belongs to the target date (date of startDate)
      const targetDate = startDate.toISOString().split('T')[0];
      const nightForDate = nightsMap.get(targetDate);
      
      // If no night found for this date, try the night samples directly
      const sleepSamplesToProcess = nightForDate?.samples || 
        getSleepSamplesForNight(allSleepSamples, targetDate);
      
      if (sleepSamplesToProcess.length === 0) {
        return {
          totalSleep: 0,
          efficiency: 0,
          onset: '00:00:00',
          wake: '00:00:00',
          timeInBed: 0,
          isValid: false,
        };
      }
      
      // Parse sleep stages using centralized calculator
      const sleepAnalysis = this.parseSleepStages(sleepSamplesToProcess);
      
      
      return {
        totalSleep: sleepAnalysis.totalSleep,
        efficiency: sleepAnalysis.efficiency,
        onset: sleepAnalysis.onset,
        wake: sleepAnalysis.wake,
        timeInBed: sleepAnalysis.timeInBed,
        isValid: sleepAnalysis.timeInBed >= 180, // Minimum 3 hours
      };
    } catch (error) {
      return {
        totalSleep: 0,
        efficiency: 0,
        onset: '00:00:00',
        wake: '00:00:00',
        timeInBed: 0,
        isValid: false,
      };
    }
  }
  
  /**
   * Collect temperature data with proper fallbacks
   */
  private async collectTemperatureData(startDate: Date, endDate: Date): Promise<{
    wristTemp?: number;
    bodyTemp?: number;
    isValid: boolean;
    usingFallback: boolean;
  }> {
    try {
      // Preferred: AppleSleepingWristTemperature
      const wristTemp = await this.getWristTemperature(startDate, endDate);
      
      if (wristTemp !== undefined && wristTemp !== 0) {
        return {
          wristTemp,
          isValid: true,
          usingFallback: false,
        };
      } else {
        // Fallback: BodyTemperature
        const bodyTemp = await this.getBodyTemperature(startDate, endDate);
        
        return {
          bodyTemp,
          isValid: bodyTemp > 0,
          usingFallback: true,
        };
      }
    } catch (error) {
      return {
        isValid: false,
        usingFallback: true,
      };
    }
  }
  
  /**
   * Get all HRV samples in the date range
   * Uses getHeartRateVariabilitySamples with the same initialization pattern as StabilityDataFetcher
   */
  private async getAllHRVSamples(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      // Ensure HealthKit is initialized - same as StabilityDataFetcher
      const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
      await HealthKitService.initialize(HEALTH_PERMISSIONS);
      // Small delay to ensure permission dialog has time to appear if needed
      await new Promise<void>(resolve => setTimeout(resolve, 500));
      
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 1000,
      };
      
      
      return new Promise((resolve) => {
        HealthKitService.getHeartRateVariabilitySamples(options, (error: string, results: any[]) => {
          if (error) {
            resolve([]);
            return;
          }
          
          if (!results || results.length === 0) {
            resolve([]);
            return;
          }
          
          
          // Convert HRV values from seconds to milliseconds if needed (same as StabilityDataFetcher)
          const convertedSamples = results
            .filter(sample => sample.startDate && sample.endDate)
            .map(sample => {
              const rawValue = typeof sample.value === 'number' ? sample.value : parseFloat(String(sample.value)) || 0;
              // Convert from seconds to milliseconds if needed (same logic as StabilityDataFetcher)
              // If value is less than 1, assume it's in seconds and convert to milliseconds
              const convertedValue = rawValue > 0 && rawValue < 1 ? rawValue * 1000 : rawValue;
              return {
                startDate: sample.startDate,
                endDate: sample.endDate,
                value: convertedValue, // Now in milliseconds
              };
            })
            .filter(sample => sample.value > 0); // Filter out invalid/zero values
          
          if (convertedSamples.length > 0) {
            const values = convertedSamples.map(s => s.value);
          }
          
          resolve(convertedSamples);
        });
      });
    } catch (error) {
      console.error('❌ [MajesticAge] Error fetching HRV data:', error);
      return [];
    }
  }

  /**
   * Get HRV samples during sleep window
   * Now accepts pre-fetched samples to avoid duplicate API calls
   */
  private async getHRVSamplesInSleepWindow(startDate: Date, endDate: Date, allSamples?: any[]): Promise<any[]> {
    // If samples are already provided, use them; otherwise fetch
    const samples = allSamples || await this.getAllHRVSamples(startDate, endDate);
    
    if (samples.length === 0) {
      return [];
    }
    
    // Try to get actual sleep times first
    try {
      const sleepData = await this.getSleepAnalysisSamples(startDate, endDate);
      if (sleepData && sleepData.length > 0) {
        // Use actual sleep window from sleep data
        const firstSleep = new Date(sleepData[0].startDate);
        const lastSleep = new Date(sleepData[sleepData.length - 1].endDate);
        
        const sleepHRVSamples = samples.filter(sample => {
          const sampleTime = new Date(sample.startDate);
          return sampleTime >= firstSleep && sampleTime <= lastSleep;
        });
        
        return sleepHRVSamples;
      }
    } catch (error) {
    }
    
    // Fallback: Use typical sleep window (10 PM - 8 AM next day)
    const sleepWindowStart = new Date(startDate);
    sleepWindowStart.setHours(22, 0, 0, 0); // 10 PM
    
    const sleepWindowEnd = new Date(startDate);
    sleepWindowEnd.setDate(sleepWindowEnd.getDate() + 1);
    sleepWindowEnd.setHours(8, 0, 0, 0); // 8 AM next day
    
    const sleepHRVSamples = samples.filter(sample => {
      const sampleTime = new Date(sample.startDate);
      return sampleTime >= sleepWindowStart && sampleTime <= sleepWindowEnd;
    });
    
    return sleepHRVSamples;
  }
  
  /**
   * Get Resting Heart Rate
   * Uses existing HealthKitService.getRestingHeartRateSamples() method
   */
  private async getRestingHeartRate(startDate: Date, endDate: Date): Promise<number> {
    // NO auto-init here - already done once in collectHistoricalData()
    
    return new Promise((resolve) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      HealthKitService.getRestingHeartRateSamples(options, (error: string, results: any[]) => {
        if (error || !results || results.length === 0) {
          console.log('[MajesticAge] No RestingHeartRate samples for date range');
          resolve(0);  // Triggers fallback to getSleepHRPercentile()
          return;
        }
        
        // SAFEGUARD 1: Filter out samples with invalid timestamps
        const validSamples = results.filter(s => {
          const dateStr = s.endDate || s.startDate;
          if (!dateStr) return false;
          const date = new Date(dateStr);
          return !isNaN(date.getTime());
        });
        
        if (validSamples.length === 0) {
          console.log('[MajesticAge] No valid RHR samples after filtering');
          resolve(0);
          return;
        }
        
        // SAFEGUARD 2: Sort by date to get actual most recent (copy to avoid mutation)
        const sorted = [...validSamples].sort((a, b) => 
          new Date(b.endDate || b.startDate).getTime() - 
          new Date(a.endDate || a.startDate).getTime()
        );
        const latestRHR = sorted[0];
        
        // SAFEGUARD 3: Explicit number conversion (value can be string | number)
        const rhrValue = Number(latestRHR?.value) || 0;
        
        console.log(`[MajesticAge] RestingHeartRate: ${rhrValue} bpm from ${validSamples.length} samples`);
        resolve(rhrValue);
      });
    });
  }
  
  /**
   * Get sleep HR percentile as fallback
   */
  private async getSleepHRPercentile(startDate: Date, endDate: Date, percentile: number): Promise<number> {
    return new Promise((resolve) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      HealthKitService.getHeartRateSamples(options, (error: string, results: any[]) => {
        if (error || !results || results.length === 0) {
          resolve(0);
        } else {
          // Filter for sleep window and calculate percentile
          const sleepWindowStart = new Date(startDate);
          sleepWindowStart.setHours(22, 0, 0, 0);
          
          const sleepWindowEnd = new Date(endDate);
          sleepWindowEnd.setHours(8, 0, 0, 0);
          
          const sleepHRSamples = results
            .filter(sample => {
              const sampleTime = new Date(sample.startDate);
              return sampleTime >= sleepWindowStart && sampleTime <= sleepWindowEnd;
            })
            .map(s => s.value)
            .sort((a, b) => a - b);
          
          if (sleepHRSamples.length === 0) {
            resolve(0);
          } else {
            const index = Math.floor((percentile / 100) * sleepHRSamples.length);
            resolve(sleepHRSamples[index]);
          }
        }
      });
    });
  }
  
  /**
   * Get sleep analysis samples
   */
  private async getSleepAnalysisSamples(startDate: Date, endDate: Date): Promise<any[]> {
    return new Promise((resolve) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      HealthKitService.getSleepSamples(options, (error: string, results: any[]) => {
        if (error) {
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  }
  
  /**
   * Get wrist temperature
   */
  private async getWristTemperature(startDate: Date, endDate: Date): Promise<number | undefined> {
    return new Promise((resolve) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      HealthKitService.getWristTemperatureSamples(options, (error: string, results: any[]) => {
        if (error || !results || results.length === 0) {
          resolve(undefined);
        } else {
          // Get the most recent wrist temperature reading
          const latestReading = results[results.length - 1];
          resolve(latestReading.value);
        }
      });
    });
  }
  
  /**
   * Get body temperature as fallback
   */
  private async getBodyTemperature(startDate: Date, endDate: Date): Promise<number> {
    return new Promise((resolve) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };
      
      HealthKitService.getBodyTemperatureSamples(options, (error: string, results: any[]) => {
        if (error || !results || results.length === 0) {
          resolve(0);
        } else {
          const latestReading = results[results.length - 1];
          resolve(latestReading.value);
        }
      });
    });
  }
  
  /**
   * Parse sleep stages from HealthKit samples
   * Uses centralized sleep efficiency calculation for consistency
   */
  private parseSleepStages(samples: any[]): {
    totalSleep: number;
    efficiency: number;
    onset: string;
    wake: string;
    timeInBed: number;
  } {
    try {
      const result = calculateSleepEfficiency(samples);
      
      return {
        totalSleep: result.totalSleep,
        efficiency: result.efficiency,
        onset: result.sleepOnset,
        wake: result.sleepWake,
        timeInBed: result.timeInBed,
      };
    } catch (error) {
      console.error('Error parsing sleep stages:', error);
      return {
        totalSleep: 0,
        efficiency: 0,
        onset: '00:00:00',
        wake: '00:00:00',
        timeInBed: 0,
      };
    }
  }
  
  /**
   * Calculate median of array
   */
  private calculateMedian(values: number[]): number {
    if (values.length === 0) return 0;
    
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }
  
  /**
   * Collect historical data for Majestic Age calculations
   * Only collects real HealthKit data - no sample data fallback
   */
  async collectHistoricalData(days: number = 90): Promise<MajesticNightData[]> {
    // SAFEGUARD 1: Platform check - HealthKit only on iOS
    if (Platform.OS !== 'ios') {
      console.log('[MajesticAge] HealthKit only available on iOS');
      return [];
    }
    
    // SAFEGUARD 2: Auto-init ONCE before loop (not per-day)
    // initialize() doesn't early-return, so calling it 90x = 90 native calls
    const { HEALTH_PERMISSIONS } = require('../constants/healthConstants');
    try {
      await HealthKitService.initialize(HEALTH_PERMISSIONS);
      console.log('[MajesticAge] HealthKit initialized');
    } catch (e) {
      console.log('[MajesticAge] HealthKit initialization failed:', e);
      return [];
    }
    
    console.log(`[MajesticAge] Starting data collection for ${days} days`);
    const nights: MajesticNightData[] = [];
    
    for (let i = 0; i < days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      try {
        const nightlyData = await this.collectNightlyData(dateStr);
        
        const night: MajesticNightData = {
          date: dateStr,
          hrv: nightlyData.nightlyHRV,
          rhr: nightlyData.nightlyRHR,
          sleepEfficiency: nightlyData.sleepEfficiency,
          sleepOnset: nightlyData.sleepOnset,
          sleepWake: nightlyData.sleepWake,
          timeInBed: nightlyData.timeInBed,
          wristTemperature: nightlyData.wristTemperature,
          isIllnessSuspect: false, // Will be calculated later
          weight: 1.0, // Will be adjusted for illness nights
          isValid: nightlyData.timeInBed >= 180, // Minimum 3 hours
        };
        
        nights.push(night);
        
        // Add small delay to avoid overwhelming the system
        await new Promise(resolve => setTimeout(resolve, 50));
      } catch (error) {
        console.warn(`[MajesticAge] Failed to collect data for ${dateStr}:`, error);
        // Skip nights where data collection fails - only use real data
      }
    }
    
    // Add logging before return
    const validCount = nights.filter(n => n.isValid).length;
    console.log(`[MajesticAge] Collection complete: ${validCount}/${nights.length} valid nights`);
    
    return nights.reverse(); // Return in chronological order
  }
}

export default new MajesticAgeHealthKitService();
