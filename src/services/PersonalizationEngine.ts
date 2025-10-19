/**
 * Personalization Engine
 * Handles dynamic updates to user profile baselines
 */

import {
  UserProfile,
  PersonalizationUpdate,
  BaselineUpdateCriteria,
  HeartRateSample,
  DEFAULT_TRAINING_LOAD_CONFIG,
} from '../types/trainingLoad';

export class PersonalizationEngine {
  private criteria: BaselineUpdateCriteria;

  constructor(criteria?: Partial<BaselineUpdateCriteria>) {
    this.criteria = {
      ...DEFAULT_TRAINING_LOAD_CONFIG.baselineUpdate,
      ...criteria,
    };
  }

  /**
   * Update user profile with new observations
   */
  updateProfile(
    currentProfile: UserProfile,
    heartRateSamples: HeartRateSample[],
    sleepHeartRates?: number[],
    vo2MaxReading?: number
  ): PersonalizationUpdate | null {
    const updates: PersonalizationUpdate = {
      updateReason: '',
      confidence: 1.0,
    };

    let hasUpdates = false;

    // Check for HRmax update
    const hrMaxUpdate = this.checkHRMaxUpdate(currentProfile, heartRateSamples);
    if (hrMaxUpdate) {
      updates.hrMaxUpdate = hrMaxUpdate.value;
      updates.updateReason += hrMaxUpdate.reason + '; ';
      updates.confidence = Math.min(updates.confidence, hrMaxUpdate.confidence);
      hasUpdates = true;
    }

    // Check for HRrest update
    const hrRestUpdate = this.checkHRRestUpdate(currentProfile, sleepHeartRates);
    if (hrRestUpdate) {
      updates.hrRestUpdate = hrRestUpdate.value;
      updates.updateReason += hrRestUpdate.reason + '; ';
      updates.confidence = Math.min(updates.confidence, hrRestUpdate.confidence);
      hasUpdates = true;
    }

    // Check for VO2max update
    if (vo2MaxReading) {
      updates.vo2MaxUpdate = vo2MaxReading;
      updates.updateReason += 'New VO2max reading from Apple Watch; ';
      hasUpdates = true;
    }

    // Calculate TRIMP exponent bias if VO2max available
    if (updates.vo2MaxUpdate || currentProfile.vo2Max) {
      const vo2Max = updates.vo2MaxUpdate || currentProfile.vo2Max || 45;
      updates.trimpExponentBias = this.calculateTRIMPExponentBias(vo2Max);
    }

    return hasUpdates ? updates : null;
  }

  /**
   * Check if HRmax should be updated
   */
  private checkHRMaxUpdate(
    profile: UserProfile,
    samples: HeartRateSample[]
  ): { value: number; reason: string; confidence: number } | null {
    if (!samples || samples.length === 0) return null;

    // Find maximum HR in samples
    const maxHR = Math.max(...samples.map(s => s.value));

    // Check if significantly above current max
    if (maxHR <= profile.hrMax) return null;

    // Count how long HR was above current max
    let durationAboveMax = 0;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].value > profile.hrMax) {
        durationAboveMax += samples[i].deltaTime || 5;
      }
    }

    // Require at least 10 seconds above current max
    if (durationAboveMax < this.criteria.hrMaxMinDuration) {
      return null;
    }

    // Calculate confidence based on duration and magnitude
    const magnitude = maxHR - profile.hrMax;
    const confidence = Math.min(
      1.0,
      (durationAboveMax / 30) * Math.min(1.0, magnitude / 5)
    );

    return {
      value: maxHR,
      reason: `Observed HR of ${maxHR} bpm for ${Math.round(durationAboveMax)}s`,
      confidence,
    };
  }

  /**
   * Check if HRrest should be updated
   */
  private checkHRRestUpdate(
    profile: UserProfile,
    sleepHeartRates?: number[]
  ): { value: number; reason: string; confidence: number } | null {
    if (!sleepHeartRates || sleepHeartRates.length < this.criteria.hrRestMinNights) {
      return null;
    }

    // Filter outliers using z-score
    const filtered = this.filterOutliers(sleepHeartRates, this.criteria.outlierZScore);

    if (filtered.length < this.criteria.hrRestMinNights) {
      return null;
    }

    // Calculate new resting HR (minimum of recent nights)
    const newHRRest = Math.min(...filtered);

    // Only update if significantly different (>2 bpm change)
    if (Math.abs(newHRRest - profile.hrRest) < 2) {
      return null;
    }

    const confidence = Math.min(1.0, filtered.length / 14); // Higher confidence with more data

    return {
      value: newHRRest,
      reason: `7-day overnight minimum: ${newHRRest} bpm`,
      confidence,
    };
  }

  /**
   * Calculate TRIMP exponent bias based on VO2max
   */
  private calculateTRIMPExponentBias(vo2Max: number): number {
    // Baseline VO2max for average fitness
    const baselineVO2Max = 45;

    // Fitter users need slightly higher TRIMP for same EPOC
    // Bias exponent by ±0.02
    const fitnessRatio = vo2Max / baselineVO2Max;
    return 0.02 * (fitnessRatio - 1);
  }

  /**
   * Filter outliers using z-score method
   */
  private filterOutliers(values: number[], zThreshold: number): number[] {
    if (values.length < 3) return values;

    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const std = Math.sqrt(
      values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length
    );

    if (std === 0) return values;

    return values.filter(val => {
      const zScore = Math.abs((val - mean) / std);
      return zScore <= zThreshold;
    });
  }

  /**
   * Calculate HRmax from age (Tanaka formula)
   */
  static calculateHRMaxFromAge(age: number): number {
    return Math.round(208 - 0.7 * age);
  }

  /**
   * Estimate HRrest from recent data
   */
  static estimateHRRest(recentHeartRates: number[]): number {
    if (recentHeartRates.length === 0) return 60; // Default fallback

    // Use 5th percentile as resting HR estimate
    const sorted = [...recentHeartRates].sort((a, b) => a - b);
    const index = Math.floor(sorted.length * 0.05);
    return sorted[index];
  }

  /**
   * Create default user profile
   */
  static createDefaultProfile(age?: number, sex?: 'male' | 'female'): UserProfile {
    const hrMax = age ? this.calculateHRMaxFromAge(age) : 180;
    const hrRest = 60;

    return {
      age,
      sex,
      hrMax,
      hrRest,
      hrMaxObserved: hrMax,
      hrRestBaseline: hrRest,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Apply personalization update to profile
   */
  static applyUpdate(profile: UserProfile, update: PersonalizationUpdate): UserProfile {
    return {
      ...profile,
      hrMax: update.hrMaxUpdate || profile.hrMax,
      hrRest: update.hrRestUpdate || profile.hrRest,
      vo2Max: update.vo2MaxUpdate || profile.vo2Max,
      hrMaxObserved: update.hrMaxUpdate || profile.hrMaxObserved,
      hrRestBaseline: update.hrRestUpdate || profile.hrRestBaseline,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Validate user profile
   */
  static validateProfile(profile: UserProfile): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Validate HRmax
    if (profile.hrMax < 120 || profile.hrMax > 220) {
      errors.push(`HRmax ${profile.hrMax} is outside valid range (120-220)`);
    }

    // Validate HRrest
    if (profile.hrRest < 30 || profile.hrRest > 100) {
      errors.push(`HRrest ${profile.hrRest} is outside valid range (30-100)`);
    }

    // Validate HRmax > HRrest
    if (profile.hrMax <= profile.hrRest) {
      errors.push('HRmax must be greater than HRrest');
    }

    // Validate VO2max if present
    if (profile.vo2Max && (profile.vo2Max < 20 || profile.vo2Max > 90)) {
      errors.push(`VO2max ${profile.vo2Max} is outside valid range (20-90)`);
    }

    // Validate age if present
    if (profile.age && (profile.age < 10 || profile.age > 120)) {
      errors.push(`Age ${profile.age} is outside valid range (10-120)`);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Calculate heart rate reserve
   */
  static calculateHRReserve(profile: UserProfile): number {
    return profile.hrMax - profile.hrRest;
  }

  /**
   * Get fitness category based on VO2max
   */
  static getFitnessCategory(
    vo2Max: number,
    age: number,
    sex: 'male' | 'female'
  ): 'poor' | 'fair' | 'average' | 'good' | 'excellent' | 'superior' {
    // Simplified fitness categories (based on Cooper Institute standards)
    const categories = sex === 'male' ? {
      poor: 35,
      fair: 40,
      average: 45,
      good: 50,
      excellent: 55,
    } : {
      poor: 30,
      fair: 35,
      average: 40,
      good: 45,
      excellent: 50,
    };

    // Adjust for age (decrease thresholds by ~0.5 per year after 30)
    const ageAdjustment = age > 30 ? (age - 30) * 0.5 : 0;

    if (vo2Max < categories.poor - ageAdjustment) return 'poor';
    if (vo2Max < categories.fair - ageAdjustment) return 'fair';
    if (vo2Max < categories.average - ageAdjustment) return 'average';
    if (vo2Max < categories.good - ageAdjustment) return 'good';
    if (vo2Max < categories.excellent - ageAdjustment) return 'excellent';
    return 'superior';
  }
}

