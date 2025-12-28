/**
 * Stress Service v1.2 - Oura-like stress calculation
 * Implements the v1.2d algorithm with dynamic baselines, daily normalization, and asymmetric smoothing
 */

export interface StressV1_2Inputs {
  HR_now: number; // Current heart rate
  RMSSD_5min: number; // RMSSD over last 5-minute window
  Temp_now: number; // Current peripheral/skin temperature
  Temp_base: number; // Multi-day rolling average peripheral temperature
  motionIndex: number; // Movement index (0 = still, 1 = active)
  isAwake: boolean; // Boolean sleep/wake classification
}

export interface StressV1_2Baselines {
  HR_baseline: number | null;
  RMSSD_baseline: number | null;
  HR_rest_longterm?: number; // Optional initialization
  RMSSD_longterm?: number; // Optional initialization
}

export interface StressV1_2State {
  baselines: StressV1_2Baselines;
  dailyStats: {
    rawValues: number[];
  };
  prevScore: number | null;
  daysSinceStart: number;
}

export interface StressV1_2CalculationResult {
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
  };
  gated: boolean;
  gateReason?: 'asleep' | 'motion';
  dataQuality: {
    passed: boolean;
    issues: string[];
  };
}

export class StressServiceV1_2 {
  // Constants
  private static readonly ALPHA_HR = 0.015;
  private static readonly ALPHA_HRV = 0.01;
  private static readonly ALPHA_UP = 0.10;
  private static readonly ALPHA_DOWN = 0.20;
  private static readonly MOTION_THRESHOLD = 0.20;
  private static readonly K_NORMALIZATION = 1.4;
  private static readonly HRV_WEIGHT = 26;
  private static readonly HR_WEIGHT = 12;
  private static readonly TEMP_WEIGHT = 3;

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
   * Update baselines using EMA
   */
  private static updateBaselines(
    baselines: StressV1_2Baselines,
    HR_now: number,
    RMSSD_5min: number
  ): StressV1_2Baselines {
    const updated = { ...baselines };

    // Initialize HR baseline if needed
    if (updated.HR_baseline === null) {
      updated.HR_baseline = updated.HR_rest_longterm || HR_now;
    } else {
      // Update with EMA
      updated.HR_baseline = (1 - this.ALPHA_HR) * updated.HR_baseline + this.ALPHA_HR * HR_now;
    }

    // Initialize RMSSD baseline if needed
    if (updated.RMSSD_baseline === null) {
      updated.RMSSD_baseline = updated.RMSSD_longterm || RMSSD_5min;
    } else {
      // Update with EMA
      updated.RMSSD_baseline = (1 - this.ALPHA_HRV) * updated.RMSSD_baseline + this.ALPHA_HRV * RMSSD_5min;
    }

    return updated;
  }

  /**
   * Data quality filters
   */
  private static validateDataQuality(inputs: StressV1_2Inputs): { passed: boolean; issues: string[] } {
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
   * Calculate v1.2 stress score
   */
  static calculateStressV1_2(
    inputs: StressV1_2Inputs,
    state: StressV1_2State
  ): { result: StressV1_2CalculationResult; newState: StressV1_2State } {
    const dataQuality = this.validateDataQuality(inputs);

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
          },
          gated: true,
          gateReason: 'motion',
          dataQuality,
        },
        newState: state, // No state updates when gated
      };
    }

    // Update baselines
    const updatedBaselines = this.updateBaselines(state.baselines, inputs.HR_now, inputs.RMSSD_5min);

    // 4.1 Heart Rate Stress (nonlinear)
    const HR_ratio = (inputs.HR_now - updatedBaselines.HR_baseline!) / updatedBaselines.HR_baseline!;
    const h = this.sigmoid(4 * HR_ratio);

    // 4.2 RMSSD Collapse Stress (with clamping)
    const v_raw = -Math.log(inputs.RMSSD_5min / updatedBaselines.RMSSD_baseline!);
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
    const median = this.percentile(sortedValues, 50);
    const p25 = this.percentile(sortedValues, 25);
    const p75 = this.percentile(sortedValues, 75);
    const iqr = Math.max(p75 - p25, 1e-6);

    const z = (S_raw - median) / iqr;
    const L = 1 / (1 + Math.exp(-this.K_NORMALIZATION * z));
    const S_scaled = 100 * L;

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

    // Update state
    const newState: StressV1_2State = {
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
  ): StressV1_2State {
    return {
      baselines: {
        HR_baseline: null,
        RMSSD_baseline: null,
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
   * Convert legacy StressData to v1.2 inputs (for compatibility)
   */
  static convertToV1_2Inputs(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number,
    isAwake: boolean = true
  ): StressV1_2Inputs {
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






