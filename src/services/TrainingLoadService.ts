/**
 * Training Load Service
 * Main orchestration service for EPOC-based training load calculation
 */

import {
  WorkoutData,
  UserProfile,
  TrainingLoadMetrics,
  WorkoutProcessingResult,
  TrainingLoadServiceResponse,
  CalibrationParameters,
  PowerBasedInput,
  PaceBasedInput,
  RPEBasedInput,
  METsBasedInput,
  TrainingLoadConfig,
  DEFAULT_TRAINING_LOAD_CONFIG,
} from '../types/trainingLoad';
import { TRIMPCalculator } from './TRIMPCalculator';
import { EPOCMapper } from './EPOCMapper';
import { RollupCalculator } from './RollupCalculator';
import { HeartRateProcessor } from './HeartRateProcessor';
import { PersonalizationEngine } from './PersonalizationEngine';
import { CalibrationService } from './CalibrationService';
import { WorkoutDataFetcher } from './WorkoutDataFetcher';

export class TrainingLoadService {
  private config: TrainingLoadConfig;
  private userProfile: UserProfile;
  private calibration: CalibrationParameters;
  private workoutHistory: WorkoutData[];
  private previousChronicLoad?: number;

  constructor(
    userProfile: UserProfile,
    config?: Partial<TrainingLoadConfig>,
    calibration?: CalibrationParameters
  ) {
    this.config = {
      ...DEFAULT_TRAINING_LOAD_CONFIG,
      ...config,
    };
    this.userProfile = userProfile;
    this.calibration = calibration || CalibrationService.getDefaultCalibration();
    this.workoutHistory = [];
  }

  /**
   * Process a workout and calculate EPOC
   */
  async processWorkout(workout: WorkoutData): Promise<WorkoutProcessingResult> {
    try {
      const warnings: string[] = [];

      // Validate workout
      if (!this.validateWorkout(workout)) {
        return {
          success: false,
          error: 'Invalid workout data',
        };
      }

      // Determine calculation method based on available data
      let epocResult;

      if (workout.heartRateSamples && workout.heartRateSamples.length > 0) {
        // Primary method: HR-based TRIMP → EPOC
        epocResult = await this.calculateEPOCFromHR(workout);
      } else if (workout.power) {
        // Fallback 1: Power-based (cycling)
        warnings.push('Using power-based EPOC estimation (no HR data)');
        epocResult = this.calculateEPOCFromPower({
          power: workout.power,
          duration: workout.duration,
        });
      } else if (workout.pace) {
        // Fallback 2: Pace-based (running)
        warnings.push('Using pace-based EPOC estimation (no HR data)');
        epocResult = this.calculateEPOCFromPace({
          pace: workout.pace,
          duration: workout.duration,
          vo2Max: this.userProfile.vo2Max,
        });
      } else if (workout.sRPE) {
        // Fallback 3: sRPE-based
        warnings.push('Using RPE-based EPOC estimation (no HR/power/pace data)');
        epocResult = this.calculateEPOCFromRPE({
          rpe: workout.sRPE,
          duration: workout.duration,
        });
      } else {
        // Fallback 4: METs estimation
        warnings.push('Using METs-based EPOC estimation (limited data)');
        const estimatedMETs = this.estimateMETsFromWorkoutType(workout.type);
        epocResult = this.calculateEPOCFromMETs({
          mets: estimatedMETs,
          duration: workout.duration,
        });
      }

      // Update workout with calculated values
      const processedWorkout: WorkoutData = {
        ...workout,
        epoc: epocResult.epoc,
        loadFocus: epocResult.loadFocus,
      };

      console.log(`✅ [TrainingLoadService] Workout processed: EPOC=${epocResult.epoc.toFixed(1)}, LoadFocus=Low:${epocResult.loadFocus.lowAerobicPct.toFixed(1)}%, High:${epocResult.loadFocus.highAerobicPct.toFixed(1)}%, Anaerobic:${epocResult.loadFocus.anaerobicPct.toFixed(1)}%`);

      // Add to history
      this.workoutHistory.push(processedWorkout);
      console.log(`📊 [TrainingLoadService] Workout added to history. Total workouts: ${this.workoutHistory.length}`);

      // Check for personalization updates
      await this.checkPersonalizationUpdates(workout);

      return {
        success: true,
        workout: processedWorkout,
        epoc: epocResult.epoc,
        loadFocus: epocResult.loadFocus,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error processing workout',
      };
    }
  }

  /**
   * Calculate EPOC from heart rate data (primary method)
   */
  private async calculateEPOCFromHR(workout: WorkoutData) {
    // Calculate TRIMP
    const trimpResult = TRIMPCalculator.calculateTRIMP({
      heartRateSamples: workout.heartRateSamples,
      userProfile: this.userProfile,
      workoutType: workout.type,
      duration: workout.duration,
    });

    // Apply VO2max bias if available
    let trimp = trimpResult.trimp;
    if (this.userProfile.vo2Max) {
      trimp = TRIMPCalculator.applyVO2MaxBias(trimp, this.userProfile.vo2Max);
    }

    // Map TRIMP to EPOC
    const mapper = new EPOCMapper(this.config);
    const epocResult = mapper.mapTRIMPToEPOC({
      trimp,
      trimpResult,
      workoutData: workout,
      userProfile: this.userProfile,
      calibration: this.calibration,
    });

    // Apply Apple Watch-specific adjustments
    return this.applyAppleWatchGuardrails(epocResult, workout, trimpResult);
  }

  /**
   * Calculate EPOC from power data
   */
  private calculateEPOCFromPower(input: PowerBasedInput) {
    // Calculate TSS if FTP available
    if (input.ftp) {
      const tss = EPOCMapper.calculateTSS(input.power, input.duration, input.ftp);
      return EPOCMapper.mapPowerToEPOC(tss);
    }

    // Estimate TSS without FTP
    const estimatedFTP = input.power * 0.95; // Assume workout at ~95% FTP
    const tss = EPOCMapper.calculateTSS(input.power, input.duration, estimatedFTP);
    return EPOCMapper.mapPowerToEPOC(tss);
  }

  /**
   * Calculate EPOC from pace data
   */
  private calculateEPOCFromPace(input: PaceBasedInput) {
    // Estimate threshold pace if not provided
    let thresholdPace = input.thresholdPace;
    if (!thresholdPace && input.vo2Max) {
      thresholdPace = EPOCMapper.estimateThresholdPaceFromVO2Max(input.vo2Max);
    } else if (!thresholdPace) {
      thresholdPace = 5.0; // Default ~5 min/km threshold
    }

    const rtss = EPOCMapper.calculateRTSS(input.pace, input.duration, thresholdPace);
    return EPOCMapper.mapPaceToEPOC(rtss);
  }

  /**
   * Calculate EPOC from RPE
   */
  private calculateEPOCFromRPE(input: RPEBasedInput) {
    return EPOCMapper.mapRPEToEPOC(input.rpe, input.duration);
  }

  /**
   * Calculate EPOC from METs
   */
  private calculateEPOCFromMETs(input: METsBasedInput) {
    return EPOCMapper.mapMETsToEPOC(input.mets, input.duration, input.userScalar);
  }

  /**
   * Apply Apple Watch-specific guardrails
   */
  private applyAppleWatchGuardrails(epocResult: any, workout: WorkoutData, trimpResult: any) {
    let adjustedEPOC = epocResult.epoc;

    // Check for strength training with low HR but high RPE
    if (
      workout.type === 'strength' &&
      trimpResult.averageHRPct < 0.60 &&
      workout.sRPE &&
      workout.sRPE >= 5
    ) {
      // Use sRPE method instead
      console.log('Switching to sRPE for strength workout (low HR)');
      return this.calculateEPOCFromRPE({
        rpe: workout.sRPE,
        duration: workout.duration,
      });
    }

    // Check for drift and apply taper if needed
    const processor = new HeartRateProcessor();
    const driftResult = processor.checkForDrift(workout.heartRateSamples);
    if (driftResult.driftDetected) {
      adjustedEPOC *= driftResult.taperFactor;
      console.log(`Applied drift taper: ${driftResult.taperFactor}`);
    }

    return {
      ...epocResult,
      epoc: adjustedEPOC,
    };
  }

  /**
   * Calculate current training load metrics
   */
  async calculateTrainingLoad(): Promise<TrainingLoadServiceResponse> {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 [TrainingLoadService] calculateTrainingLoad called');
    console.log(`📋 [TrainingLoadService] Workout history length: ${this.workoutHistory.length}`);
    
    try {
      if (this.workoutHistory.length === 0) {
        console.warn('⚠️ [TrainingLoadService] No workout history - returning empty metrics');
        return {
          success: true,
          data: this.createEmptyMetrics(),
        };
      }

      // Log workout history summary
      const workoutsWithEPOC = this.workoutHistory.filter(w => w.epoc && w.epoc > 0);
      const workouts7d = this.workoutHistory.filter(w => {
        const workoutDate = new Date(w.endDate);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        return workoutDate >= sevenDaysAgo;
      });
      console.log(`📊 [TrainingLoadService] Workouts with EPOC: ${workoutsWithEPOC.length}/${this.workoutHistory.length}`);
      console.log(`📊 [TrainingLoadService] Workouts in last 7 days: ${workouts7d.length}`);
      if (workoutsWithEPOC.length > 0) {
        const totalEPOC = workoutsWithEPOC.reduce((sum, w) => sum + (w.epoc || 0), 0);
        console.log(`📊 [TrainingLoadService] Total EPOC from all workouts: ${totalEPOC.toFixed(1)}`);
      }

      // Calculate rollups
      console.log('🔄 [TrainingLoadService] Calculating rollups (acute/chronic load, load ratio, training mix)...');
      const rollups = RollupCalculator.calculateRollups({
        workoutHistory: this.workoutHistory,
        currentDate: new Date().toISOString(),
        previousChronicLoad: this.previousChronicLoad,
      });

      console.log('✅ [TrainingLoadService] Rollup calculation results:');
      console.log(`   Acute Load (7d): ${rollups.acuteLoad.toFixed(1)}`);
      console.log(`   Chronic Load (28d EWMA): ${rollups.chronicLoad.toFixed(1)}`);
      console.log(`   Load Ratio: ${rollups.loadRatio.toFixed(2)}`);
      console.log(`   Training Mix: Low=${rollups.aggregatedLoadFocus.lowAerobicPct.toFixed(1)}%, High=${rollups.aggregatedLoadFocus.highAerobicPct.toFixed(1)}%, Anaerobic=${rollups.aggregatedLoadFocus.anaerobicPct.toFixed(1)}%`);
      console.log(`   Workouts 7d: ${rollups.workoutCount7d}, Workouts 28d: ${rollups.workoutCount28d}`);

      // Update previous chronic load for next calculation
      this.previousChronicLoad = rollups.chronicLoad;

      // Get most recent workout
      const sortedWorkouts = [...this.workoutHistory].sort(
        (a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime()
      );
      const lastWorkout = sortedWorkouts[0];

      const metrics: TrainingLoadMetrics = {
        acuteLoad: rollups.acuteLoad,
        chronicLoad: rollups.chronicLoad,
        loadRatio: rollups.loadRatio,
        loadFocus: rollups.aggregatedLoadFocus,
        lastWorkoutEPOC: lastWorkout.epoc || 0,
        lastWorkoutDate: lastWorkout.endDate,
        totalWorkouts7d: rollups.workoutCount7d,
        totalWorkouts28d: rollups.workoutCount28d,
      };

      console.log('✅ [TrainingLoadService] Final metrics created:');
      console.log(`   Total Load (7 days): ${metrics.acuteLoad.toFixed(1)}`);
      console.log(`   Balance: ${metrics.loadRatio.toFixed(2)}x`);
      console.log(`   Training Mix: ${metrics.loadFocus.lowAerobicPct.toFixed(0)}% Low • ${metrics.loadFocus.highAerobicPct.toFixed(0)}% High • ${metrics.loadFocus.anaerobicPct.toFixed(0)}% Anaerobic`);
      console.log('═══════════════════════════════════════════════════════════');

      return {
        success: true,
        data: metrics,
      };
    } catch (error) {
      console.error('❌ [TrainingLoadService] Error calculating training load:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error calculating training load',
      };
    }
  }

  /**
   * Load workout history from HealthKit
   */
  async loadWorkoutHistory(days: number = 28): Promise<void> {
    console.log('🔄 [TrainingLoadService] loadWorkoutHistory called, fetching workouts...');
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    console.log(`📊 [TrainingLoadService] Requesting ${days} days of workout history`);
    const workouts = await WorkoutDataFetcher.fetchWorkouts(startDate, endDate);
    console.log(`✅ [TrainingLoadService] Received ${workouts.length} workouts from WorkoutDataFetcher`);

    if (workouts.length === 0) {
      console.warn('⚠️ [TrainingLoadService] No workouts to process! Check WorkoutDataFetcher logs above.');
      return;
    }

    // Process each workout
    console.log(`🔄 [TrainingLoadService] Processing ${workouts.length} workouts...`);
    for (let i = 0; i < workouts.length; i++) {
      const workout = workouts[i];
      console.log(`📋 [TrainingLoadService] Processing workout ${i + 1}/${workouts.length}: ${workout.type}, ${workout.duration.toFixed(1)} min`);
      const result = await this.processWorkout(workout);
      if (result.success) {
        console.log(`✅ [TrainingLoadService] Workout ${i + 1} processed: EPOC=${result.epoc?.toFixed(1) || 'N/A'}`);
      } else {
        console.error(`❌ [TrainingLoadService] Workout ${i + 1} failed: ${result.error}`);
      }
    }
    console.log(`✅ [TrainingLoadService] Finished processing all workouts. Total in history: ${this.workoutHistory.length}`);
  }

  /**
   * Check for personalization updates
   */
  private async checkPersonalizationUpdates(workout: WorkoutData): Promise<void> {
    const engine = new PersonalizationEngine();
    
    const update = engine.updateProfile(
      this.userProfile,
      workout.heartRateSamples,
      undefined, // Sleep HR would come from separate source
      this.userProfile.vo2Max
    );

    if (update) {
      this.userProfile = PersonalizationEngine.applyUpdate(this.userProfile, update);
      console.log('Profile updated:', update.updateReason);
    }
  }

  /**
   * Validate workout data
   */
  private validateWorkout(workout: WorkoutData): boolean {
    if (!workout.startDate || !workout.endDate) return false;
    if (workout.duration <= 0) return false;
    if (new Date(workout.endDate) <= new Date(workout.startDate)) return false;
    return true;
  }

  /**
   * Estimate METs from workout type
   */
  private estimateMETsFromWorkoutType(type: string): number {
    const metsMap: { [key: string]: number } = {
      running: 10.0,
      cycling: 8.0,
      swimming: 9.0,
      walking: 4.0,
      hiking: 6.0,
      strength: 5.0,
      hiit: 12.0,
      yoga: 3.0,
      other: 6.0,
    };

    return metsMap[type] || 6.0;
  }

  /**
   * Create empty metrics
   */
  private createEmptyMetrics(): TrainingLoadMetrics {
    return {
      acuteLoad: 0,
      chronicLoad: 0,
      loadRatio: 0,
      loadFocus: {
        lowAerobic: 0,
        highAerobic: 0,
        anaerobic: 0,
        lowAerobicPct: 0,
        highAerobicPct: 0,
        anaerobicPct: 0,
      },
      lastWorkoutEPOC: 0,
      lastWorkoutDate: new Date().toISOString(),
      totalWorkouts7d: 0,
      totalWorkouts28d: 0,
    };
  }

  /**
   * Get user profile
   */
  getUserProfile(): UserProfile {
    return this.userProfile;
  }

  /**
   * Update user profile
   */
  updateUserProfile(profile: Partial<UserProfile>): void {
    this.userProfile = {
      ...this.userProfile,
      ...profile,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Get calibration parameters
   */
  getCalibration(): CalibrationParameters {
    return this.calibration;
  }

  /**
   * Update calibration
   */
  updateCalibration(calibration: CalibrationParameters): void {
    this.calibration = calibration;
  }

  /**
   * Get workout history
   */
  getWorkoutHistory(): WorkoutData[] {
    return this.workoutHistory;
  }

  /**
   * Clear workout history
   */
  clearWorkoutHistory(): void {
    this.workoutHistory = [];
    this.previousChronicLoad = undefined;
  }

  /**
   * Export training load data
   */
  exportData(): {
    userProfile: UserProfile;
    calibration: CalibrationParameters;
    workoutHistory: WorkoutData[];
    chronicLoad: number | undefined;
  } {
    return {
      userProfile: this.userProfile,
      calibration: this.calibration,
      workoutHistory: this.workoutHistory,
      chronicLoad: this.previousChronicLoad,
    };
  }

  /**
   * Import training load data
   */
  importData(data: {
    userProfile?: UserProfile;
    calibration?: CalibrationParameters;
    workoutHistory?: WorkoutData[];
    chronicLoad?: number;
  }): void {
    if (data.userProfile) this.userProfile = data.userProfile;
    if (data.calibration) this.calibration = data.calibration;
    if (data.workoutHistory) this.workoutHistory = data.workoutHistory;
    if (data.chronicLoad !== undefined) this.previousChronicLoad = data.chronicLoad;
  }
}

