import {
  StabilityData,
  StabilityScoreComponents,
  StabilityInstabilityScores,
  StabilityWindowStats,
  StabilityNightData,
  StabilityBand,
  StabilityStatus,
  StabilityConfig,
} from '../types/health';
import { STABILITY_CONFIG } from '../constants/healthConstants';

/**
 * Health Stability Monitor Service
 * 
 * Implements the complete stability calculation pipeline:
 * 1. Robust statistics (MAD → SD conversion)
 * 2. Variability measures (CV, RSD, STV)
 * 3. Out-of-range detection
 * 4. Instability score calculations
 * 5. EWMA smoothing
 * 6. Band classification
 * 7. Gating logic
 */
export class HealthStabilityService {
  private static readonly VERSION = '1.0.0';
  private static readonly config: StabilityConfig = STABILITY_CONFIG;

  /**
   * Calculate complete stability score from raw stability data
   */
  static calculateStabilityScore(data: StabilityData): StabilityScoreComponents {
    try {
      // Calculate window statistics for both 30d and 90d (pass baselines for fallback)
      const stats30d = this.calculateWindowStats(data.nights30d, 30, data.personalBaselines);
      const stats90d = this.calculateWindowStats(data.nights90d, 90, data.personalBaselines);

      // Store the calculated stats back into StabilityData so components can access them
      data.windowStats30d = stats30d as any;
      data.windowStats90d = stats90d as any;

      // Calculate instability scores
      const instabilityScores = this.calculateInstabilityScores(stats30d, data.personalBaselines);

      // Calculate weighted instability index
      const instabilityIndex = this.calculateInstabilityIndex(instabilityScores);

      // Apply EWMA smoothing
      const ewmaInstability = this.applyEWMASmoothing(instabilityIndex);

      // Calculate final stability score
      const stabilityScore = Math.round(100 * (1 - ewmaInstability));

      // Determine band and status
      const stabilityBand = this.determineStabilityBand(stabilityScore);
      const status = this.determineStabilityStatus(stats30d, stats90d);

      // Calculate trends
      const trend30d = this.calculateTrend(stats30d, stats90d, 30);
      const trend90d = this.calculateTrend(stats30d, stats90d, 90);

      return {
        instabilityScores,
        instabilityIndex,
        ewmaInstability,
        stabilityScore,
        stabilityBand,
        status,
        isProvisional: status === 'provisional',
        validNights30d: stats30d.validNights,
        validNights90d: stats90d.validNights,
        missingNights: stats30d.missingNights,
        trend30d,
        trend90d,
        lastCalculated: new Date().toISOString(),
        calculationVersion: this.VERSION,
      };
    } catch (error) {
      console.error('Error calculating stability score:', error);
      return this.createFallbackStabilityScore();
    }
  }

  /**
   * Calculate robust window statistics using MAD-based approach
   */
  private static calculateWindowStats(nights: StabilityNightData[], windowDays: number, personalBaselines?: StabilityData['personalBaselines']): StabilityWindowStats {
    const validNights = nights.filter(night => night.timeInBed >= this.config.minTimeInBed);
    const missingNights = windowDays - validNights.length;

    if (validNights.length === 0) {
      // If no valid nights, create empty stats but allow fallback to baselines
      const emptyStats = this.createEmptyWindowStats(windowDays, missingNights);
      
      // Fallback: Use baseline values if available (for HRV display when nights are empty)
      if (personalBaselines && personalBaselines.hrvMean > 0) {
        console.log(`📊 [HealthStabilityService] No valid nights, using baseline HRV as fallback: ${personalBaselines.hrvMean.toFixed(1)}ms`);
        emptyStats.hrvMedian = personalBaselines.hrvMean; // Use mean as median approximation
        emptyStats.hrvSD = personalBaselines.hrvSD;
        // Calculate MAD approximation from SD (MAD ≈ 0.67 * SD for normal distribution)
        emptyStats.hrvMAD = personalBaselines.hrvSD * 0.67;
      }
      
      if (personalBaselines && personalBaselines.rhrMean > 0) {
        console.log(`📊 [HealthStabilityService] No valid nights, using baseline RHR as fallback: ${personalBaselines.rhrMean.toFixed(1)}bpm`);
        emptyStats.rhrMedian = personalBaselines.rhrMean;
        emptyStats.rhrSD = personalBaselines.rhrSD;
        emptyStats.rhrMAD = personalBaselines.rhrSD * 0.67;
      } else {
        console.warn(`⚠️ [HealthStabilityService] No valid nights AND no RHR baseline (rhrMean=${personalBaselines?.rhrMean || 0})`);
      }
      
      if (personalBaselines && personalBaselines.seMean > 0) {
        // Cap SE at 100% (efficiency can't be > 100%)
        const cappedSE = Math.min(100, personalBaselines.seMean);
        console.log(`📊 [HealthStabilityService] No valid nights, using baseline SE as fallback: ${cappedSE.toFixed(1)}% (original: ${personalBaselines.seMean.toFixed(1)}%)`);
        emptyStats.seMedian = cappedSE;
        emptyStats.seMean = cappedSE; // Use same value for mean as median for consistency
        emptyStats.seSD = personalBaselines.seSD;
        emptyStats.seMAD = personalBaselines.seSD * 0.67;
      } else {
        console.warn(`⚠️ [HealthStabilityService] No valid nights AND no SE baseline (seMean=${personalBaselines?.seMean || 0})`);
      }
      
      return emptyStats;
    }

    // Extract metrics arrays
    const allHrvValues = validNights.map(night => night.hrv);
    const hrvValues = allHrvValues.filter(val => val > 0);
    const rhrValues = validNights.map(night => night.rhr).filter(val => val > 0);
    const seValues = validNights.map(night => night.sleepEfficiency).filter(val => val > 0);
    const onsetTimes = validNights.map(night => this.parseTimeToMinutes(night.sleepOnset));
    const wakeTimes = validNights.map(night => this.parseTimeToMinutes(night.sleepWake));

    console.log(`📊 [HealthStabilityService] calculateWindowStats: ${validNights.length} valid nights`);
    console.log(`📊 [HealthStabilityService] HRV values: ${allHrvValues.length} total, ${hrvValues.length} > 0`);
    if (hrvValues.length > 0) {
      console.log(`📊 [HealthStabilityService] HRV range: ${Math.min(...hrvValues).toFixed(1)}-${Math.max(...hrvValues).toFixed(1)} ms`);
    } else {
      console.warn(`⚠️ [HealthStabilityService] No HRV values > 0 found! All HRV values:`, allHrvValues.slice(0, 10));
    }

    // Calculate robust statistics
    const hrvStats = this.calculateRobustStats(hrvValues);
    const rhrStats = this.calculateRobustStats(rhrValues);
    const seStats = this.calculateRobustStats(seValues);
    
    console.log(`📊 [HealthStabilityService] HRV stats: median=${hrvStats.median.toFixed(1)}ms, SD=${hrvStats.sd.toFixed(1)}, MAD=${hrvStats.mad.toFixed(1)}`);

    // Calculate sleep timing variability (STV)
    const sleepTimingVariability = this.calculateSleepTimingVariability(onsetTimes, wakeTimes);

    // Calculate week-to-week swing (pass nights array for proper date-based grouping)
    const weekToWeekSwing = this.calculateWeekToWeekSwing(validNights);

    // Calculate out-of-range metrics
    const { outOfRangeNights, multiSignalDisruptions } = this.calculateOutOfRangeMetrics(
      validNights,
      hrvStats,
      rhrStats,
      seStats
    );

    const orr30 = outOfRangeNights / validNights.length;
    const msd30 = multiSignalDisruptions / validNights.length;

    // Calculate mean for sleep efficiency (for consistency with Majestic Age)
    const seMean = seValues.length > 0 
      ? seValues.reduce((sum, val) => sum + val, 0) / seValues.length 
      : 0;

    return {
      windowDays,
      validNights: validNights.length,
      missingNights,
      hrvMedian: hrvStats.median,
      hrvMAD: hrvStats.mad,
      hrvSD: hrvStats.sd,
      rhrMedian: rhrStats.median,
      rhrMAD: rhrStats.mad,
      rhrSD: rhrStats.sd,
      seMedian: seStats.median,
      seMean: seMean, // Added for consistency with Majestic Age
      seMAD: seStats.mad,
      seSD: seStats.sd,
      sleepTimingVariability,
      weeklyHrvSD: weekToWeekSwing.hrvSD,
      weeklyRhrSD: weekToWeekSwing.rhrSD,
      weekToWeekSwing: weekToWeekSwing.average,
      outOfRangeNights,
      multiSignalDisruptions,
      orr30,
      msd30,
    };
  }

  /**
   * Calculate robust statistics (median, MAD, SD) for an array of values
   */
  private static calculateRobustStats(values: number[]): { median: number; mad: number; sd: number } {
    if (values.length === 0) {
      return { median: 0, mad: 0, sd: 0 };
    }

    // Calculate median
    const sorted = [...values].sort((a, b) => a - b);
    const median = sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

    // Calculate MAD (Median Absolute Deviation)
    const deviations = values.map(val => Math.abs(val - median));
    const mad = this.calculateMedian(deviations);

    // Convert MAD to SD using factor 1.4826
    const sd = this.config.madToSdFactor * mad;

    return { median, mad, sd };
  }

  /**
   * Calculate median of an array
   */
  private static calculateMedian(values: number[]): number {
    if (values.length === 0) return 0;
    
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];
  }

  /**
   * Calculate sleep timing variability (STV) - MAD of onset & wake times
   */
  private static calculateSleepTimingVariability(onsetTimes: number[], wakeTimes: number[]): number {
    if (onsetTimes.length === 0 || wakeTimes.length === 0) return 0;

    // Calculate MAD for onset times
    const onsetMedian = this.calculateMedian(onsetTimes);
    const onsetDeviations = onsetTimes.map(time => Math.abs(time - onsetMedian));
    const onsetMAD = this.calculateMedian(onsetDeviations);

    // Calculate MAD for wake times
    const wakeMedian = this.calculateMedian(wakeTimes);
    const wakeDeviations = wakeTimes.map(time => Math.abs(time - wakeMedian));
    const wakeMAD = this.calculateMedian(wakeDeviations);

    // Return average MAD in minutes
    return (onsetMAD + wakeMAD) / 2;
  }

  /**
   * Calculate week-to-week swing (SD of weekly means)
   * Groups nights by actual calendar weeks and calculates the standard deviation
   * of weekly means for HRV and RHR to measure week-to-week variability
   */
  private static calculateWeekToWeekSwing(nights: StabilityNightData[]): {
    hrvSD: number;
    rhrSD: number;
    average: number;
  } {
    if (!nights || nights.length === 0) {
      return { hrvSD: 0, rhrSD: 0, average: 0 };
    }

    // Sort nights by date (newest first, then reverse to oldest first)
    const sortedNights = [...nights]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .reverse();

    // Group nights by calendar week (starting from Monday)
    const weeksMap = new Map<string, StabilityNightData[]>();
    
    sortedNights.forEach(night => {
      const date = new Date(night.date);
      const weekKey = this.getWeekKey(date);
      
      if (!weeksMap.has(weekKey)) {
        weeksMap.set(weekKey, []);
      }
      weeksMap.get(weekKey)!.push(night);
    });

    // Calculate weekly means for HRV and RHR
    const hrvWeeklyMeans: number[] = [];
    const rhrWeeklyMeans: number[] = [];
    const weekDetails: Array<{ weekKey: string; hrvCount: number; rhrCount: number; nights: number }> = [];

    weeksMap.forEach((weekNights, weekKey) => {
      const hrvValues = weekNights.filter(n => n.hrv > 0).map(n => n.hrv);
      const rhrValues = weekNights.filter(n => n.rhr > 0).map(n => n.rhr);

      weekDetails.push({
        weekKey,
        hrvCount: hrvValues.length,
        rhrCount: rhrValues.length,
        nights: weekNights.length,
      });

      if (hrvValues.length > 0) {
        const weeklyMean = hrvValues.reduce((sum, val) => sum + val, 0) / hrvValues.length;
        hrvWeeklyMeans.push(weeklyMean);
      }

      if (rhrValues.length > 0) {
        const weeklyMean = rhrValues.reduce((sum, val) => sum + val, 0) / rhrValues.length;
        rhrWeeklyMeans.push(weeklyMean);
      }
    });

    // Need at least 2 weeks with values to calculate SD
    const hrvSD = hrvWeeklyMeans.length >= 2 ? this.calculateStandardDeviation(hrvWeeklyMeans) : 0;
    const rhrSD = rhrWeeklyMeans.length >= 2 ? this.calculateStandardDeviation(rhrWeeklyMeans) : 0;

    console.log(`📊 [HealthStabilityService] Week-to-week swing: ${weeksMap.size} calendar weeks analyzed`);
    weeksMap.forEach((weekNights, weekKey) => {
      const hrvValues = weekNights.filter(n => n.hrv > 0).map(n => n.hrv);
      const rhrValues = weekNights.filter(n => n.rhr > 0).map(n => n.rhr);
      const hrvMean = hrvValues.length > 0 
        ? (hrvValues.reduce((sum, val) => sum + val, 0) / hrvValues.length).toFixed(1)
        : 'N/A';
      const rhrMean = rhrValues.length > 0
        ? (rhrValues.reduce((sum, val) => sum + val, 0) / rhrValues.length).toFixed(1)
        : 'N/A';
      console.log(`   Week ${weekKey}: ${weekNights.length} nights, HRV: ${hrvValues.length} values (mean: ${hrvMean}ms), RHR: ${rhrValues.length} values (mean: ${rhrMean}bpm)`);
    });
    
    console.log(`📊 [HealthStabilityService] Weekly means: HRV=${hrvWeeklyMeans.length} weeks, RHR=${rhrWeeklyMeans.length} weeks`);
    
    if (hrvWeeklyMeans.length >= 2) {
      console.log(`📊 [HealthStabilityService] HRV weekly means: [${hrvWeeklyMeans.map(m => m.toFixed(1)).join(', ')}] ms, SD: ${hrvSD.toFixed(2)}`);
    } else if (hrvWeeklyMeans.length === 1) {
      console.warn(`⚠️ [HealthStabilityService] Only 1 week with HRV data - need at least 2 weeks to calculate week-to-week swing`);
    }
    
    if (rhrWeeklyMeans.length >= 2) {
      console.log(`📊 [HealthStabilityService] RHR weekly means: [${rhrWeeklyMeans.map(m => m.toFixed(1)).join(', ')}] bpm, SD: ${rhrSD.toFixed(2)}`);
    } else if (rhrWeeklyMeans.length === 1) {
      console.warn(`⚠️ [HealthStabilityService] Only 1 week with RHR data - need at least 2 weeks to calculate week-to-week swing`);
    }
    
    if (weeksMap.size < 2) {
      console.warn(`⚠️ [HealthStabilityService] Insufficient calendar weeks (${weeksMap.size}) - need at least 2 weeks of data`);
    }

    return {
      hrvSD,
      rhrSD,
      average: hrvWeeklyMeans.length >= 2 && rhrWeeklyMeans.length >= 2 
        ? (hrvSD + rhrSD) / 2 
        : hrvWeeklyMeans.length >= 2 
          ? hrvSD 
          : rhrWeeklyMeans.length >= 2 
            ? rhrSD 
            : 0,
    };
  }

  /**
   * Get a week key for grouping nights by calendar week
   * Week starts on Monday (ISO 8601 standard)
   */
  private static getWeekKey(date: Date): string {
    // Create a copy to avoid mutating the original
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    
    // Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    const dayOfWeek = d.getDay();
    
    // Calculate days to subtract to get to Monday (start of week)
    // If Sunday (0), subtract 6 days to get to previous Monday
    // Otherwise subtract (dayOfWeek - 1) to get to Monday
    const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    d.setDate(d.getDate() - daysToMonday);
    
    // Return YYYY-WW format (year and week number)
    const year = d.getFullYear();
    const weekNumber = this.getWeekNumber(d);
    return `${year}-W${weekNumber.toString().padStart(2, '0')}`;
  }

  /**
   * Get ISO week number for a date
   */
  private static getWeekNumber(date: Date): number {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const week1 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
  }

  /**
   * Calculate standard deviation
   */
  private static calculateStandardDeviation(values: number[]): number {
    if (values.length === 0) return 0;
    
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  /**
   * Calculate out-of-range metrics using personal baselines
   */
  private static calculateOutOfRangeMetrics(
    nights: StabilityNightData[],
    hrvStats: { median: number; sd: number },
    rhrStats: { median: number; sd: number },
    seStats: { median: number; sd: number }
  ): { outOfRangeNights: number; multiSignalDisruptions: number } {
    let outOfRangeNights = 0;
    let multiSignalDisruptions = 0;

    nights.forEach(night => {
      let metricsOutOfRange = 0;

      // Check HRV
      if (night.hrv > 0 && hrvStats.sd > 0) {
        const hrvZ = Math.abs((night.hrv - hrvStats.median) / hrvStats.sd);
        if (hrvZ > this.config.outOfRangeThreshold) metricsOutOfRange++;
      }

      // Check RHR
      if (night.rhr > 0 && rhrStats.sd > 0) {
        const rhrZ = Math.abs((night.rhr - rhrStats.median) / rhrStats.sd);
        if (rhrZ > this.config.outOfRangeThreshold) metricsOutOfRange++;
      }

      // Check Sleep Efficiency
      if (night.sleepEfficiency > 0 && seStats.sd > 0) {
        const seZ = Math.abs((night.sleepEfficiency - seStats.median) / seStats.sd);
        if (seZ > this.config.outOfRangeThreshold) metricsOutOfRange++;
      }

      if (metricsOutOfRange > 0) {
        outOfRangeNights++;
        if (metricsOutOfRange >= 2) {
          multiSignalDisruptions++;
        }
      }
    });

    return { outOfRangeNights, multiSignalDisruptions };
  }

  /**
   * Calculate individual instability scores (0-1)
   */
  private static calculateInstabilityScores(
    stats: StabilityWindowStats,
    baselines: StabilityData['personalBaselines']
  ): StabilityInstabilityScores {
    console.log(`📊 [HealthStabilityService] calculateInstabilityScores: HRV median=${stats.hrvMedian.toFixed(1)}, HRV SD=${stats.hrvSD.toFixed(1)}`);
    
    // HRV variability (CV)
    const hrvCV = stats.hrvMedian > 0 ? stats.hrvSD / stats.hrvMedian : 0;
    const hrvVariability = Math.min(hrvCV / this.config.variabilityThresholds.hrvMaxCV, 1);
    
    console.log(`📊 [HealthStabilityService] HRV variability calculation: CV=${hrvCV.toFixed(3)}, variability=${hrvVariability.toFixed(3)} (threshold=${this.config.variabilityThresholds.hrvMaxCV})`);

    // RHR variability (RSD)
    const rhrRSD = stats.rhrMedian > 0 ? stats.rhrSD / stats.rhrMedian : 0;
    const rhrVariability = Math.min(rhrRSD / this.config.variabilityThresholds.rhrMaxRSD, 1);

    // Sleep efficiency variability (CV)
    const seCV = stats.seMedian > 0 ? stats.seSD / stats.seMedian : 0;
    const seVariability = Math.min(seCV / this.config.variabilityThresholds.seMaxCV, 1);

    // Sleep timing variability
    const sleepTimingVariability = Math.min(
      stats.sleepTimingVariability / this.config.variabilityThresholds.stvMaxMinutes,
      1
    );

    // Week-to-week swing (logistic transform)
    const weekToWeekSwing = this.logisticTransform(stats.weekToWeekSwing);

    // Out-of-range nights
    const outOfRangeNights = Math.min(
      stats.orr30 / this.config.variabilityThresholds.orrMaxFraction,
      1
    );

    // Multi-signal disruptions
    const multiSignalDisruptions = Math.min(
      stats.msd30 / this.config.variabilityThresholds.msdMaxFraction,
      1
    );

    return {
      hrvVariability,
      rhrVariability,
      seVariability,
      sleepTimingVariability,
      weekToWeekSwing,
      outOfRangeNights,
      multiSignalDisruptions,
    };
  }

  /**
   * Calculate weighted instability index
   */
  private static calculateInstabilityIndex(scores: StabilityInstabilityScores): number {
    const weights = this.config.weights;
    
    return (
      weights.hrvVariability * scores.hrvVariability +
      weights.rhrVariability * scores.rhrVariability +
      weights.seVariability * scores.seVariability +
      weights.sleepTimingVariability * scores.sleepTimingVariability +
      weights.weekToWeekSwing * scores.weekToWeekSwing +
      weights.outOfRangeNights * scores.outOfRangeNights +
      weights.multiSignalDisruptions * scores.multiSignalDisruptions
    );
  }

  /**
   * Apply EWMA smoothing to instability index
   */
  private static applyEWMASmoothing(instabilityIndex: number): number {
    // For now, return the raw instability index
    // In a full implementation, this would maintain state and apply EWMA smoothing
    // EWMA(t) = α * current + (1 - α) * EWMA(t-1)
    return instabilityIndex;
  }

  /**
   * Determine stability band based on score
   */
  private static determineStabilityBand(score: number): StabilityBand {
    if (score >= this.config.bandThresholds.stable[0]) return 'Stable';
    if (score >= this.config.bandThresholds.watchlist[0]) return 'Watchlist';
    return 'Variable';
  }

  /**
   * Determine stability status based on data availability
   */
  private static determineStabilityStatus(
    stats30d: StabilityWindowStats,
    stats90d: StabilityWindowStats
  ): StabilityStatus {
    const validNights = stats30d.validNights;
    const missingNights = stats30d.missingNights;

    if (validNights < this.config.gating.minNightsProvisional) {
      return 'collecting_data';
    }

    if (missingNights >= this.config.gating.maxMissingNights) {
      return 'frozen_due_to_gap';
    }

    if (validNights < this.config.gating.minNightsStable) {
      return 'provisional';
    }

    return 'stable';
  }

  /**
   * Calculate trend between windows
   */
  private static calculateTrend(
    stats30d: StabilityWindowStats,
    stats90d: StabilityWindowStats,
    windowDays: number
  ): number {
    // Simple trend calculation - could be enhanced with more sophisticated methods
    if (windowDays === 30) {
      return stats30d.validNights - stats90d.validNights;
    }
    return 0;
  }

  /**
   * Parse time string to minutes since midnight
   */
  private static parseTimeToMinutes(timeString: string): number {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Logistic transform for week-to-week swing
   */
  private static logisticTransform(value: number): number {
    // Simple logistic transform - could be enhanced with more sophisticated methods
    return 1 / (1 + Math.exp(-value));
  }

  /**
   * Create empty window stats for edge cases
   */
  private static createEmptyWindowStats(windowDays: number, missingNights: number): StabilityWindowStats {
    return {
      windowDays,
      validNights: 0,
      missingNights,
      hrvMedian: 0,
      hrvMAD: 0,
      hrvSD: 0,
      rhrMedian: 0,
      rhrMAD: 0,
      rhrSD: 0,
      seMedian: 0,
      seMean: 0, // Added for consistency with Majestic Age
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
    };
  }

  /**
   * Create fallback stability score for error cases
   */
  private static createFallbackStabilityScore(): StabilityScoreComponents {
    return {
      instabilityScores: {
        hrvVariability: 0,
        rhrVariability: 0,
        seVariability: 0,
        sleepTimingVariability: 0,
        weekToWeekSwing: 0,
        outOfRangeNights: 0,
        multiSignalDisruptions: 0,
      },
      instabilityIndex: 0,
      ewmaInstability: 0,
      stabilityScore: 0,
      stabilityBand: 'Variable',
      status: 'collecting_data',
      isProvisional: true,
      validNights30d: 0,
      validNights90d: 0,
      missingNights: 0,
      trend30d: 0,
      trend90d: 0,
      lastCalculated: new Date().toISOString(),
      calculationVersion: this.VERSION,
    };
  }

  /**
   * Detect illness-suspect nights based on RHR, temperature, and sleep efficiency
   */
  static detectIllnessNights(nights: StabilityNightData[]): StabilityNightData[] {
    return nights.map(night => {
      // Calculate z-scores (simplified - would need proper baseline calculation)
      const rhrZ = 0; // Would calculate from personal baseline
      const tempZ = 0; // Would calculate from personal baseline
      
      const isIllnessSuspect = (
        (rhrZ > this.config.illnessRhrZThreshold || 
         (night.wristTemperature && Math.abs(night.wristTemperature) > this.config.illnessTempThreshold)) &&
        night.sleepEfficiency < this.config.illnessSeThreshold
      );

      return {
        ...night,
        isIllnessSuspect,
        weight: isIllnessSuspect ? this.config.illnessNightWeight : 1.0,
      };
    });
  }

  /**
   * Validate stability data quality
   */
  static validateDataQuality(data: StabilityData): StabilityData['dataQuality'] {
    const totalNights = data.nights30d.length;
    const validNights = data.nights30d.filter(night => night.timeInBed >= this.config.minTimeInBed).length;
    const dataAvailability = totalNights > 0 ? validNights / totalNights : 0;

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
}


