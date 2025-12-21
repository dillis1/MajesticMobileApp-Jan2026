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
      console.log('  📦 [SymptomRadar] Step 1: Loading history...');
      // 1. Load history (excludes today)
      const history = await SymptomRadarHistoryService.getHistory();
      console.log(`  📦 [SymptomRadar] History loaded (${history.length} entries)`);

      // 2. Count valid nights from PAST entries only
      const validNights = SymptomRadarHistoryService.countValidNights(history);

      // 3. Check for data gap in recent history
      const hasGap = SymptomRadarHistoryService.hasDataGap(history);
      console.log(`  📊 [SymptomRadar] Step 2-3: validNights=${validNights}, hasGap=${hasGap}`);

      console.log('  📡 [SymptomRadar] Step 4: Fetching signals (this may take time)...');
      // 4. Fetch today's signals and historical baselines
      const { signals, hrvSampleCount } = await this.fetchAndProcessSignals();
      const availableCount = signals.filter(s => s.available).length;
      console.log(`  📡 [SymptomRadar] Signals fetched: ${availableCount}/${signals.length} available`);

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
  }> {
    try {
      // Fetch stability data (contains historical baselines)
      const stabilityData = await StabilityDataFetcher.fetchStabilityData();
      const nights = stabilityData.nights30d || [];

      // Get today's data from HealthKit
      const todaySignals = await this.fetchTodaySignals();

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
      };
    } catch (error) {
      console.error('❌ Error fetching signals:', error);
      return {
        signals: this.createEmptySignals(),
        hrvSampleCount: 0,
      };
    }
  }

  /**
   * Fetch today's signal values from HealthKit
   */
  private static async fetchTodaySignals(): Promise<TodaySignals> {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const startOfToday = new Date(today);
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);

    try {
      // Fetch various data types
      const [sleepData, hrvValue, heartRate, steps] = await Promise.all([
        this.healthKit.getDetailedSleepData(),
        this.healthKit.getHeartRateVariability(),
        this.healthKit.getHeartRate(),
        this.healthKit.getSteps(),
      ]);

      // Get wrist temperature if available (Series 8+)
      let wristTemp: number | null = null;
      try {
        const tempValue = await this.healthKit.getWristTemperature();
        if (tempValue > 0) {
          wristTemp = tempValue;
        }
      } catch {
        // Not available on this device
      }

      // Get respiratory rate if available
      let respRate: number | null = null;
      try {
        const rrValue = await this.healthKit.getRespirationRate();
        if (rrValue > 0) {
          respRate = rrValue;
        }
      } catch {
        // Not available
      }

      // Calculate sleep duration from sleep data (in minutes)
      const sleepMinutes = sleepData
        ? (sleepData.coreSleep + sleepData.deepSleep + sleepData.remSleep + sleepData.asleepSleep) * 60
        : null;

      // Calculate sedentary hours (hours with <250 steps)
      // For simplicity, use inverse of steps as a proxy
      const inactivity = steps > 0
        ? Math.max(0, 16 - steps / 1000) // Rough estimate
        : null;

      // HRV is a single value from HealthKit
      const hrvSampleCount = hrvValue > 0 ? 1 : 0;

      // Get HRV for today
      const todayHRV: number | null = hrvValue > 0 ? hrvValue : null;

      // Get RHR (minimum heart rate during rest)
      let rhr: number | null = null;
      if (heartRate > 0) {
        rhr = heartRate;
      }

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
   * Build signal histories and baselines from stability data
   */
  private static buildSignalHistories(
    nights: any[]
  ): Record<SignalCode, SignalHistory> {
    const extractValues = (key: string): number[] => {
      return nights
        .map(n => n[key])
        .filter((v): v is number => typeof v === 'number' && v > 0);
    };

    const buildHistory = (values: number[]): SignalHistory => {
      if (values.length < 7) {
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

    return {
      TEMP: buildHistory(extractValues('wristTemperature')),
      RHR: buildHistory(extractValues('rhr')),
      RR: buildHistory(extractValues('respiratoryRate')),
      HRV: buildHistory(extractValues('hrv')),
      SLEEP: buildHistory(
        nights
          .map(n => (n.timeInBed || 0) * (n.sleepEfficiency || 0) / 100)
          .filter(v => v > 0)
      ),
      INACTIVITY: buildHistory(extractValues('sedentaryHours')),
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

