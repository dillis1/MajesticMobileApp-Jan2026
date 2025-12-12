/**
 * Stress Service v1.3 - Oura-like stress calculation with 3-day rolling baseline
 * Implements the v1.3 algorithm with 3-day rolling median baselines, daily normalization, and asymmetric smoothing
 */

export interface StressV1_3Inputs {
  HR_now: number; // Current heart rate
  RMSSD_5min: number; // RMSSD over last 5-minute window
  Temp_now: number; // Current peripheral/skin temperature
  Temp_base: number; // Multi-day rolling average peripheral temperature
  motionIndex: number; // Movement index (0 = still, 1 = active)
  isAwake: boolean; // Boolean sleep/wake classification
}

export interface StressV1_3HistoricalDataPoint {
  timestamp: number; // Unix timestamp in milliseconds
  HR: number;
  RMSSD: number;
}

export interface StressV1_3Baselines {
  HR_baseline: number | null;
  RMSSD_baseline: number | null;
  historicalData: StressV1_3HistoricalDataPoint[]; // Last 3 days of data
  HR_rest_longterm?: number; // Optional initialization
  RMSSD_longterm?: number; // Optional initialization
}

export interface StressV1_3State {
  baselines: StressV1_3Baselines;
  dailyStats: {
    rawValues: number[];
  };
  prevScore: number | null;
  daysSinceStart: number;
}

export interface StressV1_3CalculationResult {
  S_raw: number; // Raw physiological stress index
  S_scaled: number; // Daily normalized score
  S_smoothed: number; // Asymmetrically smoothed final score
  breakdown: {
    HR_ratio: number;
    h: number; // HR stress component
    v: number; // RMSSD collapse component
    tC: number; // Temperature stress component
    median: number;
    iqr: number;
    z: number;
    L: number;
    HR_baseline: number;
    RMSSD_baseline: number;
    dataPointsUsed: number; // Number of data points in 3-day window
  };
  gated: boolean;
  gateReason?: 'asleep' | 'motion';
  dataQuality: {
    passed: boolean;
    issues: string[];
  };
}

export class StressServiceV1_3 {
  // Constants
  private static readonly ALPHA_UP = 0.10;
  private static readonly ALPHA_DOWN = 0.20;
  private static readonly MOTION_THRESHOLD = 0.20;
  private static readonly K_NORMALIZATION = 1.4;
  private static readonly HRV_WEIGHT = 26;
  private static readonly HR_WEIGHT = 12;
  private static readonly TEMP_WEIGHT = 3;
  private static readonly ROLLING_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // 3 days in milliseconds

  /**
   * Sigmoid function
   */
  private static sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
  }

  /**
   * Calculate percentile (simple implementation)
   */
  private static percentile(sortedArray: number[], p: number): number {
    if (sortedArray.length === 0) return 0;
    const index = (p / 100) * (sortedArray.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    const weight = index - lower;
    return sortedArray[lower] * (1 - weight) + sortedArray[upper] * weight;
  }

  /**
   * Calculate median of an array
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
   * Update baselines using 3-day rolling median
   */
  private static updateBaselines(
    baselines: StressV1_3Baselines,
    HR_now: number,
    RMSSD_5min: number,
    currentTimestamp: number = Date.now()
  ): StressV1_3Baselines {
    const updated = { ...baselines };
    const cutoffTime = currentTimestamp - this.ROLLING_WINDOW_MS;

    // Add new data point
    const newDataPoint: StressV1_3HistoricalDataPoint = {
      timestamp: currentTimestamp,
      HR: HR_now,
      RMSSD: RMSSD_5min,
    };

    // Filter out data points older than 3 days and add new one
    const filteredData = [
      ...updated.historicalData.filter(point => point.timestamp >= cutoffTime),
      newDataPoint,
    ];

    // Calculate medians from the filtered data
    const hrValues = filteredData.map(point => point.HR).filter(hr => hr > 0);
    const rmssdValues = filteredData.map(point => point.RMSSD).filter(rmssd => rmssd > 0);

    // Update baselines
    if (hrValues.length > 0) {
      updated.HR_baseline = this.calculateMedian(hrValues);
    } else if (updated.HR_baseline === null) {
      // Initialize if no data available
      updated.HR_baseline = updated.HR_rest_longterm || HR_now;
    }
    // If HR_baseline is already set and we have no new data, keep existing baseline

    if (rmssdValues.length > 0) {
      updated.RMSSD_baseline = this.calculateMedian(rmssdValues);
    } else if (updated.RMSSD_baseline === null) {
      // Initialize if no data available
      updated.RMSSD_baseline = updated.RMSSD_longterm || RMSSD_5min;
    }
    // If RMSSD_baseline is already set and we have no new data, keep existing baseline

    // Update historical data (keep max 3 days + some buffer for efficiency)
    // Limit to ~5000 points max (roughly 3 days at 5-min intervals = ~864 points)
    // Keep a bit more for safety, but trim if it gets too large
    const maxDataPoints = 6000;
    updated.historicalData = filteredData.length > maxDataPoints
      ? filteredData.slice(-maxDataPoints) // Keep most recent
      : filteredData;

    return updated;
  }

  /**
   * Data quality filters
   */
  private static validateDataQuality(inputs: StressV1_3Inputs): { passed: boolean; issues: string[] } {
    const issues: string[] = [];

    if (inputs.HR_now < 30 || inputs.HR_now > 240) {
      issues.push(`HR out of range: ${inputs.HR_now} bpm`);
    }
    if (inputs.RMSSD_5min < 5) {
      issues.push(`RMSSD too low: ${inputs.RMSSD_5min} ms`);
    }
    if (!inputs.RMSSD_5min || inputs.RMSSD_5min === 0) {
      issues.push('RMSSD missing');
    }
    if (!inputs.Temp_now || inputs.Temp_now === 0) {
      issues.push('Temperature missing');
    }

    return {
      passed: issues.length === 0,
      issues,
    };
  }

  /**
   * Calculate v1.3 stress score with 3-day rolling baseline
   */
  static calculateStressV1_3(
    inputs: StressV1_3Inputs,
    state: StressV1_3State,
    currentTimestamp?: number
  ): { result: StressV1_3CalculationResult; newState: StressV1_3State } {
    const dataQuality = this.validateDataQuality(inputs);
    const timestamp = currentTimestamp || Date.now();

    // Hard gating: Awake-only rule
    if (!inputs.isAwake) {
      return {
        result: {
          S_raw: 0,
          S_scaled: state.prevScore || 0,
          S_smoothed: state.prevScore || 0,
          breakdown: {
            HR_ratio: 0,
            h: 0,
            v: 0,
            tC: 0,
            median: 0,
            iqr: 0,
            z: 0,
            L: 0,
            HR_baseline: state.baselines.HR_baseline || 0,
            RMSSD_baseline: state.baselines.RMSSD_baseline || 0,
            dataPointsUsed: state.baselines.historicalData.length,
          },
          gated: true,
          gateReason: 'asleep',
          dataQuality,
        },
        newState: state, // No state updates when gated
      };
    }

    // Hard gating: Motion gating
    if (inputs.motionIndex >= this.MOTION_THRESHOLD) {
      return {
        result: {
          S_raw: 0,
          S_scaled: state.prevScore || 0,
          S_smoothed: state.prevScore || 0,
          breakdown: {
            HR_ratio: 0,
            h: 0,
            v: 0,
            tC: 0,
            median: 0,
            iqr: 0,
            z: 0,
            L: 0,
            HR_baseline: state.baselines.HR_baseline || 0,
            RMSSD_baseline: state.baselines.RMSSD_baseline || 0,
            dataPointsUsed: state.baselines.historicalData.length,
          },
          gated: true,
          gateReason: 'motion',
          dataQuality,
        },
        newState: state, // No state updates when gated
      };
    }

    // Update baselines with 3-day rolling median
    const updatedBaselines = this.updateBaselines(
      state.baselines,
      inputs.HR_now,
      inputs.RMSSD_5min,
      timestamp
    );

    // Ensure we have valid baselines
    if (updatedBaselines.HR_baseline === null || updatedBaselines.RMSSD_baseline === null) {
      // Fallback: use current values if baselines not ready
      const fallbackHR = updatedBaselines.HR_baseline || inputs.HR_now;
      const fallbackRMSSD = updatedBaselines.RMSSD_baseline || inputs.RMSSD_5min;
      
      return {
        result: {
          S_raw: 0,
          S_scaled: state.prevScore || 0,
          S_smoothed: state.prevScore || 0,
          breakdown: {
            HR_ratio: 0,
            h: 0,
            v: 0,
            tC: 0,
            median: 0,
            iqr: 0,
            z: 0,
            L: 0,
            HR_baseline: fallbackHR,
            RMSSD_baseline: fallbackRMSSD,
            dataPointsUsed: updatedBaselines.historicalData.length,
          },
          gated: false,
          dataQuality: {
            passed: false,
            issues: ['Baselines not ready - insufficient historical data'],
          },
        },
        newState: {
          ...state,
          baselines: updatedBaselines,
        },
      };
    }

    // 4.1 Heart Rate Stress (nonlinear)
    const HR_ratio = (inputs.HR_now - updatedBaselines.HR_baseline) / updatedBaselines.HR_baseline;
    const h = this.sigmoid(4 * HR_ratio);

    // 4.2 RMSSD Collapse Stress (with clamping)
    const v_raw = -Math.log(inputs.RMSSD_5min / updatedBaselines.RMSSD_baseline);
    const v = Math.max(0, v_raw); // Clamp to avoid negative stress when RMSSD > baseline

    // 4.3 Temperature Stress (cold → stress)
    const tC = Math.max(0, inputs.Temp_base - inputs.Temp_now);

    // 5. Raw Physiological Stress Index
    const S_raw = this.HRV_WEIGHT * v + this.HR_WEIGHT * h + this.TEMP_WEIGHT * tC;

    // Update daily stats
    const newDailyStats = {
      rawValues: [...state.dailyStats.rawValues, S_raw],
    };

    // 6. Daily Relative Normalization
    const sortedValues = [...newDailyStats.rawValues].sort((a, b) => a - b);
    const dataPointCount = sortedValues.length;
    
    let S_scaled: number;
    let median: number;
    let iqr: number;
    let z: number;
    let L: number;
    
    // Need at least 3 data points for meaningful normalization
    // With fewer points, use a simpler scaling based on expected S_raw ranges
    if (dataPointCount < 3) {
      // S_raw typically ranges from 0-70 (26*v + 12*h + 3*tC where v~0-2, h~0-1, tC~0-2)
      // Use a sigmoid-like mapping to convert to 0-100 scale
      // This prevents the "stuck at 50" issue with few data points
      // Map S_raw to a reasonable stress scale: low (0-20) -> 20-40, medium (20-40) -> 40-60, high (40+) -> 60-80
      const normalizedRaw = Math.max(0, Math.min(100, S_raw));
      // Use a gentle sigmoid curve: S_raw of 0 -> ~25, 35 -> ~50, 70 -> ~75
      // This gives meaningful variation even with few data points
      S_scaled = 25 + (normalizedRaw / 70) * 50; // Map 0-70 raw to 25-75 scaled
      S_scaled = Math.max(0, Math.min(100, S_scaled)); // Clamp to valid range
      
      // Set breakdown values for display (will be approximate)
      median = dataPointCount > 0 ? this.percentile(sortedValues, 50) : S_raw;
      iqr = dataPointCount > 1 ? Math.abs(sortedValues[sortedValues.length - 1] - sortedValues[0]) : 1;
      z = dataPointCount > 1 ? (S_raw - median) / Math.max(iqr, 1e-6) : 0;
      L = S_scaled / 100;
    } else {
      // Normal normalization with sufficient data points
      median = this.percentile(sortedValues, 50);
      const p25 = this.percentile(sortedValues, 25);
      const p75 = this.percentile(sortedValues, 75);
      iqr = Math.max(p75 - p25, 1e-6);

      z = (S_raw - median) / iqr;
      L = 1 / (1 + Math.exp(-this.K_NORMALIZATION * z));
      S_scaled = 100 * L;
    }

    // 7. Asymmetric EMA Smoothing
    let S_smoothed: number;
    if (state.prevScore === null) {
      S_smoothed = S_scaled;
    } else if (S_scaled > state.prevScore) {
      // Stress rising - slower response
      S_smoothed = this.ALPHA_UP * S_scaled + (1 - this.ALPHA_UP) * state.prevScore;
    } else {
      // Stress falling - faster recovery
      S_smoothed = this.ALPHA_DOWN * S_scaled + (1 - this.ALPHA_DOWN) * state.prevScore;
    }

    // Count data points used in baseline calculation
    const cutoffTime = timestamp - this.ROLLING_WINDOW_MS;
    const dataPointsUsed = updatedBaselines.historicalData.filter(
      point => point.timestamp >= cutoffTime
    ).length;

    // Update state
    const newState: StressV1_3State = {
      baselines: updatedBaselines,
      dailyStats: newDailyStats,
      prevScore: S_smoothed,
      daysSinceStart: state.daysSinceStart,
    };

    return {
      result: {
        S_raw,
        S_scaled,
        S_smoothed: Math.max(0, Math.min(100, S_smoothed)),
        breakdown: {
          HR_ratio,
          h,
          v,
          tC,
          median,
          iqr,
          z,
          L,
          HR_baseline: updatedBaselines.HR_baseline,
          RMSSD_baseline: updatedBaselines.RMSSD_baseline,
          dataPointsUsed,
        },
        gated: false,
        dataQuality,
      },
      newState,
    };
  }

  /**
   * Initialize state with defaults
   */
  static initializeState(
    HR_rest_longterm?: number,
    RMSSD_longterm?: number
  ): StressV1_3State {
    return {
      baselines: {
        HR_baseline: null,
        RMSSD_baseline: null,
        historicalData: [],
        HR_rest_longterm,
        RMSSD_longterm,
      },
      dailyStats: {
        rawValues: [],
      },
      prevScore: null,
      daysSinceStart: 0,
    };
  }

  /**
   * Convert legacy StressData to v1.3 inputs (for compatibility)
   */
  static convertToV1_3Inputs(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number,
    isAwake: boolean = true
  ): StressV1_3Inputs {
    // Estimate motion index from steps (rough approximation)
    // Assuming 10000 steps = 0.1 motion index, 0 steps = 0.0
    const motionIndex = Math.min(1.0, (steps / 100000) * 0.1);

    // Use HRV as RMSSD (they're related metrics)
    const RMSSD_5min = hrv;

    // Use temperature as-is, estimate baseline as slightly higher
    const Temp_base = temperature > 0 ? temperature + 0.5 : 36.5;

    return {
      HR_now: heartRate,
      RMSSD_5min,
      Temp_now: temperature > 0 ? temperature : 36.5,
      Temp_base,
      motionIndex,
      isAwake,
    };
  }
}


