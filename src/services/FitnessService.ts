/**
 * Fitness Service - VO₂ max-based fitness signal implementation
 * Measures aerobic capacity and cardiovascular fitness using Apple Watch VO₂ max
 */

import { 
  FitnessData, 
  FitnessComponents, 
  FitnessBand, 
  FitnessStatus, 
  FitnessBandInfo,
  VO2MaxSample,
  FitnessProjection,
  FunctionalBenchmark,
  ACSMPercentileData
} from '../types/health';

export class FitnessService {
  private static readonly EWMA_ALPHA = 0.25;
  private static readonly OUTLIER_THRESHOLD = 2; // 2σ threshold
  private static readonly MIN_SAMPLES_PROVISIONAL = 2;
  private static readonly MIN_SAMPLES_STABLE = 4;
  private static readonly DAYS_30 = 30;
  private static readonly DAYS_90 = 90;

  /**
   * Calculate fitness score from VO₂ max samples
   */
  static calculateFitnessScore(
    vo2MaxSamples: VO2MaxSample[],
    userAge: number,
    userSex: 'male' | 'female'
  ): FitnessData {
    // Filter valid samples
    const validSamples = this.filterValidSamples(vo2MaxSamples);
    
    // Get samples within time windows
    const samples30d = this.getSamplesInWindow(validSamples, this.DAYS_30);
    const samples90d = this.getSamplesInWindow(validSamples, this.DAYS_90);
    
    // Determine status based on sample count
    const status = this.determineStatus(samples30d.length, samples90d.length);
    
    // Calculate components
    const components = this.calculateComponents(
      samples30d, 
      samples90d, 
      userAge, 
      userSex, 
      status
    );
    
    // Generate projection
    const projection = this.generateProjection(
      components.vo2MaxSmoothed,
      userAge,
      userSex
    );
    
    // Generate functional benchmark
    const functionalBenchmark = this.generateFunctionalBenchmark(
      components.vo2MaxSmoothed,
      userAge,
      userSex
    );
    
    // Set flags
    const flags = {
      insufficientSamples: samples30d.length < this.MIN_SAMPLES_PROVISIONAL,
      invalidSourcesRemoved: vo2MaxSamples.length !== validSamples.length,
      outliersRemoved: validSamples.length !== samples30d.length,
      frozenGaps: status === 'frozen_due_to_gap'
    };
    
    return {
      vo2MaxSamples: validSamples,
      components,
      projection,
      functionalBenchmark,
      flags,
      lastUpdated: new Date().toISOString(),
      calculationVersion: '1.0.0'
    };
  }

  /**
   * Filter valid VO₂ max samples
   * Accepts samples from Apple Watch, Health app, or any valid source with valid values
   */
  private static filterValidSamples(samples: VO2MaxSample[]): VO2MaxSample[] {
    return samples.filter(sample => {
      // Guard against undefined source
      const source = (sample.source || '').toLowerCase();
      
      // Accept samples from Apple Watch, Health app, or any known valid source
      // Health app can also contain VO2Max data synced from Apple Watch
      const isValidSource = 
        source.includes('watch') || 
        source.includes('apple') || 
        source.includes('health') ||
        source === '' || // Allow empty/unknown sources if value is valid
        source === 'unknown';
      
      // Accept predicted tests (HealthKit returns numeric 2 for predicted)
      // Also accept unknown test types if source is valid (Health app may not have testType)
      const testType = String(sample.testType || '').toLowerCase();
      const isPredicted = 
        testType === 'predicted' || 
        testType === '2' || 
        testType === 'unknown' || 
        testType === ''; // Allow unknown/empty testType if source is valid
      
      // Physiologically valid VO2Max range
      const isValidValue = sample.value >= 15 && sample.value <= 80;
      
      // Log filtering decision for debugging
      const passes = isValidSource && isPredicted && isValidValue;
      if (!passes) {
        console.log(`   ❌ Filtered out sample: value=${sample.value}, source="${sample.source}", testType="${sample.testType}"`);
        console.log(`      isValidSource=${isValidSource}, isPredicted=${isPredicted}, isValidValue=${isValidValue}`);
      }
      
      return passes;
    });
  }

  /**
   * Get samples within specified day window
   */
  private static getSamplesInWindow(samples: VO2MaxSample[], days: number): VO2MaxSample[] {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    
    return samples.filter(sample => 
      new Date(sample.timestamp) >= cutoffDate
    );
  }

  /**
   * Determine fitness status based on sample availability
   */
  private static determineStatus(samples30d: number, samples90d: number): FitnessStatus {
    if (samples30d >= this.MIN_SAMPLES_STABLE && samples90d >= this.MIN_SAMPLES_STABLE) {
      return 'stable';
    } else if (samples30d >= this.MIN_SAMPLES_PROVISIONAL) {
      return 'provisional';
    } else {
      return 'collecting';
    }
  }

  /**
   * Calculate fitness components
   */
  private static calculateComponents(
    samples30d: VO2MaxSample[],
    samples90d: VO2MaxSample[],
    userAge: number,
    userSex: 'male' | 'female',
    status: FitnessStatus
  ): FitnessComponents {
    if (samples30d.length === 0) {
      return this.getDefaultComponents(status);
    }

    // Remove outliers using 90d median
    const median90d = this.calculateMedian(samples90d.map(s => s.value));
    const mad90d = this.calculateMAD(samples90d.map(s => s.value), median90d);
    const sd90d = mad90d * 1.4826;
    
    const filteredSamples = samples30d.filter(sample => 
      Math.abs(sample.value - median90d) <= this.OUTLIER_THRESHOLD * sd90d
    );

    if (filteredSamples.length === 0) {
      return this.getDefaultComponents(status);
    }

    // Get the latest reading (most recent by timestamp)
    const sortedByDate = [...filteredSamples].sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const vo2MaxRaw = sortedByDate[0].value; // Latest reading
    
    // vo2MaxSmoothed is same as raw (we want latest, not smoothed)
    const vo2MaxSmoothed = vo2MaxRaw;
    
    // Convert to ACSM percentile
    const acsmPercentile = this.convertToACSMPercentile(vo2MaxSmoothed, userAge, userSex);
    
    // Calculate fitness score (0-100)
    const fitnessScore = Math.max(0, Math.min(100, acsmPercentile));
    
    // Determine fitness band
    const fitnessBand = this.determineFitnessBand(fitnessScore);
    
    return {
      vo2MaxRaw,
      vo2MaxSmoothed,
      acsmPercentile,
      fitnessScore,
      fitnessBand,
      status,
      validSamples30d: filteredSamples.length,
      validSamples90d: samples90d.length,
      lastCalculated: new Date().toISOString()
    };
  }

  /**
   * Apply EWMA smoothing to VO₂ max values
   */
  private static applyEWMASmoothing(samples: VO2MaxSample[], alpha: number): number {
    if (samples.length === 0) return 0;
    
    // Sort by date (oldest first)
    const sortedSamples = [...samples].sort((a, b) => 
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    
    let smoothed = sortedSamples[0].value;
    
    for (let i = 1; i < sortedSamples.length; i++) {
      smoothed = alpha * sortedSamples[i].value + (1 - alpha) * smoothed;
    }
    
    return smoothed;
  }

  /**
   * Convert VO₂ max to ACSM percentile
   */
  private static convertToACSMPercentile(vo2Max: number, age: number, sex: 'male' | 'female'): number {
    const acsmData = this.getACSMData(age, sex);
    
    if (vo2Max <= acsmData.percentiles.p25) {
      return (vo2Max / acsmData.percentiles.p25) * 25;
    } else if (vo2Max <= acsmData.percentiles.p50) {
      return 25 + ((vo2Max - acsmData.percentiles.p25) / (acsmData.percentiles.p50 - acsmData.percentiles.p25)) * 25;
    } else if (vo2Max <= acsmData.percentiles.p75) {
      return 50 + ((vo2Max - acsmData.percentiles.p50) / (acsmData.percentiles.p75 - acsmData.percentiles.p50)) * 25;
    } else {
      return 75 + Math.min(25, ((vo2Max - acsmData.percentiles.p75) / (acsmData.percentiles.p90 - acsmData.percentiles.p75)) * 25);
    }
  }

  /**
   * Get ACSM percentile data for age/sex
   */
  private static getACSMData(age: number, sex: 'male' | 'female'): ACSMPercentileData {
    // Simplified ACSM data - in production, this would be a comprehensive lookup table
    const ageGroup = Math.floor(age / 10) * 10;
    
    if (sex === 'male') {
      switch (ageGroup) {
        case 20: return { age, sex, percentiles: { p25: 35, p50: 45, p75: 55, p90: 65 } };
        case 30: return { age, sex, percentiles: { p25: 32, p50: 42, p75: 52, p90: 62 } };
        case 40: return { age, sex, percentiles: { p25: 29, p50: 39, p75: 49, p90: 59 } };
        case 50: return { age, sex, percentiles: { p25: 26, p50: 36, p75: 46, p90: 56 } };
        case 60: return { age, sex, percentiles: { p25: 23, p50: 33, p75: 43, p90: 53 } };
        default: return { age, sex, percentiles: { p25: 25, p50: 35, p75: 45, p90: 55 } };
      }
    } else {
      switch (ageGroup) {
        case 20: return { age, sex, percentiles: { p25: 28, p50: 38, p75: 48, p90: 58 } };
        case 30: return { age, sex, percentiles: { p25: 25, p50: 35, p75: 45, p90: 55 } };
        case 40: return { age, sex, percentiles: { p25: 22, p50: 32, p75: 42, p90: 52 } };
        case 50: return { age, sex, percentiles: { p25: 19, p50: 29, p75: 39, p90: 49 } };
        case 60: return { age, sex, percentiles: { p25: 16, p50: 26, p75: 36, p90: 46 } };
        default: return { age, sex, percentiles: { p25: 20, p50: 30, p75: 40, p90: 50 } };
      }
    }
  }

  /**
   * Determine fitness band from score
   */
  private static determineFitnessBand(score: number): FitnessBand {
    if (score < 25) return 'Low';
    if (score < 50) return 'Fair';
    if (score < 75) return 'Good';
    return 'Excellent';
  }

  /**
   * Generate Best Path projection
   */
  private static generateProjection(
    currentVO2Max: number,
    currentAge: number,
    sex: 'male' | 'female'
  ): FitnessProjection {
    const years = 10;
    const ages = Array.from({ length: years + 1 }, (_, i) => currentAge + i);
    
    // Calculate Best Path gains based on baseline
    const baselineBand = this.determineFitnessBand(this.convertToACSMPercentile(currentVO2Max, currentAge, sex));
    const gains = this.getBestPathGains(baselineBand, sex);
    
    // Generate Best Path curve
    const bestPathVO2Max = ages.map(age => {
      const ageDiff = age - currentAge;
      const gain = gains * (ageDiff / years);
      return Math.min(currentVO2Max + gain, this.getGeneticCeiling(age, sex));
    });
    
    // Generate population average decline
    const populationAverage = ages.map(age => {
      const ageDiff = age - currentAge;
      const decline = ageDiff * 0.1; // ~1 point per decade
      return Math.max(currentVO2Max - decline, this.getACSMData(age, sex).percentiles.p25);
    });
    
    // Calculate band transitions
    const bandTransitions = this.calculateBandTransitions(ages, bestPathVO2Max, sex);
    
    return {
      currentAge,
      currentVO2Max,
      bestPath: {
        age: ages,
        vo2Max: bestPathVO2Max
      },
      populationAverage: {
        age: ages,
        vo2Max: populationAverage
      },
      bandTransitions
    };
  }

  /**
   * Get Best Path gains based on baseline band
   */
  private static getBestPathGains(baselineBand: FitnessBand, sex: 'male' | 'female'): number {
    const baseGains = {
      'Low': sex === 'male' ? 18 : 15,
      'Fair': sex === 'male' ? 13 : 12,
      'Good': sex === 'male' ? 8 : 7,
      'Excellent': sex === 'male' ? 4 : 3
    };
    
    return baseGains[baselineBand];
  }

  /**
   * Get genetic ceiling for age/sex
   */
  private static getGeneticCeiling(age: number, sex: 'male' | 'female'): number {
    const baseCeiling = sex === 'male' ? 65 : 55;
    const agePenalty = Math.max(0, (age - 30) * 0.2);
    return Math.max(baseCeiling - agePenalty, sex === 'male' ? 45 : 35);
  }

  /**
   * Calculate band transitions for projection
   */
  private static calculateBandTransitions(
    ages: number[],
    vo2MaxValues: number[],
    sex: 'male' | 'female'
  ): { age: number; band: FitnessBand }[] {
    const transitions: { age: number; band: FitnessBand }[] = [];
    let currentBand: FitnessBand | null = null;
    
    for (let i = 0; i < ages.length; i++) {
      const percentile = this.convertToACSMPercentile(vo2MaxValues[i], ages[i], sex);
      const band = this.determineFitnessBand(percentile);
      
      if (band !== currentBand) {
        transitions.push({ age: ages[i], band });
        currentBand = band;
      }
    }
    
    return transitions;
  }

  /**
   * Generate functional benchmark zones
   */
  private static generateFunctionalBenchmark(
    vo2Max: number,
    age: number,
    sex: 'male' | 'female'
  ): FunctionalBenchmark {
    const acsmData = this.getACSMData(age, sex);
    
    return {
      easy: {
        minVO2Max: acsmData.percentiles.p75,
        maxVO2Max: acsmData.percentiles.p90,
        description: 'Task feels natural and steady'
      },
      someEffort: {
        minVO2Max: acsmData.percentiles.p50,
        maxVO2Max: acsmData.percentiles.p75,
        description: 'Noticeable exertion, but manageable'
      },
      strenuous: {
        minVO2Max: acsmData.percentiles.p25,
        maxVO2Max: acsmData.percentiles.p50,
        description: 'Task feels tough, may require breaks or lighter loads'
      }
    };
  }

  /**
   * Get default components for insufficient data
   */
  private static getDefaultComponents(status: FitnessStatus): FitnessComponents {
    return {
      vo2MaxRaw: 0,
      vo2MaxSmoothed: 0,
      acsmPercentile: 0,
      fitnessScore: 0,
      fitnessBand: 'Low',
      status,
      validSamples30d: 0,
      validSamples90d: 0,
      lastCalculated: new Date().toISOString()
    };
  }

  /**
   * Calculate median of array
   */
  private static calculateMedian(values: number[]): number {
    if (values.length === 0) return 0;
    
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    
    return sorted.length % 2 === 0 
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  /**
   * Calculate Median Absolute Deviation
   */
  private static calculateMAD(values: number[], median: number): number {
    if (values.length === 0) return 0;
    
    const deviations = values.map(v => Math.abs(v - median));
    return this.calculateMedian(deviations);
  }

  /**
   * Get fitness band information
   */
  static getFitnessBandInfo(band: FitnessBand): FitnessBandInfo {
    const bandInfo: Record<FitnessBand, FitnessBandInfo> = {
      'Low': {
        band: 'Low',
        range: [0, 39],
        meaning: 'Build aerobic base.',
        color: '#FF6B6B'
      },
      'Fair': {
        band: 'Fair',
        range: [40, 59],
        meaning: 'Developing endurance — keep consistent.',
        color: '#FFD93D'
      },
      'Good': {
        band: 'Good',
        range: [60, 79],
        meaning: 'Solid fitness foundation.',
        color: '#6BCF7F'
      },
      'Excellent': {
        band: 'Excellent',
        range: [80, 100],
        meaning: 'Strong cardiovascular health.',
        color: '#4ECDC4'
      }
    };
    
    return bandInfo[band];
  }

  /**
   * Generate sample VO₂ max data for testing
   */
  static generateSampleVO2MaxData(count: number = 10): VO2MaxSample[] {
    const samples: VO2MaxSample[] = [];
    const baseVO2Max = 35 + Math.random() * 20; // 35-55 range
    
    for (let i = 0; i < count; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i * 7); // Weekly samples
      
      const variation = (Math.random() - 0.5) * 5; // ±2.5 variation
      const value = Math.max(20, Math.min(70, baseVO2Max + variation));
      
      samples.push({
        value: Math.round(value * 10) / 10,
        timestamp: date.toISOString(),
        source: 'Apple Watch',
        testType: 'predicted'
      });
    }
    
    return samples;
  }
}


