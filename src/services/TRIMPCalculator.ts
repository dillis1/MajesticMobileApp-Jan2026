/**
 * TRIMP Calculator
 * Implements Banister TRIMP calculation with sex-specific weighting
 */

import {
  TRIMPCalculationInput,
  TRIMPCalculationResult,
  HeartRateSample,
  TimeInZones,
  WeightedTimeInZones,
  BANISTER_WEIGHTS,
  HR_ZONES,
  LOAD_FOCUS_ZONES,
} from '../types/trainingLoad';
import { HeartRateProcessor } from './HeartRateProcessor';

export class TRIMPCalculator {
  /**
   * Calculate TRIMP from heart rate samples
   */
  static calculateTRIMP(input: TRIMPCalculationInput): TRIMPCalculationResult {
    const { heartRateSamples, userProfile, workoutType, duration } = input;

    console.log('[TRIMP] 🔍 Input HR samples:', heartRateSamples?.length || 0);
    if (heartRateSamples && heartRateSamples.length > 0) {
      console.log('[TRIMP] 🔍 First HR sample:', JSON.stringify(heartRateSamples[0]));
    }

    // Process heart rate samples
    const processor = new HeartRateProcessor();
    const processedResult = processor.processHeartRateSamples(heartRateSamples);
    const cleanSamples = processedResult.cleanSamples;

    console.log('[TRIMP] 🔍 Clean samples after processing:', cleanSamples?.length || 0);

    if (cleanSamples.length === 0) {
      console.log('[TRIMP] ⚠️ No clean samples, returning empty result');
      return this.createEmptyResult();
    }

    // Calculate TRIMP
    let trimp = 0;
    let totalHRR = 0;
    let totalHRPct = 0;
    const timeInZones: TimeInZones = {
      zone1: 0,
      zone2: 0,
      zone3: 0,
      zone4: 0,
    };
    const weightedTimeInZones: WeightedTimeInZones = {
      lowAerobic: 0,
      highAerobic: 0,
      anaerobic: 0,
    };

    // Get Banister weights based on sex
    const weights = userProfile.sex === 'female' 
      ? BANISTER_WEIGHTS.female 
      : BANISTER_WEIGHTS.male;

    // Process each sample
    for (let i = 0; i < cleanSamples.length; i++) {
      const sample = cleanSamples[i];
      const hr = sample.value;

      // Validate heart rate
      if (!HeartRateProcessor.isValidHeartRate(hr)) {
        continue;
      }

      // Calculate %HRR
      const hrr = HeartRateProcessor.calculateHRR(
        hr,
        userProfile.hrRest,
        userProfile.hrMax
      );

      // Calculate Banister weight
      const w = this.calculateBanisterWeight(hrr, weights);

      // Get delta time (default to 5 seconds if not available)
      const deltaTime = sample.deltaTime || 5;
      const deltaMinutes = deltaTime / 60;

      // Accumulate TRIMP
      trimp += hrr * w * deltaMinutes;

      // Track totals for averages
      totalHRR += hrr;
      totalHRPct += HeartRateProcessor.calculateHRMaxPct(hr, userProfile.hrMax);

      // Track time in zones
      this.updateTimeInZones(hrr, deltaMinutes, timeInZones);

      // Track weighted time in load focus zones
      this.updateWeightedTimeInZones(hrr, w, deltaMinutes, weightedTimeInZones);
    }

    // Calculate averages
    const averageHRR = cleanSamples.length > 0 ? totalHRR / cleanSamples.length : 0;
    const averageHRPct = cleanSamples.length > 0 ? totalHRPct / cleanSamples.length : 0;

    return {
      trimp,
      averageHRR,
      averageHRPct,
      timeInZones,
      weightedTimeInZones,
      samplesProcessed: cleanSamples.length,
      samplesFiltered: processedResult.filteredCount,
      qualityScore: processedResult.qualityScore,
    };
  }

  /**
   * Calculate Banister weight for given %HRR
   */
  private static calculateBanisterWeight(
    hrr: number,
    weights: { coefficient: number; exponent: number }
  ): number {
    return weights.coefficient * Math.exp(weights.exponent * hrr);
  }

  /**
   * Update time in zones
   */
  private static updateTimeInZones(
    hrr: number,
    deltaMinutes: number,
    timeInZones: TimeInZones
  ): void {
    if (hrr >= HR_ZONES.zone4.min) {
      timeInZones.zone4 += deltaMinutes;
    } else if (hrr >= HR_ZONES.zone3.min) {
      timeInZones.zone3 += deltaMinutes;
    } else if (hrr >= HR_ZONES.zone2.min) {
      timeInZones.zone2 += deltaMinutes;
    } else {
      timeInZones.zone1 += deltaMinutes;
    }
  }

  /**
   * Update weighted time in load focus zones
   */
  private static updateWeightedTimeInZones(
    hrr: number,
    weight: number,
    deltaMinutes: number,
    weightedTimeInZones: WeightedTimeInZones
  ): void {
    const weightedTime = weight * deltaMinutes;

    if (hrr >= LOAD_FOCUS_ZONES.anaerobic.min) {
      weightedTimeInZones.anaerobic += weightedTime;
    } else if (hrr >= LOAD_FOCUS_ZONES.highAerobic.min) {
      weightedTimeInZones.highAerobic += weightedTime;
    } else if (hrr >= LOAD_FOCUS_ZONES.lowAerobic.min) {
      weightedTimeInZones.lowAerobic += weightedTime;
    }
  }

  /**
   * Create empty result for error cases
   */
  private static createEmptyResult(): TRIMPCalculationResult {
    return {
      trimp: 0,
      averageHRR: 0,
      averageHRPct: 0,
      timeInZones: {
        zone1: 0,
        zone2: 0,
        zone3: 0,
        zone4: 0,
      },
      weightedTimeInZones: {
        lowAerobic: 0,
        highAerobic: 0,
        anaerobic: 0,
      },
      samplesProcessed: 0,
      samplesFiltered: 0,
      qualityScore: 0,
    };
  }

  /**
   * Calculate TRIMP from average HR (fallback when samples not available)
   */
  static calculateTRIMPFromAverage(
    averageHR: number,
    duration: number,
    hrRest: number,
    hrMax: number,
    sex: 'male' | 'female' = 'male'
  ): number {
    // Calculate average %HRR
    const hrr = HeartRateProcessor.calculateHRR(averageHR, hrRest, hrMax);

    // Get Banister weights
    const weights = sex === 'female' ? BANISTER_WEIGHTS.female : BANISTER_WEIGHTS.male;

    // Calculate weight
    const w = this.calculateBanisterWeight(hrr, weights);

    // Calculate TRIMP
    return hrr * w * duration;
  }

  /**
   * Estimate TRIMP from workout type and duration (last resort fallback)
   */
  static estimateTRIMPFromWorkoutType(
    workoutType: string,
    duration: number,
    hrRest: number,
    hrMax: number,
    sex: 'male' | 'female' = 'male'
  ): number {
    // Estimate average HR based on workout type
    const estimatedHRPct = this.getEstimatedHRPctForWorkoutType(workoutType);
    const estimatedHR = hrRest + estimatedHRPct * (hrMax - hrRest);

    return this.calculateTRIMPFromAverage(estimatedHR, duration, hrRest, hrMax, sex);
  }

  /**
   * Get estimated %HRmax for workout type
   */
  private static getEstimatedHRPctForWorkoutType(workoutType: string): number {
    const typeMap: { [key: string]: number } = {
      running: 0.75,
      cycling: 0.70,
      swimming: 0.75,
      walking: 0.55,
      hiking: 0.60,
      strength: 0.60,
      hiit: 0.85,
      yoga: 0.50,
      other: 0.65,
    };

    return typeMap[workoutType.toLowerCase()] || 0.65;
  }

  /**
   * Apply VO2max bias to TRIMP (for personalization)
   */
  static applyVO2MaxBias(
    trimp: number,
    vo2Max?: number,
    baselineVO2Max: number = 45
  ): number {
    if (!vo2Max) return trimp;

    // Fitter users need slightly higher TRIMP for same EPOC
    // Bias exponent by ±0.02 based on fitness level
    const fitnessRatio = vo2Max / baselineVO2Max;
    const biasFactor = 1 + 0.02 * (fitnessRatio - 1);

    return trimp * biasFactor;
  }
}

