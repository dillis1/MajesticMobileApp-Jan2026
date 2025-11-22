/**
 * HealthKit Data Mapping Utilities
 * Converts HealthKit data structures to expected service formats
 */

import { SleepScoreData, SleepOptionalModifiers } from '../types/health';

export class HealthKitDataMapper {
  /**
   * Convert getDetailedSleepData() output to SleepScoreData format
   * This fixes the "Cannot read property 'asleepCore' of undefined" error
   */
  static mapDetailedSleepToSleepScoreData(
    detailedData: {
      coreSleep: number;
      asleepSleep: number;
      deepSleep: number;
      remSleep: number;
      awakeTime: number;
      timeInBed: number;
      sleepEfficiency: number;
      sleepStartTime: string;
      sleepEndTime: string;
      sleepStartDate?: string;
      sleepEndDate?: string;
      awakenings: number;
    },
    additionalData?: {
      heartRate?: number;
      heartRateVariability?: number;
      bloodOxygen?: number;
      wristTemperature?: number;
      respirationRate?: number;
    }
  ): SleepScoreData {
    // Convert hours to minutes for sleep stages (SleepScoreService expects minutes)
    // Combine coreSleep and asleepSleep into asleepCore for sleep score calculation
    // (ASLEEP is unspecified sleep, treated as core sleep for scoring purposes)
    const coreSleepMinutes = (detailedData.coreSleep + detailedData.asleepSleep) * 60;
    const deepSleepMinutes = detailedData.deepSleep * 60;
    const remSleepMinutes = detailedData.remSleep * 60;
    const inBedMinutes = detailedData.timeInBed * 60;
    const awakeMinutes = detailedData.awakeTime * 60;

    // Create modifiers object with available sensor data
    const modifiers: SleepOptionalModifiers = {};
    
    if (additionalData?.bloodOxygen && additionalData.bloodOxygen > 0) {
      modifiers.spo2 = additionalData.bloodOxygen;
    }
    
    if (additionalData?.respirationRate && additionalData.respirationRate > 0) {
      modifiers.respiration = additionalData.respirationRate;
    }
    
    if (additionalData?.wristTemperature && additionalData.wristTemperature > 0) {
      modifiers.wristTemp = additionalData.wristTemperature;
      modifiers.wristTempBaseline = 36.5; // Default baseline
    }

    return {
      stages: {
        asleepCore: Math.round(coreSleepMinutes),
        asleepDeep: Math.round(deepSleepMinutes),
        asleepREM: Math.round(remSleepMinutes),
        inBed: Math.round(inBedMinutes),
      },
      fragmentation: {
        awakenings: detailedData.awakenings,
        totalWakeTime: Math.round(awakeMinutes),
      },
      timing: {
        bedtime: detailedData.sleepStartTime !== 'N/A' ? detailedData.sleepStartTime : '22:00',
        chronotype: 'intermediate', // Default chronotype
      },
      restoration: {
        rhrMin: additionalData?.heartRate && additionalData.heartRate > 0 ? additionalData.heartRate : 70,
        sdnn: additionalData?.heartRateVariability && additionalData.heartRateVariability > 0 ? additionalData.heartRateVariability : 35,
        rhrBaseline: 70, // Default baseline
        sdnnBaseline: 35, // Default baseline
      },
      modifiers,
      durationBaseline: 7.5, // Default 7.5 hours baseline
      bedtimeHistory: ['22:00', '22:30', '21:45', '22:15'], // Default history
    };
  }

  /**
   * Create fallback SleepScoreData when no real data is available
   */
  static createFallbackSleepScoreData(): SleepScoreData {
    return {
      stages: {
        asleepCore: 0,
        asleepDeep: 0,
        asleepREM: 0,
        inBed: 0,
      },
      fragmentation: {
        awakenings: 0,
        totalWakeTime: 0,
      },
      timing: {
        bedtime: '22:00',
        chronotype: 'intermediate',
      },
      restoration: {
        rhrMin: 70,
        sdnn: 35,
        rhrBaseline: 70,
        sdnnBaseline: 35,
      },
      modifiers: {},
      durationBaseline: 7.5,
      bedtimeHistory: ['22:00'],
    };
  }

  /**
   * Safely extract values from Promise.allSettled results
   */
  static extractSettledValue<T>(result: PromiseSettledResult<T>, fallback: T): T {
    return result.status === 'fulfilled' ? result.value : fallback;
  }

  /**
   * Extract multiple values from Promise.allSettled results
   */
  static extractSettledValues<T>(results: PromiseSettledResult<T>[], fallbacks: T[]): T[] {
    return results.map((result, index) => 
      this.extractSettledValue(result, fallbacks[index] || (0 as T))
    );
  }
}

export default HealthKitDataMapper;
