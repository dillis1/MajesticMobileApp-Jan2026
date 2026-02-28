/**
 * Stress Service v1.4 - Interval-based stress calculation with circadian awareness
 * Implements 15-minute interval-based stress with activity state machine, time-of-day bins,
 * dual baselines, wake-up handling, and explicit null windows (no forward-filling)
 */

import { StressTimeSeriesHistoryService } from './StressTimeSeriesHistoryService';

export type ActivityState = 'RESTING' | 'ACTIVE' | 'COOLDOWN';
export type TimeOfDayBin = 'MORNING' | 'MIDDAY' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
export type StressBand = 'Restored' | 'Relaxed' | 'Engaged' | 'Stressed';
export type StressStatus = 'active' | 'collecting' | 'frozen_due_to_gap';
export type GateReason = 'sleep' | 'activity' | 'cooldown' | 'insufficient_hrv' | 'insufficient_hr';

export interface StressV1_4Inputs {
  HR_now: number; // Current heart rate
  RMSSD_5min: number; // RMSSD over last 5-minute window
  Temp_now: number; // Current peripheral/skin temperature
  motionIndex: number; // Movement index (0 = still, 1 = active)
  isAwake: boolean; // Boolean sleep/wake classification
  timestamp: number; // Unix timestamp in milliseconds
  wakeTime?: number; // Unix timestamp of most recent wake time (optional)
}

export interface StressV1_4Window {
  windowStart: number; // Unix timestamp of window start
  windowEnd: number; // Unix timestamp of window end
  timeOfDayBin: TimeOfDayBin;
  state: ActivityState;
  isProvisional: boolean;
  stressScore: number | null; // null if window is not eligible
  stressBand: StressBand | null;
  raw?: {
    S_raw: number;
    h: number;
    v: number;
    tC: number;
  };
  gatedReason?: GateReason;
  // Accumulator for window averaging
  scaledScores: number[];   // All S_scaled values (0-100) in this window
  sampleCount: number;      // Number of samples
  isComplete: boolean;      // True when window period has ended
}

export interface StressV1_4HistoricalDataPoint {
  timestamp: number; // Unix timestamp in milliseconds
  HR: number;
  RMSSD: number;
  Temp?: number;
  timeOfDayBin: TimeOfDayBin;
  state: ActivityState;
}

export interface StressV1_4BaselineSet {
  fastBaseline_3d: {
    HR: number | null;
    RMSSD: number | null;
    Temp?: number | null;
  };
  slowBaseline_7_10d: {
    HR: number | null;
    RMSSD: number | null;
    Temp?: number | null;
  };
}

export interface StressV1_4State {
  // Baselines per time-of-day bin
  baselines: Record<TimeOfDayBin, StressV1_4BaselineSet>;
  
  // Historical data for baseline calculation (RESTING only)
  historicalData: StressV1_4HistoricalDataPoint[];
  
  // Activity state machine
  activityState: ActivityState;
  activityStateTimestamp: number; // When state last changed
  cooldownStartTime: number | null; // When cooldown started
  
  // Daily statistics for normalization
  dailyStats: {
    rawValues: number[]; // S_raw values for valid windows today
    validWindowCount: number;
  };
  
  // Previous smoothed score (for EMA)
  prevScore: number | null;
  
  // Wake-up tracking
  lastWakeTime: number | null;
  
  // Time series of 15-minute windows
  timeSeries: StressV1_4Window[];
  
  // Status
  status: StressStatus;
  
  // Days since start
  daysSinceStart: number;

  // Rolling S_raw history across last ~7 days for multi-day normalization
  rollingRawHistory?: number[];
}

export interface StressV1_4CalculationResult {
  window: StressV1_4Window;
  breakdown?: {
    HR_ratio: number;
    h: number;
    v: number;
    tC: number;
    S_raw: number;
    fastBaseline_HR: number;
    fastBaseline_RMSSD: number;
    slowBaseline_HR: number;
    slowBaseline_RMSSD: number;
    combinedBaseline_HR: number;
    combinedBaseline_RMSSD: number;
    median: number;
    iqr: number;
    z: number;
    L: number;
    S_scaled: number;
    S_smoothed: number;
    isProvisional: boolean;
  };
}

export class StressServiceV1_4 {
  // Constants
  private static readonly WINDOW_DURATION_MS = 15 * 60 * 1000; // 15 minutes
  private static readonly ALPHA_UP = 0.40;   // 40% new, 60% old - more responsive
  private static readonly ALPHA_DOWN = 0.50; // 50% new, 50% old - balanced decay
  private static readonly MOTION_THRESHOLD_ACTIVE = 0.20;
  private static readonly MOTION_THRESHOLD_RESTING = 0.15;
  private static readonly COOLDOWN_DURATION_MS = 20 * 60 * 1000; // 20 minutes
  private static readonly COOLDOWN_MOTION_DURATION_MS = 60 * 1000; // 60 seconds
  private static readonly K_NORMALIZATION = 0.6;
  private static readonly HRV_WEIGHT = 26;
  private static readonly HR_WEIGHT = 12;
  private static readonly TEMP_WEIGHT = 3;

  // Public export for interpretation service (prevents weight duplication)
  static readonly STRESS_WEIGHTS = {
    HRV: 26,
    HR: 12,
    TEMP: 3,
  } as const;
  private static readonly ROLLING_WINDOW_3D_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
  private static readonly ROLLING_WINDOW_7_10D_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (can extend to 10)
  private static readonly POST_WAKE_GUARDRAIL_MS = 120 * 60 * 1000; // 120 minutes
  private static readonly MIN_VALID_WINDOWS_FOR_FINAL = 5;
  
  // Time-of-day bin definitions
  private static readonly TIME_BINS: Record<TimeOfDayBin, { start: number; end: number }> = {
    MORNING: { start: 6, end: 10 },
    MIDDAY: { start: 10, end: 14 },
    AFTERNOON: { start: 14, end: 18 },
    EVENING: { start: 18, end: 22 },
    NIGHT: { start: 22, end: 6 }, // Wraps around midnight
  };

  /**
   * Get time-of-day bin for a given timestamp
   */
  private static getTimeOfDayBin(timestamp: number): TimeOfDayBin {
    const date = new Date(timestamp);
    const hour = date.getHours();
    
    if (hour >= 6 && hour < 10) return 'MORNING';
    if (hour >= 10 && hour < 14) return 'MIDDAY';
    if (hour >= 14 && hour < 18) return 'AFTERNOON';
    if (hour >= 18 && hour < 22) return 'EVENING';
    return 'NIGHT'; // 22:00 - 06:00
  }

  /**
   * Get stress band from score
   */
  private static getStressBand(score: number | null): StressBand | null {
    if (score === null) return null;
    if (score <= 24) return 'Restored';
    if (score <= 49) return 'Relaxed';
    if (score <= 74) return 'Engaged';
    return 'Stressed';
  }

  /**
   * Calculate window start time (rounds down to nearest 15-minute boundary)
   */
  private static getWindowStart(timestamp: number): number {
    const date = new Date(timestamp);
    const minutes = date.getMinutes();
    const roundedMinutes = Math.floor(minutes / 15) * 15;
    date.setMinutes(roundedMinutes, 0, 0);
    return date.getTime();
  }

  /**
   * Update activity state machine
   */
  private static updateActivityState(
    currentState: ActivityState,
    motionIndex: number,
    isAwake: boolean,
    stateTimestamp: number,
    cooldownStartTime: number | null,
    currentTimestamp: number
  ): { newState: ActivityState; newStateTimestamp: number; newCooldownStartTime: number | null } {
    if (!isAwake) {
      // Reset to RESTING when asleep
      return {
        newState: 'RESTING',
        newStateTimestamp: currentTimestamp,
        newCooldownStartTime: null,
      };
    }

    // ACTIVE state: motionIndex >= 0.20
    if (motionIndex >= this.MOTION_THRESHOLD_ACTIVE) {
      return {
        newState: 'ACTIVE',
        newStateTimestamp: currentTimestamp,
        newCooldownStartTime: null,
      };
    }

    // Transition from ACTIVE to COOLDOWN
    if (currentState === 'ACTIVE' && motionIndex < this.MOTION_THRESHOLD_RESTING) {
      return {
        newState: 'COOLDOWN',
        newStateTimestamp: currentTimestamp,
        newCooldownStartTime: currentTimestamp,
      };
    }

    // COOLDOWN state: wait 20 minutes before returning to RESTING
    if (currentState === 'COOLDOWN') {
      const cooldownElapsed = currentTimestamp - (cooldownStartTime || currentTimestamp);
      if (cooldownElapsed >= this.COOLDOWN_DURATION_MS) {
        return {
          newState: 'RESTING',
          newStateTimestamp: currentTimestamp,
          newCooldownStartTime: null,
        };
      }
      // Check if motion increased during cooldown (restart cooldown timer)
      if (motionIndex >= this.MOTION_THRESHOLD_RESTING) {
        return {
          newState: 'COOLDOWN',
          newStateTimestamp: currentTimestamp,
          newCooldownStartTime: currentTimestamp, // Restart cooldown
        };
      }
      return {
        newState: 'COOLDOWN',
        newStateTimestamp: stateTimestamp,
        newCooldownStartTime: cooldownStartTime || currentTimestamp,
      };
    }

    // RESTING state: stay in RESTING if motion is low
    if (currentState === 'RESTING' && motionIndex < this.MOTION_THRESHOLD_RESTING) {
      return {
        newState: 'RESTING',
        newStateTimestamp: stateTimestamp,
        newCooldownStartTime: null,
      };
    }

    // Default: stay in current state
    return {
      newState: currentState,
      newStateTimestamp: stateTimestamp,
      newCooldownStartTime: cooldownStartTime,
    };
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
   * Update baselines for a specific time-of-day bin
   */
  private static updateBaselinesForBin(
    historicalData: StressV1_4HistoricalDataPoint[],
    bin: TimeOfDayBin,
    currentTimestamp: number
  ): StressV1_4BaselineSet {
    // Filter data for this bin and RESTING state only
    const binData = historicalData.filter(
      point =>
        point.timeOfDayBin === bin &&
        point.state === 'RESTING' &&
        point.timestamp >= currentTimestamp - this.ROLLING_WINDOW_7_10D_MS
    );

    // Fast baseline: 3 days
    const fastData = binData.filter(
      point => point.timestamp >= currentTimestamp - this.ROLLING_WINDOW_3D_MS
    );

    // Slow baseline: 7-10 days (using 7 days for now)
    const slowData = binData;

    const fastHR = fastData.map(p => p.HR).filter(hr => hr > 0);
    const fastRMSSD = fastData.map(p => p.RMSSD).filter(rmssd => rmssd > 0);
    const fastTemp = fastData.map(p => p.Temp).filter((t): t is number => t !== undefined && t > 0);

    const slowHR = slowData.map(p => p.HR).filter(hr => hr > 0);
    const slowRMSSD = slowData.map(p => p.RMSSD).filter(rmssd => rmssd > 0);
    const slowTemp = slowData.map(p => p.Temp).filter((t): t is number => t !== undefined && t > 0);

    return {
      fastBaseline_3d: {
        HR: fastHR.length > 0 ? this.calculateMedian(fastHR) : null,
        RMSSD: fastRMSSD.length > 0 ? this.calculateMedian(fastRMSSD) : null,
        Temp: fastTemp.length > 0 ? this.calculateMedian(fastTemp) : null,
      },
      slowBaseline_7_10d: {
        HR: slowHR.length > 0 ? this.calculateMedian(slowHR) : null,
        RMSSD: slowRMSSD.length > 0 ? this.calculateMedian(slowRMSSD) : null,
        Temp: slowTemp.length > 0 ? this.calculateMedian(slowTemp) : null,
      },
    };
  }

  /**
   * Combine fast and slow baselines with circadian weighting
   */
  private static combineBaselines(
    fast: number | null,
    slow: number | null,
    timeSinceWake: number | null
  ): number | null {
    if (fast === null && slow === null) return null;
    if (fast === null) return slow;
    if (slow === null) return fast;

    // Adjust weights based on time since wake
    let rollingWeight = 0.70;
    let circadianWeight = 0.30;

    if (timeSinceWake !== null && timeSinceWake < this.POST_WAKE_GUARDRAIL_MS) {
      rollingWeight = 0.55;
      circadianWeight = 0.45;
    } else {
      rollingWeight = 0.75;
      circadianWeight = 0.25;
    }

    return rollingWeight * fast + circadianWeight * slow;
  }

  /**
   * Sigmoid function
   */
  private static sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
  }

  /**
   * Percentile calculation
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
   * Validate data quality
   */
  private static validateDataQuality(inputs: StressV1_4Inputs): { passed: boolean; issues: string[] } {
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

    return {
      passed: issues.length === 0,
      issues,
    };
  }

  /**
   * Calculate stress for a 15-minute window
   */
  static calculateStressV1_4(
    inputs: StressV1_4Inputs,
    state: StressV1_4State
  ): { result: StressV1_4CalculationResult; newState: StressV1_4State } {
    const windowStart = this.getWindowStart(inputs.timestamp);
    const windowEnd = windowStart + this.WINDOW_DURATION_MS;
    const timeOfDayBin = this.getTimeOfDayBin(inputs.timestamp);
    
    // Update activity state
    const activityUpdate = this.updateActivityState(
      state.activityState,
      inputs.motionIndex,
      inputs.isAwake,
      state.activityStateTimestamp,
      state.cooldownStartTime,
      inputs.timestamp
    );

    // Update wake time tracking
    let lastWakeTime = state.lastWakeTime;
    if (inputs.wakeTime !== undefined && inputs.wakeTime > (lastWakeTime || 0)) {
      lastWakeTime = inputs.wakeTime;
    }
    const timeSinceWake = lastWakeTime ? inputs.timestamp - lastWakeTime : null;

    // Check if window is eligible for calculation
    const isEligible =
      inputs.isAwake &&
      activityUpdate.newState === 'RESTING' &&
      this.validateDataQuality(inputs).passed;

    // Create window object
    const window: StressV1_4Window = {
      windowStart,
      windowEnd,
      timeOfDayBin,
      state: activityUpdate.newState,
      isProvisional: false,
      stressScore: null,
      stressBand: null,
      // Initialize accumulator fields
      scaledScores: [],
      sampleCount: 0,
      isComplete: false,
    };

    // If not eligible, return null window (gated)
    if (!isEligible) {
      // TODO: Re-enable gatedReason once old persisted data is migrated
      // let gateReason: GateReason | undefined;
      // if (!inputs.isAwake) {
      //   gateReason = 'sleep';
      // } else if (activityUpdate.newState === 'ACTIVE') {
      //   gateReason = 'activity';
      // } else if (activityUpdate.newState === 'COOLDOWN') {
      //   gateReason = 'cooldown';
      // } else if (!this.validateDataQuality(inputs).passed) {
      //   const issues = this.validateDataQuality(inputs).issues;
      //   if (issues.some(i => i.includes('RMSSD'))) {
      //     gateReason = 'insufficient_hrv';
      //   } else {
      //     gateReason = 'insufficient_hr';
      //   }
      // }

      // Check if window for this period already exists
      const existingIndex = state.timeSeries.findIndex(
        w => w.windowStart === window.windowStart
      );
      
      if (existingIndex >= 0) {
        // Already have a window for this period - don't duplicate
        return {
          result: { window: state.timeSeries[existingIndex] },
          newState: state,
        };
      }
      
      // Find incomplete windows to complete
      // TODO: Re-enable gatedReason check once old persisted data is migrated
      const incompleteWindows = state.timeSeries.filter(w => !w.isComplete /* && !w.gatedReason */);
      
      // Mark any incomplete windows as complete and save them
      const completedTimeSeries = state.timeSeries.map(w => {
        if (w.isComplete /* || w.gatedReason */) return w;
        
        const finalAvg = w.scaledScores?.length > 0
          ? w.scaledScores.reduce((a, b) => a + b, 0) / w.scaledScores.length
          : w.stressScore || 0;
        
        const completedWindow: StressV1_4Window = {
          ...w,
          isComplete: true,
          stressScore: Math.round(finalAvg),
          stressBand: this.getStressBand(Math.round(finalAvg)),
        };
        
        // Save completed window to storage (fire-and-forget)
        StressTimeSeriesHistoryService.saveWindow(completedWindow).catch(console.error);
        
        return completedWindow;
      });
      
      // Update dailyStats for completed windows
      let newDailyStats = state.dailyStats;
      let newRollingHistory1 = state.rollingRawHistory ?? [];
      if (incompleteWindows.length > 0) {
        let updatedRawValues = [...state.dailyStats.rawValues];
        let updatedValidCount = state.dailyStats.validWindowCount;
        
        for (const w of incompleteWindows) {
          if (w.scaledScores && w.scaledScores.length > 0 && w.raw?.S_raw) {
            updatedRawValues.push(w.raw.S_raw);
            updatedValidCount++;
            newRollingHistory1 = [...newRollingHistory1, w.raw.S_raw].slice(-96 * 7);
          }
        }
        
        newDailyStats = {
          rawValues: updatedRawValues,
          validWindowCount: updatedValidCount,
        };
      }

      // Add gated window (no accumulation, score stays null)
      const gatedWindow: StressV1_4Window = {
        ...window,
        // gatedReason, // TODO: Re-enable once old persisted data is migrated
        scaledScores: [],
        sampleCount: 0,
        isComplete: true,  // Gated windows are immediately "complete"
      };
      
      // Save gated window to storage
      StressTimeSeriesHistoryService.saveWindow(gatedWindow).catch(console.error);

      // Update state without calculating stress
      const newState: StressV1_4State = {
        ...state,
        activityState: activityUpdate.newState,
        activityStateTimestamp: activityUpdate.newStateTimestamp,
        cooldownStartTime: activityUpdate.newCooldownStartTime,
        lastWakeTime,
        timeSeries: [...completedTimeSeries, gatedWindow],
        dailyStats: newDailyStats,
        rollingRawHistory: newRollingHistory1,
      };

      return {
        result: { window: gatedWindow },
        newState,
      };
    }

    // Window is eligible - calculate stress
    // First, prepare the new historical data point (we'll add it to historical data before calculating baselines)
    const newHistoricalDataPoint: StressV1_4HistoricalDataPoint = {
      timestamp: inputs.timestamp,
      HR: inputs.HR_now,
      RMSSD: inputs.RMSSD_5min,
      Temp: inputs.Temp_now,
      timeOfDayBin,
      state: 'RESTING',
    };

    // Create updated historical data array (include new point, filter old data)
    const updatedHistoricalData = [
      ...state.historicalData.filter(
        point => point.timestamp >= inputs.timestamp - this.ROLLING_WINDOW_7_10D_MS
      ),
      newHistoricalDataPoint,
    ];

    // Update baselines for this time-of-day bin using updated historical data
    const binBaselines = this.updateBaselinesForBin(
      updatedHistoricalData,
      timeOfDayBin,
      inputs.timestamp
    );

    // Combine fast and slow baselines
    const combinedHR = this.combineBaselines(
      binBaselines.fastBaseline_3d.HR,
      binBaselines.slowBaseline_7_10d.HR,
      timeSinceWake
    );
    const combinedRMSSD = this.combineBaselines(
      binBaselines.fastBaseline_3d.RMSSD,
      binBaselines.slowBaseline_7_10d.RMSSD,
      timeSinceWake
    );
    const combinedTemp = this.combineBaselines(
      binBaselines.fastBaseline_3d.Temp,
      binBaselines.slowBaseline_7_10d.Temp,
      timeSinceWake
    ) || inputs.Temp_now + 0.5; // Fallback

    // Check if baselines are ready
    if (combinedHR === null || combinedRMSSD === null) {
      // Baselines not ready - treat as gated window
      
      // Check if window for this period already exists
      const existingIndex = state.timeSeries.findIndex(
        w => w.windowStart === window.windowStart
      );
      
      if (existingIndex >= 0) {
        // Already have a window for this period - don't duplicate
        return {
          result: { window: state.timeSeries[existingIndex] },
          newState: {
            ...state,
            historicalData: updatedHistoricalData,
          },
        };
      }
      
      // Find incomplete windows to complete
      // TODO: Re-enable gatedReason check once old persisted data is migrated
      const incompleteWindows = state.timeSeries.filter(w => !w.isComplete /* && !w.gatedReason */);
      
      // Mark any incomplete windows as complete and save them
      const completedTimeSeries = state.timeSeries.map(w => {
        if (w.isComplete /* || w.gatedReason */) return w;
        
        const finalAvg = w.scaledScores?.length > 0
          ? w.scaledScores.reduce((a, b) => a + b, 0) / w.scaledScores.length
          : w.stressScore || 0;
        
        const completedWindow: StressV1_4Window = {
          ...w,
          isComplete: true,
          stressScore: Math.round(finalAvg),
          stressBand: this.getStressBand(Math.round(finalAvg)),
        };
        
        // Save completed window to storage (fire-and-forget)
        StressTimeSeriesHistoryService.saveWindow(completedWindow).catch(console.error);
        
        return completedWindow;
      });
      
      // Update dailyStats for completed windows
      let newDailyStats = state.dailyStats;
      let newRollingHistory2 = state.rollingRawHistory ?? [];
      if (incompleteWindows.length > 0) {
        let updatedRawValues = [...state.dailyStats.rawValues];
        let updatedValidCount = state.dailyStats.validWindowCount;
        
        for (const w of incompleteWindows) {
          if (w.scaledScores && w.scaledScores.length > 0 && w.raw?.S_raw) {
            updatedRawValues.push(w.raw.S_raw);
            updatedValidCount++;
            newRollingHistory2 = [...newRollingHistory2, w.raw.S_raw].slice(-96 * 7);
          }
        }
        
        newDailyStats = {
          rawValues: updatedRawValues,
          validWindowCount: updatedValidCount,
        };
      }

      // Add gated window for insufficient baseline
      const gatedWindow: StressV1_4Window = {
        ...window,
        // gatedReason: 'insufficient_hr', // TODO: Re-enable once old persisted data is migrated
        scaledScores: [],
        sampleCount: 0,
        isComplete: true,
      };
      
      // Save gated window to storage
      StressTimeSeriesHistoryService.saveWindow(gatedWindow).catch(console.error);

      const newState: StressV1_4State = {
        ...state,
        activityState: activityUpdate.newState,
        activityStateTimestamp: activityUpdate.newStateTimestamp,
        cooldownStartTime: activityUpdate.newCooldownStartTime,
        lastWakeTime,
        timeSeries: [...completedTimeSeries, gatedWindow],
        dailyStats: newDailyStats,
        rollingRawHistory: newRollingHistory2,
        // Still update historical data even if baselines aren't ready
        historicalData: updatedHistoricalData,
      };
      return {
        result: { window: gatedWindow },
        newState,
      };
    }

    // Calculate physiological features
    const HR_ratio = (inputs.HR_now - combinedHR) / combinedHR;
    const h = this.sigmoid(4 * HR_ratio);

    const v_raw = -Math.log(inputs.RMSSD_5min / combinedRMSSD);
    const v = Math.max(0, v_raw);

    const tC = Math.max(0, (combinedTemp || inputs.Temp_now + 0.5) - inputs.Temp_now);

    // Raw stress
    const S_raw = this.HRV_WEIGHT * v + this.HR_WEIGHT * h + this.TEMP_WEIGHT * tC;

    // Check if within post-wake guardrail
    const isProvisional = timeSinceWake !== null && timeSinceWake < this.POST_WAKE_GUARDRAIL_MS;

    // Normalization
    const validWindowsToday = state.dailyStats.validWindowCount;
    let S_scaled: number;
    let median: number;
    let iqr: number;
    let z: number;
    let L: number;

    if (validWindowsToday < this.MIN_VALID_WINDOWS_FOR_FINAL || isProvisional) {
      // Pass 1: Provisional normalization (soft map to 25-75)
      S_scaled = 25 + (S_raw / 70) * 50; // Map 0-70 raw to 25-75 scaled
      S_scaled = Math.max(0, Math.min(100, S_scaled));
      
      // Clamp provisional scores to Restored/Relaxed only
      if (isProvisional) {
        S_scaled = Math.min(49, S_scaled);
      }

      median = S_raw;
      iqr = 1;
      z = 0;
      L = S_scaled / 100;
    } else {
      // Pass 2: Final normalization (percentile-based)
      const newRawValues = [...state.dailyStats.rawValues, S_raw];
      // Use 7-day rolling history as reference once enough data exists; fall back to today's values
      const referenceValues =
        (state.rollingRawHistory && state.rollingRawHistory.length >= 20)
          ? state.rollingRawHistory
          : newRawValues;
      const sortedValues = [...referenceValues].sort((a, b) => a - b);
      
      median = this.percentile(sortedValues, 50);
      const p25 = this.percentile(sortedValues, 25);
      const p75 = this.percentile(sortedValues, 75);
      iqr = Math.max(p75 - p25, 1e-6);

      z = (S_raw - median) / iqr;
      const z_capped = Math.max(-3.5, Math.min(3.5, z));
      L = 1 / (1 + Math.exp(-this.K_NORMALIZATION * z_capped));
      S_scaled = 100 * L;
    }

    // Asymmetric smoothing (only if we have a previous score)
    let S_smoothed: number;
    if (state.prevScore === null) {
      S_smoothed = S_scaled;
    } else if (S_scaled > state.prevScore) {
      S_smoothed = this.ALPHA_UP * S_scaled + (1 - this.ALPHA_UP) * state.prevScore;
    } else {
      S_smoothed = this.ALPHA_DOWN * S_scaled + (1 - this.ALPHA_DOWN) * state.prevScore;
    }

    S_smoothed = Math.max(0, Math.min(100, S_smoothed));

    if (S_smoothed >= 90) {
      const pass = (validWindowsToday < this.MIN_VALID_WINDOWS_FOR_FINAL || isProvisional) ? '1' : '2';
      console.log(
        '[StressSpike] score=' + Math.round(S_smoothed).toString() +
        ' pass=' + pass +
        ' S_raw=' + S_raw.toFixed(2) +
        ' v=' + v.toFixed(3) +
        ' h=' + h.toFixed(3) +
        ' tC=' + tC.toFixed(3) +
        ' S_scaled=' + S_scaled.toFixed(1) +
        ' prevScore=' + (state.prevScore !== null ? state.prevScore.toFixed(1) : 'null') +
        ' validWindows=' + validWindowsToday.toString() +
        ' iqr=' + iqr.toFixed(6) +
        ' z=' + z.toFixed(3) +
        ' isProvisional=' + isProvisional.toString() +
        ' HR=' + inputs.HR_now.toFixed(0) +
        ' baselineHR=' + combinedHR.toFixed(0) +
        ' RMSSD=' + inputs.RMSSD_5min.toFixed(1) +
        ' baselineRMSSD=' + combinedRMSSD.toFixed(1) +
        ' Temp=' + inputs.Temp_now.toFixed(1) +
        ' combinedTemp=' + (combinedTemp !== null ? combinedTemp.toFixed(2) : 'null')
      );
    }

    // Update window with results
    window.stressScore = Math.round(S_smoothed);
    window.stressBand = this.getStressBand(window.stressScore);
    window.isProvisional = isProvisional;
    window.raw = {
      S_raw,
      h,
      v,
      tC,
    };

    // Update baselines for all bins using the updated historical data
    // (We already created updatedHistoricalData above, which includes the new point)
    const updatedBaselines: Record<TimeOfDayBin, StressV1_4BaselineSet> = {
      MORNING: this.updateBaselinesForBin(
        updatedHistoricalData,
        'MORNING',
        inputs.timestamp
      ),
      MIDDAY: this.updateBaselinesForBin(
        updatedHistoricalData,
        'MIDDAY',
        inputs.timestamp
      ),
      AFTERNOON: this.updateBaselinesForBin(
        updatedHistoricalData,
        'AFTERNOON',
        inputs.timestamp
      ),
      EVENING: this.updateBaselinesForBin(
        updatedHistoricalData,
        'EVENING',
        inputs.timestamp
      ),
      NIGHT: this.updateBaselinesForBin(
        updatedHistoricalData,
        'NIGHT',
        inputs.timestamp
      ),
    };

    // Find existing window for this period (only valid windows, not gated)
    // TODO: Re-enable gatedReason check once old persisted data is migrated
    const existingWindowIndex = state.timeSeries.findIndex(
      w => w.windowStart === window.windowStart /* && !w.gatedReason */
    );

    let newTimeSeries: StressV1_4Window[];
    let newDailyStats = state.dailyStats;
    let newRollingHistory3 = state.rollingRawHistory ?? [];
    let returnWindow: StressV1_4Window;

    if (existingWindowIndex >= 0) {
      // UPDATE existing window with new reading
      const existingWindow = state.timeSeries[existingWindowIndex];
      const newScaledScores = [...(existingWindow.scaledScores || []), S_scaled];
      
      // Calculate running average
      const avgScore = newScaledScores.reduce((a, b) => a + b, 0) / newScaledScores.length;
      
      const updatedWindow: StressV1_4Window = {
        ...existingWindow,
        scaledScores: newScaledScores,
        sampleCount: (existingWindow.sampleCount || 1) + 1,
        stressScore: Math.round(avgScore),
        stressBand: this.getStressBand(Math.round(avgScore)),
        raw: { S_raw, h, v, tC },  // Keep latest raw values for debugging
        isProvisional,
      };
      
      newTimeSeries = state.timeSeries.map((w, i) => 
        i === existingWindowIndex ? updatedWindow : w
      );
      
      returnWindow = updatedWindow;
      // DON'T update dailyStats during accumulation
      
    } else {
      // First check if ANY window (including gated) exists for this period
      const anyExistingIndex = state.timeSeries.findIndex(
        w => w.windowStart === window.windowStart
      );
      
      if (anyExistingIndex >= 0) {
        // Window already exists (gated) - can't create valid window for same period
        return {
          result: { window: state.timeSeries[anyExistingIndex] },
          newState: {
            ...state,
            historicalData: updatedHistoricalData,
            baselines: updatedBaselines,
          },
        };
      }
      
      // NEW window - first find and complete any incomplete windows
      // TODO: Re-enable gatedReason check once old persisted data is migrated
      const incompleteWindows = state.timeSeries.filter(w => !w.isComplete /* && !w.gatedReason */);
      
      newTimeSeries = state.timeSeries.map(w => {
        if (w.isComplete /* || w.gatedReason */) return w;
        
        // Finalize the previous window
        const finalScores = w.scaledScores || [];
        const finalAvg = finalScores.length > 0
          ? finalScores.reduce((a, b) => a + b, 0) / finalScores.length
          : w.stressScore || 0;
        
        const completedWindow: StressV1_4Window = {
          ...w,
          isComplete: true,
          stressScore: Math.round(finalAvg),
          stressBand: this.getStressBand(Math.round(finalAvg)),
        };
        
        // Save completed window to storage (fire-and-forget)
        StressTimeSeriesHistoryService.saveWindow(completedWindow).catch(console.error);
        
        return completedWindow;
      });
      
      // Update dailyStats for each window that was just completed
      if (incompleteWindows.length > 0) {
        let updatedRawValues = [...state.dailyStats.rawValues];
        let updatedValidCount = state.dailyStats.validWindowCount;
        
        for (const w of incompleteWindows) {
          if (w.scaledScores && w.scaledScores.length > 0 && w.raw?.S_raw) {
            updatedRawValues.push(w.raw.S_raw);
            updatedValidCount++;
            newRollingHistory3 = [...newRollingHistory3, w.raw.S_raw].slice(-96 * 7);
          }
        }
        
        newDailyStats = {
          rawValues: updatedRawValues,
          validWindowCount: updatedValidCount,
        };
      }
      
      // Create new window with first reading
      const newWindow: StressV1_4Window = {
        ...window,
        scaledScores: [S_scaled],
        sampleCount: 1,
        isComplete: false,
        stressScore: Math.round(S_scaled),
        stressBand: this.getStressBand(Math.round(S_scaled)),
        raw: { S_raw, h, v, tC },
        isProvisional,
      };
      
      newTimeSeries.push(newWindow);
      returnWindow = newWindow;
    }

    // Update state
    const newState: StressV1_4State = {
      ...state,
      baselines: updatedBaselines,
      historicalData: updatedHistoricalData,
      activityState: activityUpdate.newState,
      activityStateTimestamp: activityUpdate.newStateTimestamp,
      cooldownStartTime: activityUpdate.newCooldownStartTime,
      dailyStats: newDailyStats,
      rollingRawHistory: newRollingHistory3,
      prevScore: S_scaled,  // Track for other purposes
      lastWakeTime,
      timeSeries: newTimeSeries,
      status: newDailyStats.validWindowCount >= this.MIN_VALID_WINDOWS_FOR_FINAL ? 'active' : 'collecting',
    };

    return {
      result: {
        window: returnWindow,
        breakdown: {
          HR_ratio,
          h,
          v,
          tC,
          S_raw,
          fastBaseline_HR: binBaselines.fastBaseline_3d.HR || 0,
          fastBaseline_RMSSD: binBaselines.fastBaseline_3d.RMSSD || 0,
          slowBaseline_HR: binBaselines.slowBaseline_7_10d.HR || 0,
          slowBaseline_RMSSD: binBaselines.slowBaseline_7_10d.RMSSD || 0,
          combinedBaseline_HR: combinedHR,
          combinedBaseline_RMSSD: combinedRMSSD,
          median,
          iqr,
          z,
          L,
          S_scaled,
          S_smoothed,
          isProvisional,
        },
      },
      newState,
    };
  }

  /**
   * Get current stress score from most recent valid window
   */
  static getCurrentStressScore(state: StressV1_4State): number | null {
    // Find most recent window with a valid score
    for (let i = state.timeSeries.length - 1; i >= 0; i--) {
      if (state.timeSeries[i].stressScore !== null) {
        return state.timeSeries[i].stressScore;
      }
    }
    return null;
  }

  /**
   * Initialize state
   */
  static initializeState(
    HR_rest_longterm?: number,
    RMSSD_longterm?: number
  ): StressV1_4State {
    const emptyBaselineSet: StressV1_4BaselineSet = {
      fastBaseline_3d: {
        HR: HR_rest_longterm || null,
        RMSSD: RMSSD_longterm || null,
        Temp: null,
      },
      slowBaseline_7_10d: {
        HR: HR_rest_longterm || null,
        RMSSD: RMSSD_longterm || null,
        Temp: null,
      },
    };

    return {
      baselines: {
        MORNING: { ...emptyBaselineSet },
        MIDDAY: { ...emptyBaselineSet },
        AFTERNOON: { ...emptyBaselineSet },
        EVENING: { ...emptyBaselineSet },
        NIGHT: { ...emptyBaselineSet },
      },
      historicalData: [],
      activityState: 'RESTING',
      activityStateTimestamp: Date.now(),
      cooldownStartTime: null,
      dailyStats: {
        rawValues: [],
        validWindowCount: 0,
      },
      prevScore: null,
      lastWakeTime: null,
      timeSeries: [],
      status: 'collecting',
      daysSinceStart: 0,
      rollingRawHistory: [],
    };
  }

  /**
   * Reset daily statistics for a new day
   * Preserves baselines, historicalData, activityState (long-term data)
   * Resets dailyStats, prevScore, timeSeries (daily data)
   */
  static resetDailyStats(state: StressV1_4State): StressV1_4State {
    return {
      ...state,
      dailyStats: { rawValues: [], validWindowCount: 0 },
      prevScore: null,
      timeSeries: [],
      status: 'collecting',
      daysSinceStart: state.daysSinceStart + 1,
    };
  }

  /**
   * Convert legacy StressData to v1.4 inputs
   */
  static convertToV1_4Inputs(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number,
    isAwake: boolean = true,
    timestamp?: number,
    wakeTime?: number
  ): StressV1_4Inputs {
    // Estimate motion index from steps
    const motionIndex = Math.min(1.0, (steps / 100000) * 0.1);

    return {
      HR_now: heartRate,
      RMSSD_5min: hrv,
      Temp_now: temperature > 0 ? temperature : 36.5,
      motionIndex,
      isAwake,
      timestamp: timestamp || Date.now(),
      wakeTime,
    };
  }
}

