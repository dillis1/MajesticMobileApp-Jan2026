/**
 * EPOC Mapper
 * Maps TRIMP to EPOC with calibration support and damping
 */

import {
  EPOCCalculationInput,
  EPOCCalculationResult,
  LoadFocusDistribution,
  DampingInfo,
  CalibrationParameters,
  DEFAULT_TRAINING_LOAD_CONFIG,
  TrainingLoadConfig,
} from '../types/trainingLoad';

export class EPOCMapper {
  private config: TrainingLoadConfig;

  constructor(config?: Partial<TrainingLoadConfig>) {
    this.config = {
      ...DEFAULT_TRAINING_LOAD_CONFIG,
      ...config,
    };
  }

  /**
   * Map TRIMP to EPOC with all adjustments
   */
  mapTRIMPToEPOC(input: EPOCCalculationInput): EPOCCalculationResult {
    const { trimp, trimpResult, workoutData, userProfile, calibration } = input;

    // Step 1: Base EPOC calculation
    let epoc = this.calculateBaseEPOC(trimp, calibration);
    const epocRaw = epoc;

    // Step 2: Apply intensity-based damping (recovery OR long-easy)
    const dampingInfo = this.applyIntensityDamping(
      epoc,
      trimpResult.averageHRPct,
      workoutData.duration
    );
    epoc = dampingInfo.originalEPOC * dampingInfo.dampingFactor;

    // Step 3: Apply soft saturation and hard cap
    epoc = this.applySaturationAndCap(epoc);

    // Step 4: Calculate load focus distribution
    const loadFocus = this.calculateLoadFocus(epoc, trimpResult.weightedTimeInZones);

    // Step 5: Determine confidence based on quality
    const confidence = this.calculateConfidence(trimpResult.qualityScore, workoutData);

    return {
      epoc,
      epocRaw,
      loadFocus,
      damping: dampingInfo,
      method: 'hr',
      confidence,
    };
  }

  /**
   * Calculate base EPOC from TRIMP
   */
  private calculateBaseEPOC(trimp: number, calibration?: CalibrationParameters): number {
    if (calibration && calibration.confidence > 0.7) {
      // Use calibrated mapping
      return calibration.a * Math.pow(trimp, calibration.b);
    }

    // Use default mapping: EPOC = 0.80 × TRIMP^1.22
    return this.config.epocScaling * Math.pow(trimp, this.config.epocExponent);
  }

  /**
   * Apply intensity-based damping (recovery OR long-easy, mutually exclusive)
   * Priority: recovery (< 60% HRmax) > long-easy (60-75% HRmax, > 90 min)
   */
  private applyIntensityDamping(
    epoc: number,
    averageHRPct: number,
    duration: number
  ): DampingInfo {
    
    // Priority 1: Recovery intensity (< 60% HRmax)
    if (averageHRPct < this.config.recoveryHRThreshold) {
      // Apply 90% reduction + hard cap at 10
      const dampedEPOC = Math.min(
        epoc * this.config.recoveryDampingFactor,
        this.config.recoveryMaxEPOC
      );
      const effectiveFactor = epoc > 0 ? dampedEPOC / epoc : 1.0;
      
      console.log(`[EPOCMapper] Recovery damping: ${epoc.toFixed(1)} -> ${dampedEPOC.toFixed(1)} (${(averageHRPct * 100).toFixed(0)}% HRmax < 60%)`);
      
      return {
        applied: true,
        reason: 'recovery',
        originalEPOC: epoc,
        dampingFactor: effectiveFactor,
      };
    }
    
    // Priority 2: Long-easy (60-75% HRmax AND > 90 min)
    if (
      averageHRPct < this.config.longEasyHRThreshold &&
      duration > this.config.longEasyThreshold
    ) {
      const extraMinutes = duration - this.config.longEasyThreshold;
      const dampingFactor = Math.max(
        0.5,
        1.0 - this.config.longEasyDampingFactor * (extraMinutes / duration)
      );
      
      console.log(`[EPOCMapper] Long-easy damping: ${epoc.toFixed(1)} -> ${(epoc * dampingFactor).toFixed(1)}`);
      
      return {
        applied: true,
        reason: 'long_easy',
        originalEPOC: epoc,
        dampingFactor: dampingFactor,
      };
    }
    
    // No damping needed
    return {
      applied: false,
      originalEPOC: epoc,
      dampingFactor: 1.0,
    };
  }

  /**
   * Apply soft saturation and hard cap
   */
  private applySaturationAndCap(epoc: number): number {
    // Hard cap
    if (epoc > this.config.hardCap) {
      return this.config.hardCap;
    }

    // Soft saturation using logistic taper
    if (epoc > this.config.softSaturationStart) {
      const excess = epoc - this.config.softSaturationStart;
      const maxExcess = this.config.hardCap - this.config.softSaturationStart;
      
      // Logistic function to taper marginal gains
      const tapered = maxExcess * (1 / (1 + Math.exp(-0.05 * (excess - maxExcess / 2))));
      
      return this.config.softSaturationStart + tapered;
    }

    return epoc;
  }

  /**
   * Calculate load focus distribution
   */
  private calculateLoadFocus(
    epoc: number,
    weightedTimeInZones: {
      lowAerobic: number;
      highAerobic: number;
      anaerobic: number;
    }
  ): LoadFocusDistribution {
    // Calculate total weighted time
    const totalWeightedTime =
      weightedTimeInZones.lowAerobic +
      weightedTimeInZones.highAerobic +
      weightedTimeInZones.anaerobic;

    if (totalWeightedTime === 0) {
      // All HR was below 60% HRmax - this is recovery, not training
      // Correctly returns 0% for all zones as there's no training stimulus
      return {
        lowAerobic: 0,
        highAerobic: 0,
        anaerobic: 0,
        lowAerobicPct: 0,
        highAerobicPct: 0,
        anaerobicPct: 0,
      };
    }

    // Calculate percentages
    const lowAerobicPct = weightedTimeInZones.lowAerobic / totalWeightedTime;
    const highAerobicPct = weightedTimeInZones.highAerobic / totalWeightedTime;
    const anaerobicPct = weightedTimeInZones.anaerobic / totalWeightedTime;

    // Distribute EPOC proportionally
    return {
      lowAerobic: epoc * lowAerobicPct,
      highAerobic: epoc * highAerobicPct,
      anaerobic: epoc * anaerobicPct,
      lowAerobicPct: lowAerobicPct * 100,
      highAerobicPct: highAerobicPct * 100,
      anaerobicPct: anaerobicPct * 100,
    };
  }

  /**
   * Calculate confidence score
   */
  private calculateConfidence(qualityScore: number, workoutData: any): number {
    let confidence = qualityScore;

    // Boost confidence if we have good metadata
    if (workoutData.averageHeartRate && workoutData.maxHeartRate) {
      confidence = Math.min(1.0, confidence + 0.1);
    }

    // Reduce confidence for very short workouts
    if (workoutData.duration < 10) {
      confidence *= 0.7;
    }

    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Map power (TSS) to EPOC
   */
  static mapPowerToEPOC(tss: number): EPOCCalculationResult {
    const epoc = 0.95 * Math.pow(tss, 1.10);

    return {
      epoc,
      epocRaw: epoc,
      loadFocus: {
        lowAerobic: 0,
        highAerobic: epoc * 0.7, // Assume mostly high aerobic
        anaerobic: epoc * 0.3,
        lowAerobicPct: 0,
        highAerobicPct: 70,
        anaerobicPct: 30,
      },
      damping: {
        applied: false,
        originalEPOC: epoc,
        dampingFactor: 1.0,
      },
      method: 'power',
      confidence: 0.8,
    };
  }

  /**
   * Map pace (rTSS) to EPOC
   */
  static mapPaceToEPOC(rtss: number): EPOCCalculationResult {
    const epoc = 0.95 * Math.pow(rtss, 1.10);

    return {
      epoc,
      epocRaw: epoc,
      loadFocus: {
        lowAerobic: epoc * 0.3,
        highAerobic: epoc * 0.5,
        anaerobic: epoc * 0.2,
        lowAerobicPct: 30,
        highAerobicPct: 50,
        anaerobicPct: 20,
      },
      damping: {
        applied: false,
        originalEPOC: epoc,
        dampingFactor: 1.0,
      },
      method: 'pace',
      confidence: 0.75,
    };
  }

  /**
   * Map sRPE to EPOC
   */
  static mapRPEToEPOC(rpe: number, duration: number): EPOCCalculationResult {
    const load = rpe * duration;
    const epoc = 0.65 * Math.pow(load, 1.18);

    // Estimate load focus based on RPE
    let loadFocus: LoadFocusDistribution;
    if (rpe >= 8) {
      // High intensity
      loadFocus = {
        lowAerobic: 0,
        highAerobic: epoc * 0.4,
        anaerobic: epoc * 0.6,
        lowAerobicPct: 0,
        highAerobicPct: 40,
        anaerobicPct: 60,
      };
    } else if (rpe >= 5) {
      // Moderate intensity
      loadFocus = {
        lowAerobic: epoc * 0.3,
        highAerobic: epoc * 0.6,
        anaerobic: epoc * 0.1,
        lowAerobicPct: 30,
        highAerobicPct: 60,
        anaerobicPct: 10,
      };
    } else {
      // Low intensity
      loadFocus = {
        lowAerobic: epoc * 0.7,
        highAerobic: epoc * 0.3,
        anaerobic: 0,
        lowAerobicPct: 70,
        highAerobicPct: 30,
        anaerobicPct: 0,
      };
    }

    return {
      epoc,
      epocRaw: epoc,
      loadFocus,
      damping: {
        applied: false,
        originalEPOC: epoc,
        dampingFactor: 1.0,
      },
      method: 'srpe',
      confidence: 0.6,
    };
  }

  /**
   * Map METs to EPOC
   */
  static mapMETsToEPOC(
    mets: number,
    duration: number,
    userScalar: number = 1.0
  ): EPOCCalculationResult {
    // Sum (MET - 1) x time
    const metMinutes = (mets - 1) * duration;
    
    // Scale to TRIMP-equivalent (rough approximation)
    const trimpEquivalent = metMinutes * userScalar * 0.5;
    
    // Map to EPOC
    const epocRaw = 0.80 * Math.pow(trimpEquivalent, 1.22);
    
    // Cap low-MET activities (walking-equivalent, METs <= 4.0)
    // Note: Hardcoded since this is a static method without config access
    const LOW_MET_THRESHOLD = 4.0;
    const LOW_MET_MAX_EPOC = 10;
    let epoc = epocRaw;
    if (mets <= LOW_MET_THRESHOLD) {
      epoc = Math.min(epocRaw, LOW_MET_MAX_EPOC);
      console.log(`[EPOCMapper] Low-MET cap: ${epocRaw.toFixed(1)} -> ${epoc.toFixed(1)} (METs=${mets})`);
    }
    
    console.log(`[EPOCMapper] METs calculation: mets=${mets}, duration=${duration}, metMinutes=${metMinutes}, trimpEq=${trimpEquivalent}, epoc=${epoc}`);

    const loadFocus = {
      lowAerobic: epoc * 0.5,
      highAerobic: epoc * 0.4,
      anaerobic: epoc * 0.1,
      lowAerobicPct: 50,
      highAerobicPct: 40,
      anaerobicPct: 10,
    };
    
    console.log(`[EPOCMapper] METs loadFocus:`, JSON.stringify(loadFocus));

    return {
      epoc,            // After cap
      epocRaw,         // Before cap (original)
      loadFocus,
      damping: {
        applied: mets <= LOW_MET_THRESHOLD,
        reason: mets <= LOW_MET_THRESHOLD ? 'recovery' : undefined,
        originalEPOC: epocRaw,
        dampingFactor: epocRaw > 0 ? epoc / epocRaw : 1.0,
      },
      method: 'mets',
      confidence: 0.5,
    };
  }

  /**
   * Calculate TSS from power data
   */
  static calculateTSS(
    avgPower: number,
    duration: number,
    ftp: number,
    normalizedPower?: number
  ): number {
    const np = normalizedPower || avgPower;
    const intensityFactor = np / ftp;
    const tss = (duration * np * intensityFactor) / (ftp * 3600) * 100;
    return tss;
  }

  /**
   * Calculate rTSS from pace data
   */
  static calculateRTSS(
    avgPace: number,
    duration: number,
    thresholdPace: number
  ): number {
    // Intensity factor based on pace (slower pace = lower IF)
    const intensityFactor = thresholdPace / avgPace;
    const rtss = (duration / 60) * intensityFactor * intensityFactor * 100;
    return rtss;
  }

  /**
   * Estimate threshold pace from VO2max
   */
  static estimateThresholdPaceFromVO2Max(vo2Max: number): number {
    // Rough approximation: threshold pace in min/km
    // Based on Jack Daniels' VDOT tables
    const velocity = (vo2Max * 0.85) / 3.5; // m/s at threshold
    const paceMinPerKm = 1000 / (velocity * 60);
    return paceMinPerKm;
  }
}

