/**
 * Rollup Calculator
 * Calculates acute/chronic load with EWMA and load ratio
 */

import {
  RollupCalculationInput,
  RollupCalculationResult,
  LoadFocusDistribution,
  LoadRatioStatus,
  WorkoutData,
  TrainingLoadHistory,
  DEFAULT_TRAINING_LOAD_CONFIG,
} from '../types/trainingLoad';

export class RollupCalculator {
  /**
   * Calculate acute and chronic load rollups
   */
  static calculateRollups(input: RollupCalculationInput): RollupCalculationResult {
    const { workoutHistory, currentDate, previousChronicLoad } = input;

    console.log('🔄 [RollupCalculator] calculateRollups called');
    console.log(`📊 [RollupCalculator] Input: ${workoutHistory.length} workouts, previousChronicLoad: ${previousChronicLoad || 'none'}`);

    // Sort workouts by date
    const sortedWorkouts = this.sortWorkoutsByDate(workoutHistory);
    console.log(`📊 [RollupCalculator] Sorted ${sortedWorkouts.length} workouts by date`);

    // Log workouts with EPOC
    const workoutsWithEPOC = sortedWorkouts.filter(w => w.epoc && w.epoc > 0);
    console.log(`📊 [RollupCalculator] Workouts with EPOC: ${workoutsWithEPOC.length}/${sortedWorkouts.length}`);
    if (workoutsWithEPOC.length > 0) {
      workoutsWithEPOC.forEach((w, i) => {
        const date = new Date(w.endDate);
        const daysAgo = Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
        console.log(`   Workout ${i + 1}: ${w.type}, ${daysAgo} days ago, EPOC=${w.epoc?.toFixed(1) || 'N/A'}`);
      });
    }

    // Get current date as timestamp
    const currentTimestamp = new Date(currentDate).getTime();

    // Calculate acute load (7-day rolling sum)
    const acuteLoad = this.calculateAcuteLoad(sortedWorkouts, currentTimestamp);
    console.log(`📊 [RollupCalculator] Acute Load (7d): ${acuteLoad.toFixed(1)}`);

    // Calculate chronic load (28-day EWMA)
    const chronicLoad = this.calculateChronicLoad(
      sortedWorkouts,
      currentTimestamp,
      previousChronicLoad
    );
    console.log(`📊 [RollupCalculator] Chronic Load (28d EWMA): ${chronicLoad.toFixed(1)}`);

    // Calculate load ratio
    const loadRatio = chronicLoad > 0 ? acuteLoad / chronicLoad : 0;
    console.log(`📊 [RollupCalculator] Load Ratio: ${loadRatio.toFixed(2)} (Acute=${acuteLoad.toFixed(1)} / Chronic=${chronicLoad.toFixed(1)})`);

    // Get load ratio status
    const loadRatioStatus = this.getLoadRatioStatus(loadRatio);

    // Aggregate load focus
    const aggregatedLoadFocus = this.aggregateLoadFocus(sortedWorkouts, currentTimestamp);
    console.log(`📊 [RollupCalculator] Training Mix: Low=${aggregatedLoadFocus.lowAerobicPct.toFixed(1)}%, High=${aggregatedLoadFocus.highAerobicPct.toFixed(1)}%, Anaerobic=${aggregatedLoadFocus.anaerobicPct.toFixed(1)}%`);

    // Count workouts
    const workoutCount7d = this.countWorkoutsInPeriod(sortedWorkouts, currentTimestamp, 7);
    const workoutCount28d = this.countWorkoutsInPeriod(sortedWorkouts, currentTimestamp, 28);
    console.log(`📊 [RollupCalculator] Workout counts: 7d=${workoutCount7d}, 28d=${workoutCount28d}`);

    return {
      acuteLoad,
      chronicLoad,
      loadRatio,
      loadRatioStatus,
      aggregatedLoadFocus,
      workoutCount7d,
      workoutCount28d,
    };
  }

  /**
   * Calculate acute load (7-day rolling sum)
   */
  private static calculateAcuteLoad(
    workouts: WorkoutData[],
    currentTimestamp: number
  ): number {
    const sevenDaysAgo = currentTimestamp - 7 * 24 * 60 * 60 * 1000;
    
    const workoutsIn7d = workouts.filter(w => {
      const workoutTime = new Date(w.endDate).getTime();
      return workoutTime >= sevenDaysAgo && workoutTime <= currentTimestamp;
    });
    
    console.log(`📊 [RollupCalculator] calculateAcuteLoad: Found ${workoutsIn7d.length} workouts in last 7 days`);
    workoutsIn7d.forEach((w, i) => {
      console.log(`   Workout ${i + 1}: EPOC=${w.epoc?.toFixed(1) || 0}, Date=${w.endDate}`);
    });
    
    const acuteLoad = workoutsIn7d.reduce((sum, w) => sum + (w.epoc || 0), 0);
    console.log(`📊 [RollupCalculator] calculateAcuteLoad: Sum of EPOC = ${acuteLoad.toFixed(1)}`);
    
    return acuteLoad;
  }

  /**
   * Calculate chronic load (28-day EWMA)
   */
  private static calculateChronicLoad(
    workouts: WorkoutData[],
    currentTimestamp: number,
    previousChronicLoad?: number
  ): number {
    const alpha = DEFAULT_TRAINING_LOAD_CONFIG.chronicLoadAlpha;

    // Get today's EPOC
    const todayStart = new Date(currentTimestamp);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(currentTimestamp);
    todayEnd.setHours(23, 59, 59, 999);

    const todayEPOC = workouts
      .filter(w => {
        const workoutTime = new Date(w.endDate).getTime();
        return workoutTime >= todayStart.getTime() && workoutTime <= todayEnd.getTime();
      })
      .reduce((sum, w) => sum + (w.epoc || 0), 0);

    // If no previous chronic load, calculate from 28-day history
    if (previousChronicLoad === undefined || previousChronicLoad === 0) {
      return this.calculateInitialChronicLoad(workouts, currentTimestamp);
    }

    // EWMA: chronic_new = alpha × today_epoc + (1 - alpha) × chronic_old
    return alpha * todayEPOC + (1 - alpha) * previousChronicLoad;
  }

  /**
   * Calculate initial chronic load from 28-day history
   */
  private static calculateInitialChronicLoad(
    workouts: WorkoutData[],
    currentTimestamp: number
  ): number {
    const twentyEightDaysAgo = currentTimestamp - 28 * 24 * 60 * 60 * 1000;
    
    const totalEPOC = workouts
      .filter(w => {
        const workoutTime = new Date(w.endDate).getTime();
        return workoutTime >= twentyEightDaysAgo && workoutTime <= currentTimestamp;
      })
      .reduce((sum, w) => sum + (w.epoc || 0), 0);

    // Average daily EPOC over 28 days
    return totalEPOC / 28;
  }

  /**
   * Get load ratio status
   */
  private static getLoadRatioStatus(ratio: number): LoadRatioStatus {
    const config = DEFAULT_TRAINING_LOAD_CONFIG;

    if (ratio < config.loadRatioUnderThreshold) {
      return {
        ratio,
        status: 'under',
        color: '#3B82F6', // Blue
        message: 'Training load is low. Consider increasing activity.',
      };
    } else if (ratio >= config.loadRatioOptimalMin && ratio <= config.loadRatioOptimalMax) {
      return {
        ratio,
        status: 'optimal',
        color: '#10B981', // Green
        message: 'Training load is optimal. Maintain current intensity.',
      };
    } else if (ratio > config.loadRatioOptimalMax && ratio <= config.loadRatioOverreachingThreshold) {
      return {
        ratio,
        status: 'overreaching',
        color: '#F59E0B', // Orange
        message: 'Training load is high. Consider recovery.',
      };
    } else {
      return {
        ratio,
        status: 'extreme',
        color: '#EF4444', // Red
        message: 'Training load is very high. Rest and recovery needed.',
      };
    }
  }

  /**
   * Aggregate load focus from recent workouts
   */
  private static aggregateLoadFocus(
    workouts: WorkoutData[],
    currentTimestamp: number
  ): LoadFocusDistribution {
    const sevenDaysAgo = currentTimestamp - 7 * 24 * 60 * 60 * 1000;
    
    const recentWorkouts = workouts.filter(w => {
      const workoutTime = new Date(w.endDate).getTime();
      return workoutTime >= sevenDaysAgo && workoutTime <= currentTimestamp;
    });

    let totalLowAerobic = 0;
    let totalHighAerobic = 0;
    let totalAnaerobic = 0;

    recentWorkouts.forEach(w => {
      if (w.loadFocus) {
        totalLowAerobic += w.loadFocus.lowAerobic;
        totalHighAerobic += w.loadFocus.highAerobic;
        totalAnaerobic += w.loadFocus.anaerobic;
      }
    });

    const total = totalLowAerobic + totalHighAerobic + totalAnaerobic;

    if (total === 0) {
      return {
        lowAerobic: 0,
        highAerobic: 0,
        anaerobic: 0,
        lowAerobicPct: 0,
        highAerobicPct: 0,
        anaerobicPct: 0,
      };
    }

    return {
      lowAerobic: totalLowAerobic,
      highAerobic: totalHighAerobic,
      anaerobic: totalAnaerobic,
      lowAerobicPct: (totalLowAerobic / total) * 100,
      highAerobicPct: (totalHighAerobic / total) * 100,
      anaerobicPct: (totalAnaerobic / total) * 100,
    };
  }

  /**
   * Count workouts in period
   */
  private static countWorkoutsInPeriod(
    workouts: WorkoutData[],
    currentTimestamp: number,
    days: number
  ): number {
    const periodStart = currentTimestamp - days * 24 * 60 * 60 * 1000;
    
    return workouts.filter(w => {
      const workoutTime = new Date(w.endDate).getTime();
      return workoutTime >= periodStart && workoutTime <= currentTimestamp;
    }).length;
  }

  /**
   * Sort workouts by date
   */
  private static sortWorkoutsByDate(workouts: WorkoutData[]): WorkoutData[] {
    return [...workouts].sort((a, b) => {
      return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
    });
  }

  /**
   * Generate daily training load history
   */
  static generateHistory(
    workouts: WorkoutData[],
    startDate: string,
    endDate: string
  ): TrainingLoadHistory[] {
    const history: TrainingLoadHistory[] = [];
    const start = new Date(startDate);
    const end = new Date(endDate);

    let currentDate = new Date(start);
    let previousChronicLoad: number | undefined;

    while (currentDate <= end) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const currentTimestamp = currentDate.getTime();

      // Get workouts for this day
      const dayStart = new Date(currentDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(currentDate);
      dayEnd.setHours(23, 59, 59, 999);

      const dayWorkouts = workouts.filter(w => {
        const workoutTime = new Date(w.endDate).getTime();
        return workoutTime >= dayStart.getTime() && workoutTime <= dayEnd.getTime();
      });

      const dailyEPOC = dayWorkouts.reduce((sum, w) => sum + (w.epoc || 0), 0);

      // Calculate rollups
      const rollups = this.calculateRollups({
        workoutHistory: workouts,
        currentDate: currentDate.toISOString(),
        previousChronicLoad,
      });

      history.push({
        date: dateStr,
        dailyEPOC,
        workoutCount: dayWorkouts.length,
        acuteLoad: rollups.acuteLoad,
        chronicLoad: rollups.chronicLoad,
        loadRatio: rollups.loadRatio,
        loadFocus: rollups.aggregatedLoadFocus,
      });

      // Update previous chronic load for next iteration
      previousChronicLoad = rollups.chronicLoad;

      // Move to next day
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return history;
  }

  /**
   * Calculate trend over period
   */
  static calculateTrend(
    history: TrainingLoadHistory[],
    period: '7d' | '28d' | '90d'
  ): {
    averageEPOC: number;
    averageWorkouts: number;
    averageLoadRatio: number;
    trend: 'increasing' | 'stable' | 'decreasing';
    trendStrength: number;
  } {
    const days = period === '7d' ? 7 : period === '28d' ? 28 : 90;
    const recentHistory = history.slice(-days);

    if (recentHistory.length === 0) {
      return {
        averageEPOC: 0,
        averageWorkouts: 0,
        averageLoadRatio: 0,
        trend: 'stable',
        trendStrength: 0,
      };
    }

    // Calculate averages
    const averageEPOC = recentHistory.reduce((sum, h) => sum + h.dailyEPOC, 0) / recentHistory.length;
    const averageWorkouts = recentHistory.reduce((sum, h) => sum + h.workoutCount, 0) / recentHistory.length;
    const averageLoadRatio = recentHistory.reduce((sum, h) => sum + h.loadRatio, 0) / recentHistory.length;

    // Calculate trend using linear regression on EPOC
    const x = recentHistory.map((_, i) => i);
    const y = recentHistory.map(h => h.dailyEPOC);
    const { slope } = this.linearRegression(x, y);

    // Determine trend direction and strength
    const trendStrength = Math.abs(slope) / (averageEPOC + 1); // Normalize by average
    let trend: 'increasing' | 'stable' | 'decreasing';

    if (slope > averageEPOC * 0.05) {
      trend = 'increasing';
    } else if (slope < -averageEPOC * 0.05) {
      trend = 'decreasing';
    } else {
      trend = 'stable';
    }

    return {
      averageEPOC,
      averageWorkouts,
      averageLoadRatio,
      trend,
      trendStrength: Math.min(1, trendStrength),
    };
  }

  /**
   * Linear regression helper
   */
  private static linearRegression(x: number[], y: number[]): { slope: number; intercept: number } {
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }
}

