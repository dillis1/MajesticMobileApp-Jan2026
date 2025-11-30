// Majestic Age Service
// Implements the comprehensive biological aging metrics system

import { 
  MajesticNightData, 
  MajesticBaselines, 
  PopulationNorms, 
  MajesticZScores, 
  BAIComponents, 
  MajesticAgeComponents, 
  PaceComponents, 
  MajesticAgeData, 
  MajesticAgeConfig, 
  Sex, 
  MajesticAgeStatus, 
  PaceStatus 
} from '../types/majesticAge';

export class MajesticAgeService {
  private config: MajesticAgeConfig;

  constructor() {
    this.config = {
      gating: {
        minNightsForAge: 30,
        minNightsForPace: 30,
        minNightsForBaseline: 14,
        maxDataGap: 30,
      },
      nightFilters: {
        minTimeInBed: 180, // 3 hours
        illnessRhrZThreshold: 2,
        illnessTempThreshold: 2,
        illnessSeThreshold: 0.75,
      },
      baiWeights: {
        hrv: -0.55,
        rhr: 0.45,
        sleepEfficiency: -0.20,
        sleepTimingVariability: -0.20,
      },
      majesticAgeMultiplier: 3.0,
      ageClampRange: 8,
      paceWeights: {
        slope: 0.20,
        deltaRb: 0.10,
      },
      ewmaAlpha: 0.10,
      illnessNightWeight: 0.25,
    };
  }

  /**
   * Calculate 28-day rolling baselines with EWMA
   */
  calculateBaselines(nights: MajesticNightData[]): MajesticBaselines {
    const validNights = nights.filter(night => night.isValid);
    const recentNights = validNights.slice(0, 28); // Last 28 nights
    
    if (recentNights.length < this.config.gating.minNightsForBaseline) {
      // Low quality baselines - use carry forward or defaults
      // Filter out zero values (0 means no data collected)
      const hrvValues = recentNights.map(n => n.hrv).filter(v => v > 0);
      const rhrValues = recentNights.map(n => n.rhr).filter(v => v > 0);
      
      console.log(`📊 Low quality baseline: ${recentNights.length} nights, ${hrvValues.length} with HRV, ${rhrValues.length} with RHR`);
      
      return {
        hrv28d: hrvValues.length > 0 ? this.calculateMedian(hrvValues) : 0,
        rhr28d: rhrValues.length > 0 ? this.calculateMedian(rhrValues) : 0,
        sleepEff28d: recentNights.length > 0 ? this.calculateMean(recentNights.map(n => n.sleepEfficiency)) : 85,
        stv28d: recentNights.length > 0 ? this.calculateSleepTimingVariability(recentNights) : 30,
        sleepOnsetMean: recentNights.length > 0 ? this.calculateMeanSleepOnset(recentNights) : '00:00:00',
        lastUpdated: new Date().toISOString(),
        isLowQuality: true,
        ewmaAlpha: this.config.ewmaAlpha,
      };
    }

    // Calculate robust baselines
    // Filter out zero values for HRV and RHR (0 means no data collected)
    const hrvValues = recentNights.map(n => n.hrv).filter(v => v > 0);
    const rhrValues = recentNights.map(n => n.rhr).filter(v => v > 0);
    const sleepEffValues = recentNights.map(n => n.sleepEfficiency);

    console.log(`📊 Baseline calculation: ${recentNights.length} nights, ${hrvValues.length} with HRV, ${rhrValues.length} with RHR`);

    return {
      hrv28d: hrvValues.length > 0 ? this.calculateMedian(hrvValues) : 0,
      rhr28d: rhrValues.length > 0 ? this.calculateMedian(rhrValues) : 0,
      sleepEff28d: this.calculateMean(sleepEffValues),
      stv28d: this.calculateSleepTimingVariability(recentNights),
      sleepOnsetMean: this.calculateMeanSleepOnset(recentNights),
      lastUpdated: new Date().toISOString(),
      isLowQuality: false,
      ewmaAlpha: this.config.ewmaAlpha,
    };
  }

  /**
   * Calculate sleep timing variability (STV) using MAD-based dispersion
   */
  private calculateSleepTimingVariability(nights: MajesticNightData[]): number {
    const onsetTimes = nights.map(n => this.timeToMinutes(n.sleepOnset));
    const wakeTimes = nights.map(n => this.timeToMinutes(n.sleepWake));
    
    const onsetMAD = this.calculateMAD(onsetTimes);
    const wakeMAD = this.calculateMAD(wakeTimes);
    
    // Convert MAD to SD-equivalent: SD ≈ 1.4826 * MAD
    const onsetSD = 1.4826 * onsetMAD;
    const wakeSD = 1.4826 * wakeMAD;
    
    // STV is the average of onset and wake variability
    return (onsetSD + wakeSD) / 2;
  }

  /**
   * Calculate mean sleep onset time from nights
   * Returns time in HH:MM:SS format
   */
  private calculateMeanSleepOnset(nights: MajesticNightData[]): string {
    if (nights.length === 0) {
      console.log('⚠️ [MajesticAge] No nights provided for sleep onset calculation');
      return '00:00:00';
    }

    // Convert all sleep onset times to minutes since midnight
    const validNights = nights.filter(n => n.sleepOnset && n.sleepOnset !== '00:00:00');
    const onsetTimesInMinutes = validNights.map(n => this.timeToMinutes(n.sleepOnset));

    console.log(`📊 [MajesticAge] Sleep Onset Calculation: ${validNights.length}/${nights.length} nights with valid sleep onset times`);
    
    if (onsetTimesInMinutes.length === 0) {
      console.log('⚠️ [MajesticAge] No valid sleep onset times found. Sample sleepOnset values:', 
        nights.slice(0, 3).map(n => n.sleepOnset));
      return '00:00:00';
    }

    // Calculate mean in minutes
    const meanMinutes = this.calculateMean(onsetTimesInMinutes);

    // Convert back to HH:MM:SS format
    const hours = Math.floor(meanMinutes / 60);
    const minutes = Math.floor(meanMinutes % 60);
    const seconds = Math.floor((meanMinutes % 1) * 60);

    const meanOnsetTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    console.log(`✅ [MajesticAge] Mean sleep onset calculated: ${meanOnsetTime} (from ${onsetTimesInMinutes.length} nights)`);
    
    return meanOnsetTime;
  }

  /**
   * Convert time string (HH:MM:SS) to minutes since midnight
   */
  private timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Calculate Median Absolute Deviation (MAD)
   */
  private calculateMAD(values: number[]): number {
    if (values.length === 0) return 0;
    
    const median = this.calculateMedian(values);
    const deviations = values.map(v => Math.abs(v - median));
    return this.calculateMedian(deviations);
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
   * Calculate mean of array
   */
  private calculateMean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  /**
   * Get population norms by sex and decade
   */
  getPopulationNorms(sex: Sex, age: number): PopulationNorms {
    const decade = Math.floor(age / 10) * 10;
    
    // Population norms based on research literature
    const normsBySexAndDecade: Record<Sex, Record<number, PopulationNorms>> = {
      male: {
        20: {
          sex: 'male',
          decade: 20,
          hrv: { mean: 42, std: 12 },
          rhr: { mean: 62, std: 8 },
          sleepEfficiency: { mean: 87, std: 6 },
          sleepTimingVariability: { mean: 25, std: 15 },
        },
        30: {
          sex: 'male',
          decade: 30,
          hrv: { mean: 38, std: 11 },
          rhr: { mean: 64, std: 8 },
          sleepEfficiency: { mean: 85, std: 7 },
          sleepTimingVariability: { mean: 28, std: 16 },
        },
        40: {
          sex: 'male',
          decade: 40,
          hrv: { mean: 35, std: 10 },
          rhr: { mean: 66, std: 9 },
          sleepEfficiency: { mean: 83, std: 8 },
          sleepTimingVariability: { mean: 32, std: 18 },
        },
        50: {
          sex: 'male',
          decade: 50,
          hrv: { mean: 32, std: 9 },
          rhr: { mean: 68, std: 10 },
          sleepEfficiency: { mean: 81, std: 9 },
          sleepTimingVariability: { mean: 35, std: 20 },
        },
        60: {
          sex: 'male',
          decade: 60,
          hrv: { mean: 29, std: 8 },
          rhr: { mean: 70, std: 11 },
          sleepEfficiency: { mean: 79, std: 10 },
          sleepTimingVariability: { mean: 38, std: 22 },
        },
        70: {
          sex: 'male',
          decade: 70,
          hrv: { mean: 26, std: 7 },
          rhr: { mean: 72, std: 12 },
          sleepEfficiency: { mean: 77, std: 11 },
          sleepTimingVariability: { mean: 42, std: 24 },
        },
        80: {
          sex: 'male',
          decade: 80,
          hrv: { mean: 23, std: 6 },
          rhr: { mean: 74, std: 13 },
          sleepEfficiency: { mean: 75, std: 12 },
          sleepTimingVariability: { mean: 45, std: 26 },
        },
      },
      female: {
        20: {
          sex: 'female',
          decade: 20,
          hrv: { mean: 45, std: 13 },
          rhr: { mean: 65, std: 9 },
          sleepEfficiency: { mean: 88, std: 5 },
          sleepTimingVariability: { mean: 22, std: 14 },
        },
        30: {
          sex: 'female',
          decade: 30,
          hrv: { mean: 41, std: 12 },
          rhr: { mean: 67, std: 9 },
          sleepEfficiency: { mean: 86, std: 6 },
          sleepTimingVariability: { mean: 25, std: 15 },
        },
        40: {
          sex: 'female',
          decade: 40,
          hrv: { mean: 37, std: 11 },
          rhr: { mean: 69, std: 10 },
          sleepEfficiency: { mean: 84, std: 7 },
          sleepTimingVariability: { mean: 28, std: 17 },
        },
        50: {
          sex: 'female',
          decade: 50,
          hrv: { mean: 33, std: 10 },
          rhr: { mean: 71, std: 11 },
          sleepEfficiency: { mean: 82, std: 8 },
          sleepTimingVariability: { mean: 32, std: 19 },
        },
        60: {
          sex: 'female',
          decade: 60,
          hrv: { mean: 30, std: 9 },
          rhr: { mean: 73, std: 12 },
          sleepEfficiency: { mean: 80, std: 9 },
          sleepTimingVariability: { mean: 35, std: 21 },
        },
        70: {
          sex: 'female',
          decade: 70,
          hrv: { mean: 27, std: 8 },
          rhr: { mean: 75, std: 13 },
          sleepEfficiency: { mean: 78, std: 10 },
          sleepTimingVariability: { mean: 38, std: 23 },
        },
        80: {
          sex: 'female',
          decade: 80,
          hrv: { mean: 24, std: 7 },
          rhr: { mean: 77, std: 14 },
          sleepEfficiency: { mean: 76, std: 11 },
          sleepTimingVariability: { mean: 42, std: 25 },
        },
      },
    };

    return normsBySexAndDecade[sex][decade] || normsBySexAndDecade[sex][70]; // Fallback to 70s
  }

  /**
   * Calculate z-scores for BAI components
   */
  calculateZScores(
    baselines: MajesticBaselines,
    norms: PopulationNorms,
    currentNight: MajesticNightData
  ): MajesticZScores {
    // HRV z-score (higher is better)
    const zHrv = this.clipZScore((currentNight.hrv - norms.hrv.mean) / norms.hrv.std);
    
    // RHR z-score (lower is better, so we negate)
    const zRhr = this.clipZScore((norms.rhr.mean - currentNight.rhr) / norms.rhr.std);
    
    // Sleep efficiency z-score (higher is better)
    const zSleepEff = this.clipZScore((currentNight.sleepEfficiency - norms.sleepEfficiency.mean) / norms.sleepEfficiency.std);
    
    // Sleep timing variability z-score (lower is better, so we negate)
    const zStv = this.clipZScore((norms.sleepTimingVariability.mean - baselines.stv28d) / norms.sleepTimingVariability.std);

    return {
      zHrv,
      zRhr,
      zSleepEff,
      zStv,
    };
  }

  /**
   * Clip z-score to [-3, +3] range
   */
  private clipZScore(z: number): number {
    return Math.max(-3, Math.min(3, z));
  }

  /**
   * Calculate Biological Autonomic Index (BAI)
   */
  calculateBAI(zScores: MajesticZScores): BAIComponents {
    const bai = 
      this.config.baiWeights.hrv * zScores.zHrv +
      this.config.baiWeights.rhr * zScores.zRhr +
      this.config.baiWeights.sleepEfficiency * zScores.zSleepEff +
      this.config.baiWeights.sleepTimingVariability * zScores.zStv;

    return {
      zScores,
      bai,
      lastCalculated: new Date().toISOString(),
    };
  }

  /**
   * Calculate Majestic Age with gating logic
   */
  calculateMajesticAge(
    chronologicalAge: number,
    bai: number,
    validNights: number
  ): MajesticAgeComponents {
    let status: MajesticAgeStatus = 'collecting_data';
    
    if (validNights >= this.config.gating.minNightsForAge) {
      status = 'stable';
    } else if (validNights >= 15) {
      status = 'provisional';
    }

    const majesticAge = chronologicalAge + this.config.majesticAgeMultiplier * bai;
    
    // Clamp to chronological age ± 8 years
    const clampedAge = Math.max(
      chronologicalAge - this.config.ageClampRange,
      Math.min(chronologicalAge + this.config.ageClampRange, majesticAge)
    );

    return {
      chronologicalAge,
      bai,
      majesticAge,
      clampedAge,
      status,
      validNights,
      lastCalculated: new Date().toISOString(),
    };
  }

  /**
   * Calculate Pace of Aging (hybrid model) with progressive unlocking
   */
  calculatePaceOfAging(
    nights30d: MajesticNightData[],
    nights90d: MajesticNightData[],
    baiHistory: number[]
  ): PaceComponents {
    const validNights30d = nights30d.filter(n => n.isValid).length;
    const validNights90d = nights90d.filter(n => n.isValid).length;
    
    let status: PaceStatus = 'collecting_data';
    let pace: number | null = null;

    if (validNights30d < this.config.gating.minNightsForPace) {
      return {
        baiSmoothed: 0,
        slope: 0,
        recent30: 0,
        longTermBaseline: 0,
        deltaRb: 0,
        pace: null,
        status: 'collecting_data',
        validNights30d,
        validNights90d,
        lastCalculated: new Date().toISOString(),
      };
    }

    // Calculate EWMA-smoothed BAI
    const baiSmoothed = this.calculateEWMA(baiHistory, this.config.ewmaAlpha);
    
    // Calculate robust slope (BAI_sm ~ time_years)
    const slope = this.calculateRobustSlope(baiHistory);
    
    // Calculate recent 30-day mean (≥20 nights)
    const recent30 = this.calculateRecentMean(nights30d, 20);
    
    // Calculate long-term baseline (≤90d, ≥60 nights)
    const longTermBaseline = this.calculateLongTermBaseline(nights90d, 60);
    
    const deltaRb = recent30 - longTermBaseline;

    // Progressive unlocking logic
    if (validNights30d >= 30 && validNights30d < 60) {
      // 30-59 nights: provisional pace
      pace = 1.0 + this.config.paceWeights.slope * slope;
      status = 'provisional';
    } else if (validNights30d >= 60 && validNights30d < 90) {
      // 60-89 nights: partial hybrid
      pace = 1.0 + this.config.paceWeights.slope * slope;
      if (validNights90d >= 60) {
        pace += 0.5 * this.config.paceWeights.deltaRb * deltaRb;
      }
      status = 'provisional';
    } else if (validNights90d >= 90) {
      // ≥90 nights: full hybrid
      pace = 1.0 + this.config.paceWeights.slope * slope + this.config.paceWeights.deltaRb * deltaRb;
      status = 'stable';
    }

    return {
      baiSmoothed,
      slope,
      recent30,
      longTermBaseline,
      deltaRb,
      pace,
      status,
      validNights30d,
      validNights90d,
      lastCalculated: new Date().toISOString(),
    };
  }

  /**
   * Calculate EWMA (Exponentially Weighted Moving Average)
   */
  private calculateEWMA(values: number[], alpha: number): number {
    if (values.length === 0) return 0;
    
    let ewma = values[0];
    for (let i = 1; i < values.length; i++) {
      ewma = alpha * values[i] + (1 - alpha) * ewma;
    }
    return ewma;
  }

  /**
   * Calculate robust slope using Theil-Sen estimator
   */
  private calculateRobustSlope(values: number[]): number {
    if (values.length < 2) return 0;
    
    const slopes: number[] = [];
    for (let i = 0; i < values.length; i++) {
      for (let j = i + 1; j < values.length; j++) {
        const slope = (values[j] - values[i]) / (j - i);
        slopes.push(slope);
      }
    }
    
    return slopes.length > 0 ? this.calculateMedian(slopes) : 0;
  }

  /**
   * Calculate recent mean with minimum nights requirement
   */
  private calculateRecentMean(nights: MajesticNightData[], minNights: number): number {
    const validNights = nights.filter(n => n.isValid);
    if (validNights.length < minNights) return 0;
    
    // This would need BAI values for each night - simplified for now
    return 0; // Placeholder
  }

  /**
   * Calculate long-term baseline with minimum nights requirement
   */
  private calculateLongTermBaseline(nights: MajesticNightData[], minNights: number): number {
    const validNights = nights.filter(n => n.isValid);
    if (validNights.length < minNights) return 0;
    
    // This would need BAI values for each night - simplified for now
    return 0; // Placeholder
  }

  /**
   * Detect illness-suspect nights
   */
  detectIllnessNights(nights: MajesticNightData[], personalBaselines: MajesticBaselines): MajesticNightData[] {
    return nights.map(night => {
      const isIllnessSuspect = 
        (night.rhr > personalBaselines.rhr28d + this.config.nightFilters.illnessRhrZThreshold * 10) ||
        (night.wristTemperature && night.wristTemperature > this.config.nightFilters.illnessTempThreshold) ||
        (night.sleepEfficiency < this.config.nightFilters.illnessSeThreshold * 100);

      return {
        ...night,
        isIllnessSuspect,
        weight: isIllnessSuspect ? this.config.illnessNightWeight : 1.0,
      };
    });
  }

  /**
   * Filter nights by minimum criteria
   */
  filterValidNights(nights: MajesticNightData[]): MajesticNightData[] {
    return nights.map(night => ({
      ...night,
      isValid: night.timeInBed >= this.config.nightFilters.minTimeInBed,
    }));
  }

  /**
   * Generate sample nights for testing when insufficient real data
   */
  static generateSampleNights(count: number): MajesticNightData[] {
    const nights: MajesticNightData[] = [];
    
    for (let i = 0; i < count; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      // Generate realistic sample data
      const baseHRV = 35 + Math.random() * 15; // 35-50ms
      const baseRHR = 55 + Math.random() * 10; // 55-65 bpm
      const sleepDuration = 7 + Math.random() * 1.5; // 7-8.5 hours
      const sleepEfficiency = 85 + Math.random() * 10; // 85-95%
      
      nights.push({
        date: dateStr,
        hrv: baseHRV,
        rhr: baseRHR,
        sleepEfficiency: sleepEfficiency,
        sleepOnset: '22:30:00',
        sleepWake: '07:00:00',
        timeInBed: sleepDuration * 60 + Math.random() * 30, // Add some variability
        wristTemperature: Math.random() * 0.5 - 0.25, // Small temperature delta
        isIllnessSuspect: false,
        weight: 1.0,
        isValid: true,
      });
    }
    
    return nights;
  }
}

export default new MajesticAgeService();
