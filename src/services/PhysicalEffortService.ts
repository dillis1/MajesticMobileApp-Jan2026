/**
 * Physical Effort Service
 * 
 * Calculates and manages Physical Effort data from Apple Health.
 * Uses HKQuantityTypeIdentifierPhysicalEffort (iOS 17+) as primary source,
 * falls back to ActiveEnergyBurned for older iOS versions.
 */

import { Platform, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HealthKitService from './HealthKitBridge';
import { WorkoutDataFetcher } from './WorkoutDataFetcher';
import { HealthKitNotInitializedError, HealthKitNoDataError } from './HealthKitErrors';
import { 
  PhysicalEffortSource,
  PhysicalEffortStatus,
  PhysicalEffortData,
  PhysicalEffortBaseline,
  DailyPhysicalEffort,
  ActivitySummary,
  WorkoutSummary,
  getActivityBand,
  PHYSICAL_EFFORT_STORAGE_KEYS,
} from '../types/physicalEffort';

// Constants
const BASELINE_DATA_DAYS = 28;
const MIN_DAYS_BUILDING = 7;
const MAX_HISTORY_DAYS = 30; // Reduced from 365 for faster loading

export class PhysicalEffortService {
  private healthKit: typeof HealthKitService;

  constructor() {
    console.log('[CRASH-TRACE] 5️⃣ PhysicalEffortService constructing...');
    this.healthKit = HealthKitService;
    console.log('[CRASH-TRACE] 6️⃣ PhysicalEffortService constructed successfully');
  }

  private lastDetectionReason: string = '';

  /**
   * Detect which data source is available
   * Checks for iOS 17+ Physical Effort, falls back to steps-based calculation
   */
  async detectSource(): Promise<PhysicalEffortSource> {
    console.log('[CRASH-TRACE] 7️⃣ detectSource() called...');
    const isIOS17Plus = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;
    console.log(`[PhysicalEffort] iOS version: ${Platform.Version}, isIOS17Plus: ${isIOS17Plus}`);
    
    if (!isIOS17Plus) {
      this.lastDetectionReason = 'iOS < 17 - using steps-based calculation';
      return 'activeEnergy';
    }

    // Check if native method was compiled into the app
    const { AppleHealthKit } = NativeModules;
    const methodExists = typeof AppleHealthKit?.getPhysicalEffortSamples === 'function';
    console.log(`[PhysicalEffort] Native method exists on AppleHealthKit: ${methodExists}`);
    
    if (!methodExists) {
      this.lastDetectionReason = 'Native method not found - rebuild iOS with: cd ios && pod install';
      return 'activeEnergy';
    }

    // Try native call with full error handling
    // NOTE: Do NOT call initialize() here - it causes crashes
    try {
      console.log('[CRASH-TRACE] 8️⃣ About to call healthKit.getPhysicalEffortSamples(7)...');
      console.log('[PhysicalEffort] Attempting native getPhysicalEffortSamples call...');
      const samples = await this.healthKit.getPhysicalEffortSamples(7);
      console.log('[CRASH-TRACE] 9️⃣ getPhysicalEffortSamples returned successfully');
      console.log(`[PhysicalEffort] Native call succeeded: ${samples?.length ?? 0} samples`);
      
      if (samples && samples.length > 0) {
        this.lastDetectionReason = `Found ${samples.length} Physical Effort samples from Apple Health`;
        return 'physicalEffort';
      }
      this.lastDetectionReason = 'No Physical Effort data in Apple Health - using steps';
    } catch (error) {
      console.log('[CRASH-TRACE] ⚠️ detectSource caught error:', error);
      // Handle specific errors gracefully
      if (error instanceof HealthKitNotInitializedError) {
        console.log('[CRASH-TRACE] ℹ️ Error type: HealthKitNotInitializedError');
        this.lastDetectionReason = 'HealthKit not initialized yet - using steps';
      } else if (error instanceof HealthKitNoDataError) {
        console.log('[CRASH-TRACE] ℹ️ Error type: HealthKitNoDataError');
        this.lastDetectionReason = 'Physical Effort not available on device - using steps';
      } else {
        console.log('[CRASH-TRACE] ℹ️ Error type: Unknown -', error instanceof Error ? error.constructor.name : typeof error);
        this.lastDetectionReason = `Physical Effort error: ${error instanceof Error ? error.message : String(error)}`;
      }
      console.log('[PhysicalEffort] Detection fallback:', this.lastDetectionReason);
    }
    
    return 'activeEnergy';
  }

  /**
   * Get today's Physical Effort value
   */
  async getTodayValue(source: PhysicalEffortSource): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (source === 'physicalEffort') {
      try {
        const samples = await this.healthKit.getPhysicalEffortSamples(1);
        if (samples && samples.length > 0) {
          // Sum all samples from today
          const todaySamples = samples.filter(s => {
            const sampleDate = new Date(s.startDate);
            return sampleDate >= today;
          });
          return todaySamples.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
        }
      } catch (error) {
        console.log('[PhysicalEffort] Error getting Physical Effort samples:', error);
      }
      return 0;
    } else {
      // Active Energy fallback - use steps/100 to match historical calculation
      try {
        const samples = await this.healthKit.getStepSamples(today, new Date());
        if (samples && samples.length > 0) {
          // Sum all steps from today and convert to pseudo-effort (same as historical)
          const totalSteps = samples.reduce((sum, s) => {
            return sum + (Number(s.quantity || s.value) || 0);
          }, 0);
          // Convert steps to effort using same formula as historical data
          const effort = totalSteps / 100;
          console.log(`[PhysicalEffort] Today steps: ${totalSteps}, effort: ${effort}`);
          return effort;
        }
      } catch (error) {
        console.log('[PhysicalEffort] Error getting steps for Active Energy fallback:', error);
      }
      return 0;
    }
  }

  /**
   * Get historical data for baseline calculation and charts
   */
  async getHistoricalData(source: PhysicalEffortSource, days: number): Promise<DailyPhysicalEffort[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const dailyData: Map<string, number> = new Map();

    if (source === 'physicalEffort') {
      try {
        const samples = await this.healthKit.getPhysicalEffortSamples(days);
        if (samples) {
          samples.forEach(sample => {
            const date = new Date(sample.startDate).toISOString().split('T')[0];
            const current = dailyData.get(date) || 0;
            dailyData.set(date, current + (Number(sample.value) || 0));
          });
        }
      } catch (error) {
        console.log('[PhysicalEffort] Error getting historical Physical Effort:', error);
      }
    } else {
      // Active Energy - need to get daily summaries
      // For now, get step samples as a proxy for activity
      try {
        const samples = await this.healthKit.getStepSamples(startDate, endDate);
        // Convert steps to pseudo-effort (simplified - in production would use actual energy)
        samples.forEach(sample => {
          const date = new Date(sample.start || sample.startDate).toISOString().split('T')[0];
          const value = Number(sample.quantity || sample.value) || 0;
          // Roughly estimate effort from steps (simplified)
          const effort = value / 100; // Very rough conversion
          const current = dailyData.get(date) || 0;
          dailyData.set(date, current + effort);
        });
      } catch (error) {
        console.log('[PhysicalEffort] Error getting historical Active Energy:', error);
      }
    }

    // Convert to array sorted by date
    const result: DailyPhysicalEffort[] = [];
    dailyData.forEach((value, date) => {
      result.push({ date, value, source });
    });
    result.sort((a, b) => a.date.localeCompare(b.date));

    return result;
  }

  /**
   * Calculate or retrieve baseline
   */
  async getBaseline(source: PhysicalEffortSource): Promise<PhysicalEffortBaseline | null> {
    // Check stored baseline
    const storedBaseline = await this.loadBaseline();
    
    // If source changed, reset baseline
    if (storedBaseline && storedBaseline.source !== source) {
      console.log('[PhysicalEffort] Source changed, resetting baseline');
      await this.clearBaseline();
      return null;
    }

    // Get historical data
    const history = await this.getHistoricalData(source, BASELINE_DATA_DAYS);
    const dataDays = history.length;

    if (dataDays === 0) {
      return null;
    }

    // Calculate mean
    const sum = history.reduce((total, d) => total + d.value, 0);
    const mean28d = sum / dataDays;

    const baseline: PhysicalEffortBaseline = {
      source,
      mean28d,
      dataDays,
      lastUpdated: new Date().toISOString(),
    };

    // Save baseline
    await this.saveBaseline(baseline);

    return baseline;
  }

  /**
   * Calculate baseline from pre-fetched history data (avoids duplicate fetch)
   */
  private async calculateBaselineFromHistory(
    history: DailyPhysicalEffort[],
    source: PhysicalEffortSource
  ): Promise<PhysicalEffortBaseline | null> {
    // Check for source change (preserve existing behavior)
    const storedBaseline = await this.loadBaseline();
    if (storedBaseline && storedBaseline.source !== source) {
      console.log('[PhysicalEffort] Source changed, resetting baseline');
      await this.clearBaseline();
    }

    // Use last 28 days from history (history is sorted oldest→newest)
    const baselineHistory = history.slice(-BASELINE_DATA_DAYS);
    const dataDays = baselineHistory.length;

    if (dataDays === 0) return null;

    const sum = baselineHistory.reduce((total, d) => total + d.value, 0);
    const mean28d = sum / dataDays;

    const baseline: PhysicalEffortBaseline = {
      source,
      mean28d,
      dataDays,
      lastUpdated: new Date().toISOString(),
    };

    // Save baseline (preserve existing behavior)
    await this.saveBaseline(baseline);

    return baseline;
  }

  /**
   * Get status based on data availability
   */
  getStatus(dataDays: number): PhysicalEffortStatus {
    if (dataDays < MIN_DAYS_BUILDING) {
      return 'building_baseline';
    }
    if (dataDays < BASELINE_DATA_DAYS) {
      return 'baseline_stabilizing';
    }
    return 'active';
  }

  /**
   * Get activity summary for today
   */
  async getActivitySummaryToday(): Promise<ActivitySummary> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let steps = 0;
    let activeCalories = 0;
    let exerciseMinutes = 0;
    let walkingDistance = 0;
    const workouts: WorkoutSummary[] = [];

    try {
      // Get steps
      const stepsResult = await this.healthKit.getSteps();
      steps = stepsResult || 0;
    } catch (error) {
      console.log('[PhysicalEffort] Error getting steps:', error);
    }

    try {
      // Get active calories (API is getActiveCalories in HealthKitBridge)
      const caloriesResult =
        typeof this.healthKit.getActiveCalories === 'function'
          ? await this.healthKit.getActiveCalories()
          : 0;
      activeCalories = caloriesResult || 0;
    } catch (error) {
      console.log('[PhysicalEffort] Error getting calories:', error);
      activeCalories = 0;
    }

    try {
      // Get walking distance
      const distanceResult = await this.healthKit.getDistance();
      // Convert to km if in meters
      walkingDistance = distanceResult ? distanceResult / 1000 : 0;
    } catch (error) {
      console.log('[PhysicalEffort] Error getting distance:', error);
    }

    try {
      // Get workouts from today using WorkoutDataFetcher
      const workoutSamples = await WorkoutDataFetcher.fetchWorkouts(today, new Date());
      if (workoutSamples && workoutSamples.length > 0) {
        workoutSamples.forEach(w => {
          workouts.push({
            type: w.type || 'Unknown',
            duration: Math.round(w.duration),
            calories: Math.round(w.calories || 0),
            startTime: w.startDate,
          });

          // Add to exercise minutes
          exerciseMinutes += w.duration;
        });
      }
    } catch (error) {
      console.log('[PhysicalEffort] Error getting workouts:', error);
    }

    return {
      steps: Math.round(steps),
      activeCalories: Math.round(activeCalories),
      exerciseMinutes: Math.round(exerciseMinutes),
      walkingDistance: Math.round(walkingDistance * 10) / 10, // 1 decimal
      workouts,
    };
  }

  /**
   * Main calculation method
   */
  async calculate(): Promise<PhysicalEffortData> {
    console.log('[PhysicalEffort] Starting calculation...');

    // Detect source
    const source = await this.detectSource();
    console.log('[PhysicalEffort] Using source:', source);

    // Get today's value
    const todayValue = await this.getTodayValue(source);
    console.log('[PhysicalEffort] Today value:', todayValue);

    // SINGLE FETCH: Get history for charts (30 days)
    const history = await this.getHistoricalData(source, MAX_HISTORY_DAYS);

    // Calculate baseline FROM history (no separate fetch)
    const baseline = await this.calculateBaselineFromHistory(history, source);
    console.log('[PhysicalEffort] Baseline:', baseline);

    // Calculate percentage of baseline
    let todayPctOfBaseline = 0;
    if (baseline && baseline.mean28d > 0) {
      todayPctOfBaseline = (todayValue / baseline.mean28d) * 100;
    }

    // Get status
    const dataDays = baseline?.dataDays || 0;
    const status = this.getStatus(dataDays);

    // Get activity band
    const band = getActivityBand(todayPctOfBaseline);

    const result: PhysicalEffortData = {
      todayValue: Math.round(todayValue * 10) / 10,
      todayPctOfBaseline: Math.round(todayPctOfBaseline),
      band,
      source,
      status,
      dataDays,
      baseline,
      history,
      lastCalculated: new Date().toISOString(),
    };

    console.log('[PhysicalEffort] Calculation complete:', {
      todayValue: result.todayValue,
      pctOfBaseline: result.todayPctOfBaseline,
      band: result.band,
      status: result.status,
      source: result.source,
      detectionReason: this.lastDetectionReason,
    });

    return result;
  }

  // Storage helpers
  private async loadBaseline(): Promise<PhysicalEffortBaseline | null> {
    try {
      const stored = await AsyncStorage.getItem(PHYSICAL_EFFORT_STORAGE_KEYS.BASELINE);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.log('[PhysicalEffort] Error loading baseline:', error);
    }
    return null;
  }

  private async saveBaseline(baseline: PhysicalEffortBaseline): Promise<void> {
    try {
      await AsyncStorage.setItem(
        PHYSICAL_EFFORT_STORAGE_KEYS.BASELINE,
        JSON.stringify(baseline)
      );
    } catch (error) {
      console.log('[PhysicalEffort] Error saving baseline:', error);
    }
  }

  private async clearBaseline(): Promise<void> {
    try {
      await AsyncStorage.removeItem(PHYSICAL_EFFORT_STORAGE_KEYS.BASELINE);
    } catch (error) {
      console.log('[PhysicalEffort] Error clearing baseline:', error);
    }
  }
}

// Singleton instance
let physicalEffortServiceInstance: PhysicalEffortService | null = null;

export function getPhysicalEffortService(): PhysicalEffortService {
  if (!physicalEffortServiceInstance) {
    physicalEffortServiceInstance = new PhysicalEffortService();
  }
  return physicalEffortServiceInstance;
}
