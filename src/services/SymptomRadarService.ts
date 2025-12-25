/**
 * Symptom Radar Service v1.4
 *
 * Core calculation engine for the Symptom Radar health signal.
 * Detects unusual strain patterns by comparing current physiological
 * data against personal baselines using Oura-style IDI (Illness Deviation Index).
 */

import HealthKitService from './HealthKitBridge';
import { SymptomRadarHistoryService } from './SymptomRadarHistoryService';
import { StabilityDataFetcher } from './StabilityDataFetcher';
import {
  SymptomRadarData,
  SymptomRadarHistory,
  SignalData,
  SignalCode,
  DriverCode,
  RadarLevel,
  RadarStatus,
  IDIComponents,
  SignalBaseline,
  SIGNAL_WEIGHTS,
  SIGNAL_DIRECTION,
  SIGNAL_TO_DRIVER,
  SIGNAL_DISPLAY,
  RADAR_THRESHOLDS,
  STATUS_NIGHT_THRESHOLDS,
  DRIVER_THRESHOLD,
  CONFIDENCE_THRESHOLDS,
  HRV_SPARSE_THRESHOLD,
} from '../types/symptomRadar';

// ============================================================================
// Constants
// ============================================================================

const CALCULATION_VERSION = '1.4.0';
const BASELINE_DAYS = 28; // Days for baseline calculation
const MAD_TO_RSD = 1.4826; // Conversion factor from MAD to robust standard deviation

// ============================================================================
// Core Calculation Functions
// ============================================================================

/**
 * Directional z-score for metrics where higher = worse
 * Only counts positive deviations (values above baseline)
 */
function directional(z: number): number {
  return Math.max(0, z);
}

/**
 * Inverse directional z-score for metrics where lower = worse
 * Only counts negative deviations (values below baseline)
 */
function directionalInverse(z: number): number {
  return Math.max(0, -z);
}

/**
 * Calculate z-score with division-by-zero protection
 */
function calculateZScore(value: number, baseline: number, mad: number): number {
  const rsd = mad * MAD_TO_RSD;
  if (rsd === 0) return 0; // No variation = no anomaly detectable
  return (value - baseline) / rsd;
}

/**
 * Calculate N-night mean, returns null if insufficient data
 */
function calculateNNightMean(values: number[], n: number): number | null {
  if (values.length < n) return null;
  const subset = values.slice(0, n);
  return subset.reduce((a, b) => a + b, 0) / n;
}

/**
 * Calculate median of an array
 */
function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Calculate Median Absolute Deviation (MAD)
 */
function calculateMAD(values: number[]): number {
  if (values.length === 0) return 0;
  const median = calculateMedian(values);
  const deviations = values.map(v => Math.abs(v - median));
  return calculateMedian(deviations);
}

/**
 * Sigmoid function for score mapping
 */
function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Get radar classification level from score
 */
function getRadarLevel(score: number | null): RadarLevel {
  if (score === null) return 'no_signs';
  if (score <= RADAR_THRESHOLDS.NO_SIGNS_MAX) return 'no_signs';
  if (score <= RADAR_THRESHOLDS.MINOR_SIGNS_MAX) return 'minor_signs';
  return 'major_signs';
}

/**
 * Determine status based on history and today's data
 */
function getStatus(
  validNights: number,
  hasGap: boolean,
  todayDataSufficient: boolean
): RadarStatus {
  if (hasGap) return 'frozen_due_to_gap';
  if (!todayDataSufficient) return 'insufficient_data';
  if (validNights < STATUS_NIGHT_THRESHOLDS.COLLECTING_MAX + 1) return 'collecting';
  if (validNights < STATUS_NIGHT_THRESHOLDS.CALIBRATING_MAX + 1) return 'calibrating';
  if (validNights < STATUS_NIGHT_THRESHOLDS.PROVISIONAL_MAX + 1) return 'provisional';
  return 'active';
}

// ============================================================================
// Signal Processing
// ============================================================================

interface SignalHistory {
  values: number[];
  baseline: SignalBaseline | null;
}

interface TodaySignals {
  temp: number | null;
  rhr: number | null;
  rr: number | null;
  hrv: number | null;
  sleep: number | null;
  inactivity: number | null;
  hrvSampleCount: number;
}

/**
 * Calculate anomaly for a single signal
 */
function calculateSignalAnomaly(
  code: SignalCode,
  todayValue: number | null,
  history: SignalHistory,
  historyValues: number[]
): Omit<SignalData, 'name' | 'unit' | 'driverCode'> {
  const isLowerWorse = SIGNAL_DIRECTION[code] === 'lower_is_worse';
  const weight = SIGNAL_WEIGHTS[code];

  // Check availability
  if (todayValue === null || !history.baseline) {
    return {
      code,
      weight,
      effectiveWeight: weight,
      available: false,
      value: null,
      baseline: null,
      baselineStats: null,
      z_lastNight: null,
      z3: null,
      zDelta: null,
      A1: null,
      A2: null,
      A3: null,
      anomaly: 0,
      contribution: 0,
      isDriver: false,
    };
  }

  const { median, mad, rsd } = history.baseline;

  // Calculate z-scores
  const z_lastNight = calculateZScore(todayValue, median, mad);

  // 3-night mean (trend detection)
  const mean3 = calculateNNightMean(historyValues, 3);
  const z3 = mean3 !== null ? calculateZScore(mean3, median, mad) : null;

  // 7-night step change
  const mean7 = calculateNNightMean(historyValues, 7);
  const zDelta = mean7 !== null
    ? calculateZScore(todayValue - mean7, 0, mad)
    : null;

  // Apply directional transform
  const dirFn = isLowerWorse ? directionalInverse : directional;
  const A1 = dirFn(z_lastNight);
  const A2 = z3 !== null ? dirFn(z3) * 0.85 : 0;
  const A3 = zDelta !== null ? dirFn(zDelta) * 0.70 : 0;

  // Final anomaly = max of the three
  const anomaly = Math.max(A1, A2, A3);
  const isDriver = anomaly >= DRIVER_THRESHOLD;

  return {
    code,
    weight,
    effectiveWeight: weight,
    available: true,
    value: todayValue,
    baseline: median,
    baselineStats: history.baseline,
    z_lastNight,
    z3,
    zDelta,
    A1,
    A2,
    A3,
    anomaly,
    contribution: weight * anomaly,
    isDriver,
  };
}

/**
 * Build full SignalData from partial calculation
 */
function buildSignalData(
  partial: Omit<SignalData, 'name' | 'unit' | 'driverCode'>
): SignalData {
  const display = SIGNAL_DISPLAY[partial.code];
  return {
    ...partial,
    name: display.name,
    unit: display.unit,
    driverCode: SIGNAL_TO_DRIVER[partial.code],
  };
}

// ============================================================================
// IDI Calculation
// ============================================================================

/**
 * Calculate IDI (Illness Deviation Index)
 */
function calculateIDI(
  signals: SignalData[],
  yesterdayEntry: SymptomRadarHistory | null
): IDIComponents {
  // Get available signals with their effective weights
  const availableSignals = signals.filter(s => s.available);

  // Sum of effective weights for renormalization
  const totalWeight = availableSignals.reduce((sum, s) => sum + s.effectiveWeight, 0);

  if (totalWeight === 0) {
    return {
      raw: 0,
      smoothed: 0,
      yesterdayIDI: null,
      yesterdayValid: false,
    };
  }

  // Calculate raw IDI (weighted sum of anomalies)
  const IDI_raw = availableSignals.reduce(
    (sum, s) => sum + (s.effectiveWeight / totalWeight) * s.anomaly,
    0
  );

  // Temporal smoothing with yesterday
  const yesterdayValid = SymptomRadarHistoryService.isYesterdayValid(yesterdayEntry);
  const yesterdayIDI = yesterdayEntry?.idi ?? null;

  const IDI_smoothed =
    yesterdayValid && yesterdayIDI !== null
      ? 0.6 * IDI_raw + 0.4 * yesterdayIDI
      : IDI_raw;

  return {
    raw: IDI_raw,
    smoothed: IDI_smoothed,
    yesterdayIDI,
    yesterdayValid,
  };
}

/**
 * Calculate confidence score (weighted availability)
 */
function calculateConfidence(signals: SignalData[]): number {
  const totalWeight = Object.values(SIGNAL_WEIGHTS).reduce((a, b) => a + b, 0);
  const availableWeight = signals
    .filter(s => s.available && s.value !== null)
    .reduce((sum, s) => sum + s.weight, 0);
  return Math.round((availableWeight / totalWeight) * 100);
}

/**
 * Get drivers (signals with anomaly >= threshold)
 */
function getDrivers(signals: SignalData[]): DriverCode[] {
  return signals
    .filter(s => s.available && s.isDriver)
    .sort((a, b) => b.anomaly - a.anomaly)
    .map(s => s.driverCode);
}

// ============================================================================
// Main Service Class
// ============================================================================

export class SymptomRadarService {
  private static healthKit = HealthKitService;

  /**
   * Calculate Symptom Radar for today
   */
  static async calculate(): Promise<SymptomRadarData> {
    try {
      const startTime = new Date().toISOString();
      console.log(`  📦 [SymptomRadar] Step 1: Loading history... (${startTime})`);
      // 1. Load history (excludes today)
      const history = await SymptomRadarHistoryService.getHistory();
      console.log(`  📦 [SymptomRadar] History loaded (${history.length} entries)`);

      console.log('  📡 [SymptomRadar] Step 2: Fetching signals (this may take time)...');
      // 2. Fetch today's signals and historical baselines
      const { signals, hrvSampleCount, stabilityNightCount } = await this.fetchAndProcessSignals();

      // 3. Count valid nights - use MAX of app history OR HealthKit data availability
      // This allows new users with existing HealthKit data to skip "collecting" phase
      const historyNights = SymptomRadarHistoryService.countValidNights(history);
      const validNights = Math.max(stabilityNightCount, historyNights);

      // 4. Check for data gap in recent history
      // Skip gap check if we have sufficient stability data (21+ nights = reliable baselines)
      // This prevents "paused" status for users with good HealthKit data but sparse Symptom Radar history
      const hasGap = stabilityNightCount >= 21 
        ? false 
        : SymptomRadarHistoryService.hasDataGap(history);
      console.log(`  📊 [SymptomRadar] Step 3-4: validNights=${validNights} (stability=${stabilityNightCount}, history=${historyNights}), hasGap=${hasGap}${stabilityNightCount >= 21 ? ' (gap check skipped - sufficient stability data)' : ''}`);
      const availableCount = signals.filter(s => s.available).length;
      console.log(`  📡 [SymptomRadar] Signals fetched: ${availableCount}/${signals.length} available`);
      
      // Detailed signal breakdown for debugging
      signals.forEach(s => {
        const hasValue = s.value !== null;
        const hasBaseline = s.baseline !== null;
        console.log(`    - ${s.code}: value=${s.value ?? 'null'}, baseline=${hasBaseline ? 'yes' : 'NO (need 5+ nights)'}, available=${s.available}`);
      });

      // 5. Apply HRV half-weight if sparse
      this.applyHRVHalfWeight(signals, hrvSampleCount);

      // 6. Renormalize effective weights for available signals
      this.renormalizeWeights(signals);

      // 7. Calculate confidence
      const confidenceScore = calculateConfidence(signals);
      const todayDataSufficient = confidenceScore >= CONFIDENCE_THRESHOLDS.SUFFICIENT;
      console.log(`  🎯 [SymptomRadar] Step 5-7: confidence=${confidenceScore}%, sufficient=${todayDataSufficient}`);

      // 8. Determine status
      const status = getStatus(validNights, hasGap, todayDataSufficient);

      // 9. Calculate IDI and score
      const yesterdayEntry = history[0] ?? null; // History is sorted newest-first
      const idi = calculateIDI(signals, yesterdayEntry);

      const radarScore = todayDataSufficient
        ? Math.round(100 * sigmoid(1.2 * (idi.smoothed - 1.1)))
        : null;

      const radarLevel = getRadarLevel(radarScore);
      console.log(`  🧮 [SymptomRadar] Step 8-9: status=${status}, score=${radarScore}, level=${radarLevel}`);

      // 10. Get drivers
      const drivers = getDrivers(signals);

      // 11. Save today's entry to history
      const todayCountsAsValid =
        status !== 'frozen_due_to_gap' && status !== 'insufficient_data';

      console.log('  💾 [SymptomRadar] Step 11: Saving to history...');
      await SymptomRadarHistoryService.saveEntry({
        date: SymptomRadarHistoryService.getTodayDateString(),
        idi: idi.smoothed,
        radarScore,
        radarLevel,
        status,
        confidenceScore,
        validNights: validNights + (todayCountsAsValid ? 1 : 0),
      });
      console.log('  ✅ [SymptomRadar] Calculation complete!');

      // 12. Return result
      return {
        radarScore,
        radarLevel,
        status,
        confidenceScore,
        drivers,
        signals,
        idi,
        validNights: validNights + (todayCountsAsValid ? 1 : 0),
        lastCalculated: new Date().toISOString(),
        calculationVersion: CALCULATION_VERSION,
      };
    } catch (error) {
      console.error('❌ [SymptomRadar] Error in calculate():', error);
      return this.createFallbackResult();
    }
  }

  /**
   * Fetch today's signals and calculate baselines
   */
  private static async fetchAndProcessSignals(): Promise<{
    signals: SignalData[];
    hrvSampleCount: number;
    stabilityNightCount: number;
  }> {
    try {
      console.log('    🔍 [SymptomRadar] Fetching stability data...');
      // Fetch stability data (contains historical baselines)
      const stabilityData = await StabilityDataFetcher.fetchStabilityData();
      const nights = stabilityData.nights30d || [];
      const stabilityNightCount = nights.length;
      console.log(`    🔍 [SymptomRadar] Stability data: ${stabilityNightCount} nights`);

      console.log('    🔍 [SymptomRadar] Fetching today signals from HealthKit...');
      // Get today's data from HealthKit
      const todaySignals = await this.fetchTodaySignals();
      console.log('    🔍 [SymptomRadar] Today signals fetched');

      // Build signal histories from stability data
      const signalHistories = this.buildSignalHistories(nights);

      // Calculate anomalies for each signal
      const signals: SignalData[] = [];

      // Temperature
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'TEMP',
            todaySignals.temp,
            signalHistories.TEMP,
            signalHistories.TEMP.values
          )
        )
      );

      // RHR
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'RHR',
            todaySignals.rhr,
            signalHistories.RHR,
            signalHistories.RHR.values
          )
        )
      );

      // Respiratory Rate
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'RR',
            todaySignals.rr,
            signalHistories.RR,
            signalHistories.RR.values
          )
        )
      );

      // HRV
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'HRV',
            todaySignals.hrv,
            signalHistories.HRV,
            signalHistories.HRV.values
          )
        )
      );

      // Sleep
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'SLEEP',
            todaySignals.sleep,
            signalHistories.SLEEP,
            signalHistories.SLEEP.values
          )
        )
      );

      // Inactivity
      signals.push(
        buildSignalData(
          calculateSignalAnomaly(
            'INACTIVITY',
            todaySignals.inactivity,
            signalHistories.INACTIVITY,
            signalHistories.INACTIVITY.values
          )
        )
      );

      return {
        signals,
        hrvSampleCount: todaySignals.hrvSampleCount,
        stabilityNightCount,
      };
    } catch (error) {
      console.error('❌ [SymptomRadar] Error in fetchAndProcessSignals:', error);
      return {
        signals: this.createEmptySignals(),
        hrvSampleCount: 0,
        stabilityNightCount: 0,
      };
    }
  }

  /**
   * Fetch today's signal values from HealthKit
   */
  private static async fetchTodaySignals(): Promise<TodaySignals> {
    const FETCH_TIMEOUT_MS = 8000; // 8 second timeout for all fetches

    try {
      // Fetch sleep data, steps, temperature, and respiratory rate
      // Note: HRV and HR are now fetched separately, filtered to sleep session
      const fetchPromise = Promise.allSettled([
        this.healthKit.getDetailedSleepData(),
        this.healthKit.getSteps(),
        this.healthKit.getWristTemperature(),
        this.healthKit.getRespirationRate(),
      ]);
      
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => {
          console.log('[SymptomRadar] ⏰ fetchTodaySignals timed out after 8s');
          reject(new Error('fetchTodaySignals timeout'));
        }, FETCH_TIMEOUT_MS)
      );
      
      const [sleepResult, stepsResult, tempResult, rrResult] = await Promise.race([
        fetchPromise,
        timeoutPromise,
      ]) as PromiseSettledResult<any>[];

      // Extract values from settled results (null/0 if rejected)
      const sleepData = sleepResult.status === 'fulfilled' ? sleepResult.value : null;
      const steps = stepsResult.status === 'fulfilled' ? stepsResult.value : 0;
      const wristTemp = tempResult.status === 'fulfilled' && 
                        typeof tempResult.value === 'number' && 
                        !isNaN(tempResult.value) 
                        ? tempResult.value : null;
      const respRate = rrResult.status === 'fulfilled' && rrResult.value > 0 ? rrResult.value : null;

      // Log which fetches failed for debugging
      if (sleepResult.status === 'rejected') {
        console.log('    [SymptomRadar] Sleep fetch failed:', (sleepResult.reason as Error)?.message || 'Unknown');
      }
      if (stepsResult.status === 'rejected') {
        console.log('    [SymptomRadar] Steps fetch failed:', (stepsResult.reason as Error)?.message || 'Unknown');
      }
      if (tempResult.status === 'rejected') {
        console.log('    [SymptomRadar] Temperature fetch failed:', (tempResult.reason as Error)?.message || 'Unknown');
      }
      if (rrResult.status === 'rejected') {
        console.log('    [SymptomRadar] Respiratory rate fetch failed:', (rrResult.reason as Error)?.message || 'Unknown');
      }

      // Extract sleep session window (handles 'N/A' defaults)
      const sleepStartMs = sleepData?.sleepStartDate && sleepData.sleepStartDate !== 'N/A'
        ? new Date(sleepData.sleepStartDate).getTime()
        : null;
      const sleepEndMs = sleepData?.sleepEndDate && sleepData.sleepEndDate !== 'N/A'
        ? new Date(sleepData.sleepEndDate).getTime()
        : null;

      // Calculate sleep duration from sleep data (in minutes)
      const sleepMinutes = sleepData
        ? (sleepData.coreSleep + sleepData.deepSleep + sleepData.remSleep + sleepData.asleepSleep) * 60
        : null;

      // Calculate sedentary hours using proper hourly step counting
      // This matches how baseline is calculated for fair comparison
      const inactivity = await this.calculateTodayInactivity();

      // Get HRV during last night's sleep session (not generic "latest" value)
      // This ensures apples-to-apples comparison with historical sleep-session baselines
      let todayHRV: number | null = null;
      let hrvSampleCount = 0;

      if (sleepStartMs && sleepEndMs) {
        try {
          const allHrvSamples = await this.healthKit.getHistoricalHRVData(2);
          const sleepHrvSamples = allHrvSamples
            .filter(s => {
              const ts = new Date(s.startDate).getTime();
              return ts >= sleepStartMs && ts <= sleepEndMs;
            })
            .map(s => Number(s.value));

          hrvSampleCount = sleepHrvSamples.length;
          if (sleepHrvSamples.length > 0) {
            todayHRV = calculateMedian(sleepHrvSamples);
          }
        } catch (e) {
          console.log('    [SymptomRadar] Sleep-session HRV fetch failed:', (e as Error)?.message || 'Unknown');
        }
      }

      // Get RHR Min (lowest heart rate during sleep, not generic "latest" value)
      // This ensures apples-to-apples comparison with historical sleep-session baselines
      let rhr: number | null = null;

      if (sleepStartMs && sleepEndMs) {
        try {
          const allHrSamples = await this.healthKit.getHistoricalHeartRateData(2);
          const sleepHrSamples = allHrSamples
            .filter(s => {
              const ts = new Date(s.startDate).getTime();
              return ts >= sleepStartMs && ts <= sleepEndMs;
            })
            .map(s => Number(s.value));

          if (sleepHrSamples.length > 0) {
            rhr = Math.min(...sleepHrSamples);
          }
        } catch (e) {
          console.log('    [SymptomRadar] Sleep-session HR fetch failed:', (e as Error)?.message || 'Unknown');
        }
      }

      console.log(`    📊 [SymptomRadar] Today's raw values (sleep-session aligned):`);
      console.log(`      TEMP=${wristTemp}, RHR=${rhr}, RR=${respRate}, HRV=${todayHRV}, SLEEP=${sleepMinutes}min, INACTIVITY=${inactivity}hrs`);
      
      return {
        temp: wristTemp,
        rhr,
        rr: respRate,
        hrv: todayHRV,
        sleep: sleepMinutes,
        inactivity,
        hrvSampleCount,
      };
    } catch (error) {
      console.error('❌ Error fetching today signals:', error);
      return {
        temp: null,
        rhr: null,
        rr: null,
        hrv: null,
        sleep: null,
        inactivity: null,
        hrvSampleCount: 0,
      };
    }
  }

  /**
   * Calculate today's sedentary hours using proper hourly step counting.
   * Only counts completed waking hours (6 AM to current hour, capped at 10 PM).
   * This matches how baseline is calculated for fair partial-day comparison.
   */
  private static async calculateTodayInactivity(): Promise<number | null> {
    const SEDENTARY_THRESHOLD = 250;
    const WAKING_START = 6;
    const WAKING_END = 22; // 10 PM (exclusive - we count hours 6-21)
    
    const currentHour = new Date().getHours();
    const lastCompleteHour = Math.min(currentHour, WAKING_END); // Cap at 10 PM
    const wakingHoursElapsed = Math.max(0, lastCompleteHour - WAKING_START);
    
    // Before 6 AM or no complete waking hours yet
    if (wakingHoursElapsed === 0) {
      console.log(`    🚶 [SymptomRadar] Inactivity: no waking hours yet (currentHour=${currentHour})`);
      return null;
    }
    
    try {
      // Fetch today's step samples
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const stepSamples = await this.healthKit.getStepSamples(todayStart, new Date());
      
      if (!stepSamples || stepSamples.length === 0) {
        console.log('    🚶 [SymptomRadar] Inactivity: no step samples for today');
        return null;
      }
      
      // Bucket by hour and count sedentary hours (only completed hours, capped at 10 PM)
      const hourlySteps = new Map<number, number>();
      for (let h = WAKING_START; h < lastCompleteHour; h++) {
        hourlySteps.set(h, 0);
      }
      
      stepSamples.forEach((sample: any) => {
        const dateStr = sample.start || sample.startDate;
        if (!dateStr) return;
        
        const sampleDate = new Date(dateStr);
        const sampleHour = sampleDate.getHours();
        
        // Only count waking hours up to last complete hour
        if (sampleHour >= WAKING_START && sampleHour < lastCompleteHour) {
          const current = hourlySteps.get(sampleHour) || 0;
          const stepCount = sample.quantity ?? sample.value ?? 0;
          hourlySteps.set(sampleHour, current + stepCount);
        }
      });
      
      // Count sedentary hours
      let sedentaryCount = 0;
      hourlySteps.forEach((steps) => {
        if (steps < SEDENTARY_THRESHOLD) sedentaryCount++;
      });
      
      console.log(`    🚶 [SymptomRadar] Inactivity: ${sedentaryCount} sedentary hours (of ${wakingHoursElapsed} elapsed, ${stepSamples.length} samples)`);
      return sedentaryCount;
    } catch (error) {
      console.error('    ❌ [SymptomRadar] Error calculating today inactivity:', error);
      return null;
    }
  }

  /**
   * Build signal histories and baselines from stability data
   */
  private static buildSignalHistories(
    nights: any[]
  ): Record<SignalCode, SignalHistory> {
    console.log(`    📅 [SymptomRadar] Building baselines from ${nights.length} nights of history`);
    
    const extractValues = (key: string): number[] => {
      return nights
        .map(n => n[key])
        .filter((v): v is number => typeof v === 'number' && v > 0);
    };

    const buildHistory = (values: number[], signalName: string): SignalHistory => {
      console.log(`      ${signalName}: ${values.length} nights of data (need 5 for baseline)`);
      if (values.length < 5) {
        return { values, baseline: null };
      }
      const median = calculateMedian(values);
      const mad = calculateMAD(values);
      return {
        values,
        baseline: {
          median,
          mad,
          rsd: mad * MAD_TO_RSD,
          lastUpdated: new Date().toISOString(),
        },
      };
    };

    // For INACTIVITY, use partial-day values based on current hour
    // This ensures fair comparison between today (partial) and baseline (partial)
    const inactivityHistory = this.buildPartialDayInactivityHistory(nights);

    return {
      TEMP: buildHistory(extractValues('wristTemperature'), 'TEMP'),
      RHR: buildHistory(extractValues('rhr'), 'RHR'),
      RR: buildHistory(extractValues('respiratoryRate'), 'RR'),
      HRV: buildHistory(extractValues('hrv'), 'HRV'),
      SLEEP: buildHistory(
        nights
          .map(n => (n.timeInBed || 0) * (n.sleepEfficiency || 0) / 100)
          .filter(v => v > 0),
        'SLEEP'
      ),
      INACTIVITY: inactivityHistory,
    };
  }

  /**
   * Build partial-day inactivity baseline.
   * Uses the same time window as today's calculation for fair comparison.
   * E.g., at noon, compare today's 6 AM - noon to historical 6 AM - noon.
   */
  private static buildPartialDayInactivityHistory(nights: any[]): SignalHistory {
    const WAKING_START = 6;
    const WAKING_END = 22;
    const currentHour = new Date().getHours();
    const lastCompleteHour = Math.min(currentHour, WAKING_END);
    const hoursToInclude = Math.max(0, lastCompleteHour - WAKING_START);
    
    console.log(`      INACTIVITY: partial-day mode (hours 6-${lastCompleteHour}, ${hoursToInclude} hours)`);
    
    // Before 6 AM or no waking hours yet
    if (hoursToInclude === 0) {
      console.log(`      INACTIVITY: 0 days (no waking hours yet)`);
      return { values: [], baseline: null };
    }
    
    // Extract partial-day values from historical nights
    const partialDayValues = nights
      .filter(n => n.sedentaryHourly && n.sedentaryHourly.length >= hoursToInclude)
      .map(n => {
        // Sum only the hours that have elapsed today (0 to hoursToInclude)
        const partialSum = n.sedentaryHourly!
          .slice(0, hoursToInclude)
          .reduce((a: number, b: number) => a + b, 0);
        return partialSum;
      });
    
    console.log(`      INACTIVITY: ${partialDayValues.length} days of partial-day data (need 5 for baseline)`);
    
    if (partialDayValues.length < 5) {
      return { values: partialDayValues, baseline: null };
    }
    
    const median = calculateMedian(partialDayValues);
    const mad = calculateMAD(partialDayValues);
    
    return {
      values: partialDayValues,
      baseline: {
        median,
        mad,
        rsd: mad * MAD_TO_RSD,
        lastUpdated: new Date().toISOString(),
      },
    };
  }

  /**
   * Apply half-weight to HRV if sparse data
   */
  private static applyHRVHalfWeight(signals: SignalData[], hrvSampleCount: number): void {
    const hrvSignal = signals.find(s => s.code === 'HRV');
    if (hrvSignal && hrvSampleCount < HRV_SPARSE_THRESHOLD) {
      hrvSignal.effectiveWeight = hrvSignal.weight * 0.5;
    }
  }

  /**
   * Renormalize effective weights for available signals
   */
  private static renormalizeWeights(signals: SignalData[]): void {
    const availableSignals = signals.filter(s => s.available);
    const totalWeight = availableSignals.reduce((sum, s) => sum + s.effectiveWeight, 0);

    if (totalWeight > 0) {
      availableSignals.forEach(s => {
        s.contribution = (s.effectiveWeight / totalWeight) * s.anomaly;
      });
    }
  }

  /**
   * Create empty signals array
   */
  private static createEmptySignals(): SignalData[] {
    const codes: SignalCode[] = ['TEMP', 'RHR', 'RR', 'HRV', 'SLEEP', 'INACTIVITY'];
    return codes.map(code => {
      const display = SIGNAL_DISPLAY[code];
      return {
        code,
        name: display.name,
        unit: display.unit,
        weight: SIGNAL_WEIGHTS[code],
        effectiveWeight: SIGNAL_WEIGHTS[code],
        available: false,
        value: null,
        baseline: null,
        baselineStats: null,
        z_lastNight: null,
        z3: null,
        zDelta: null,
        A1: null,
        A2: null,
        A3: null,
        anomaly: 0,
        contribution: 0,
        driverCode: SIGNAL_TO_DRIVER[code],
        isDriver: false,
      };
    });
  }

  /**
   * Create fallback result for error cases
   */
  private static createFallbackResult(): SymptomRadarData {
    return {
      radarScore: null,
      radarLevel: 'no_signs',
      status: 'insufficient_data',
      confidenceScore: 0,
      drivers: [],
      signals: this.createEmptySignals(),
      idi: {
        raw: 0,
        smoothed: 0,
        yesterdayIDI: null,
        yesterdayValid: false,
      },
      validNights: 0,
      lastCalculated: new Date().toISOString(),
      calculationVersion: CALCULATION_VERSION,
    };
  }
}

