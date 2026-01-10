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
  WorkoutType,
  WorkoutClassification,
  LoadFocusDistribution,
  HeartRateSample,
} from '../types/trainingLoad';
import { TRIMPCalculator } from './TRIMPCalculator';
import { EPOCMapper } from './EPOCMapper';
import { RollupCalculator } from './RollupCalculator';
import { HeartRateProcessor } from './HeartRateProcessor';
import { PersonalizationEngine } from './PersonalizationEngine';
import { CalibrationService } from './CalibrationService';
import { WorkoutDataFetcher } from './WorkoutDataFetcher';

// Workout classification config - determines how intensity is distributed
const WORKOUT_CLASSIFICATIONS: Record<WorkoutType, WorkoutClassification> = {
  // Cardio - trust HR zones fully
  running:      { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4,5] },
  cycling:      { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4,5] },
  swimming:     { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4,5] },
  rowing:       { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4,5] },
  elliptical:   { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4,5] },
  stairClimbing:{ category: 'cardio', anaerobicCredit: 'some',    aerobicZones: [3,4,5] },
  hiking:       { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4] },
  dance:        { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3,4] },
  mixedCardio:  { category: 'cardio', anaerobicCredit: 'partial', aerobicZones: [3,4] },
  
  // Strength - 100% anaerobic
  strength:     { category: 'strength', anaerobicCredit: 'full', aerobicZones: [] },
  core:         { category: 'strength', anaerobicCredit: 'full', aerobicZones: [] },
  
  // Mixed - anaerobic dominant, conditional aerobic
  hiit:         { category: 'mixed', anaerobicCredit: 'dominant', aerobicZones: [3,4], minContinuousMinutes: 2 },
  crossfit:     { category: 'mixed', anaerobicCredit: 'dominant', aerobicZones: [3,4], minContinuousMinutes: 10 },
  
  // Sports - partial anaerobic
  basketball:   { category: 'sport', anaerobicCredit: 'partial', aerobicZones: [3,4] },
  soccer:       { category: 'sport', anaerobicCredit: 'partial', aerobicZones: [3,4] },
  tennis:       { category: 'sport', anaerobicCredit: 'partial', aerobicZones: [3,4] },
  boxing:       { category: 'sport', anaerobicCredit: 'dominant', aerobicZones: [3,4] },
  
  // Recovery
  yoga:         { category: 'recovery', anaerobicCredit: 'minimal', aerobicZones: [2,3] },
  pilates:      { category: 'recovery', anaerobicCredit: 'some',    aerobicZones: [2,3] },
  
  // EXCLUDED - zero EPOC
  walking:      { category: 'excluded', anaerobicCredit: 'none', aerobicZones: [] },
  stretching:   { category: 'excluded', anaerobicCredit: 'none', aerobicZones: [] },
  cooldown:     { category: 'excluded', anaerobicCredit: 'none', aerobicZones: [] },
  mindAndBody:  { category: 'excluded', anaerobicCredit: 'none', aerobicZones: [] },
  
  // Fallback
  other:        { category: 'cardio', anaerobicCredit: 'minimal', aerobicZones: [3] },
};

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
      console.log(`[TrainingLoad] Processing workout: ${workout.id}`);
      console.log(`[TrainingLoad]   Type: ${workout.type}`);
      console.log(`[TrainingLoad]   Duration: ${workout.duration} min`);
      console.log(`[TrainingLoad]   HR samples: ${workout.heartRateSamples?.length || 0}`);
      console.log(`[TrainingLoad]   Power: ${workout.power || 'none'}`);
      console.log(`[TrainingLoad]   Pace: ${workout.pace || 'none'}`);
      console.log(`[TrainingLoad]   sRPE: ${workout.sRPE || 'none'}`);
      
      const warnings: string[] = [];

      // Validate workout
      if (!this.validateWorkout(workout)) {
        console.log(`[TrainingLoad] ❌ Workout validation failed`);
        return {
          success: false,
          error: 'Invalid workout data',
        };
      }

      // Determine calculation method based on available data
      let epocResult;
      let calculationMethod = '';

      if (workout.heartRateSamples && workout.heartRateSamples.length > 0) {
        // Primary method: HR-based TRIMP → EPOC
        calculationMethod = 'HR-based TRIMP';
        console.log(`[TrainingLoad] Using ${calculationMethod} (${workout.heartRateSamples.length} HR samples)`);
        epocResult = await this.calculateEPOCFromHR(workout);
      } else if (workout.power) {
        // Fallback 1: Power-based (cycling)
        calculationMethod = 'Power-based';
        console.log(`[TrainingLoad] Using ${calculationMethod}`);
        warnings.push('Using power-based EPOC estimation (no HR data)');
        epocResult = this.calculateEPOCFromPower({
          power: workout.power,
          duration: workout.duration,
        });
      } else if (workout.pace) {
        // Fallback 2: Pace-based (running)
        calculationMethod = 'Pace-based';
        console.log(`[TrainingLoad] Using ${calculationMethod}`);
        warnings.push('Using pace-based EPOC estimation (no HR data)');
        epocResult = this.calculateEPOCFromPace({
          pace: workout.pace,
          duration: workout.duration,
          vo2Max: this.userProfile.vo2Max,
        });
      } else if (workout.sRPE) {
        // Fallback 3: sRPE-based
        calculationMethod = 'RPE-based';
        console.log(`[TrainingLoad] Using ${calculationMethod}`);
        warnings.push('Using RPE-based EPOC estimation (no HR/power/pace data)');
        epocResult = this.calculateEPOCFromRPE({
          rpe: workout.sRPE,
          duration: workout.duration,
        });
      } else {
        // Fallback 4: METs estimation
        calculationMethod = 'METs-based';
        const estimatedMETs = this.estimateMETsFromWorkoutType(workout.type);
        console.log(`[TrainingLoad] 🔍 METs calc: type="${workout.type}", METs=${estimatedMETs}, duration=${workout.duration}`);
        console.log(`[TrainingLoad] 🔍 Duration type: ${typeof workout.duration}, isNaN: ${isNaN(workout.duration)}`);
        warnings.push('Using METs-based EPOC estimation (limited data)');
        epocResult = this.calculateEPOCFromMETs({
          mets: estimatedMETs,
          duration: workout.duration,
        });
        console.log(`[TrainingLoad] 🔍 EPOC from METs: ${epocResult?.epoc}`);
      }

      console.log(`[TrainingLoad] ✅ EPOC result: ${epocResult?.epoc || 0}`);
      console.log(`[TrainingLoad] ✅ loadFocus from calculation:`, JSON.stringify(epocResult?.loadFocus));

      // Apply workout-type classification (handles strength=100% anaerobic, excluded workouts, etc.)
      const classifiedResult = this.applyWorkoutClassification(
        { epoc: epocResult.epoc, loadFocus: epocResult.loadFocus },
        workout
      );

      // Update workout with classified values
      const processedWorkout: WorkoutData = {
        ...workout,
        epoc: classifiedResult.epoc,
        loadFocus: classifiedResult.loadFocus,
      };
      
      console.log(`[TrainingLoad] ✅ Final loadFocus:`, JSON.stringify(classifiedResult.loadFocus));

      // Add to history
      this.workoutHistory.push(processedWorkout);

      // Check for personalization updates
      await this.checkPersonalizationUpdates(workout);

      return {
        success: true,
        workout: processedWorkout,
        epoc: classifiedResult.epoc,
        loadFocus: classifiedResult.loadFocus,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error) {
      console.log(`[TrainingLoad] ❌ Error processing workout:`, error);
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
    // Log user profile for debugging
    console.log('[TrainingLoad] 🔍 userProfile:', {
      hrMax: this.userProfile?.hrMax,
      hrRest: this.userProfile?.hrRest,
      age: this.userProfile?.age,
      sex: this.userProfile?.sex,
    });
    
    // Calculate TRIMP
    const trimpResult = TRIMPCalculator.calculateTRIMP({
      heartRateSamples: workout.heartRateSamples,
      userProfile: this.userProfile,
      workoutType: workout.type,
      duration: workout.duration,
    });
    
    console.log('[TrainingLoad] 🔍 TRIMP result:', {
      trimp: trimpResult?.trimp,
      averageHR: trimpResult?.averageHR,
      averageHRPct: trimpResult?.averageHRPct,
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
      if (workoutsWithEPOC.length > 0) {
        const totalEPOC = workoutsWithEPOC.reduce((sum, w) => sum + (w.epoc || 0), 0);
      }

      // Calculate rollups
      const rollups = RollupCalculator.calculateRollups({
        workoutHistory: this.workoutHistory,
        currentDate: new Date().toISOString(),
        previousChronicLoad: this.previousChronicLoad,
      });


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
    console.log(`[TrainingLoad] Loading workout history for last ${days} days...`);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const workouts = await WorkoutDataFetcher.fetchWorkouts(startDate, endDate);
    console.log(`[TrainingLoad] Fetched ${workouts.length} workouts from WorkoutDataFetcher`);

    if (workouts.length === 0) {
      console.warn('⚠️ [TrainingLoadService] No workouts to process! Check WorkoutDataFetcher logs above.');
      return;
    }

    // Process each workout
    let successCount = 0;
    let totalEPOC = 0;
    for (let i = 0; i < workouts.length; i++) {
      const workout = workouts[i];
      console.log(`[TrainingLoad] Processing workout ${i + 1}/${workouts.length}...`);
      const result = await this.processWorkout(workout);
      if (result.success) {
        successCount++;
        totalEPOC += result.epoc || 0;
        console.log(`[TrainingLoad] ✅ Workout ${i + 1} processed, EPOC: ${result.epoc}`);
      } else {
        console.error(`❌ [TrainingLoadService] Workout ${i + 1} failed: ${result.error}`);
      }
    }
    console.log(`[TrainingLoad] 📊 Summary: ${successCount}/${workouts.length} workouts processed, Total EPOC: ${totalEPOC}`);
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

  // ============================================================================
  // Workout Classification Methods
  // ============================================================================

  private zeroLoadFocus(): LoadFocusDistribution {
    return {
      lowAerobic: 0, highAerobic: 0, anaerobic: 0,
      lowAerobicPct: 0, highAerobicPct: 0, anaerobicPct: 0,
    };
  }

  private fullAnaerobicLoadFocus(epoc: number): LoadFocusDistribution {
    return {
      lowAerobic: 0, highAerobic: 0, anaerobic: epoc,
      lowAerobicPct: 0, highAerobicPct: 0, anaerobicPct: 100,
    };
  }

  private defaultMixedLoadFocus(epoc: number): LoadFocusDistribution {
    return {
      lowAerobic: epoc * 0.3, highAerobic: 0, anaerobic: epoc * 0.7,
      lowAerobicPct: 30, highAerobicPct: 0, anaerobicPct: 70,
    };
  }

  private defaultSportLoadFocus(epoc: number): LoadFocusDistribution {
    return {
      lowAerobic: epoc * 0.3, highAerobic: epoc * 0.2, anaerobic: epoc * 0.5,
      lowAerobicPct: 30, highAerobicPct: 20, anaerobicPct: 50,
    };
  }

  private getZoneFromHRR(hrr: number): number {
    if (hrr >= 0.90) return 5;
    if (hrr >= 0.75) return 4;
    if (hrr >= 0.60) return 3;
    if (hrr >= 0.50) return 2;
    return 1;
  }

  private calculateSustainedAerobicMinutes(
    heartRateSamples: HeartRateSample[] | undefined,
    aerobicZones: number[]
  ): number {
    if (!heartRateSamples || heartRateSamples.length === 0 || aerobicZones.length === 0) {
      return 0;
    }

    let maxContinuousMinutes = 0;
    let currentContinuousSeconds = 0;

    for (const sample of heartRateSamples) {
      const hrr = HeartRateProcessor.calculateHRR(
        sample.value,
        this.userProfile.hrRest,
        this.userProfile.hrMax
      );
      const zone = this.getZoneFromHRR(hrr);
      
      if (aerobicZones.includes(zone)) {
        currentContinuousSeconds += sample.deltaTime || 5;
      } else {
        maxContinuousMinutes = Math.max(maxContinuousMinutes, currentContinuousSeconds / 60);
        currentContinuousSeconds = 0;
      }
    }
    
    maxContinuousMinutes = Math.max(maxContinuousMinutes, currentContinuousSeconds / 60);
    return maxContinuousMinutes;
  }

  private applyWorkoutClassification(
    epocResult: { epoc: number; loadFocus: LoadFocusDistribution },
    workout: WorkoutData
  ): { epoc: number; loadFocus: LoadFocusDistribution } {
    const classification = WORKOUT_CLASSIFICATIONS[workout.type] || WORKOUT_CLASSIFICATIONS.other;
    
    // EXCLUDED workouts - zero everything
    if (classification.category === 'excluded') {
      console.log(`[TrainingLoad] Excluded workout type: ${workout.type}`);
      return { epoc: 0, loadFocus: this.zeroLoadFocus() };
    }
    
    // STRENGTH workouts - 100% anaerobic
    if (classification.anaerobicCredit === 'full') {
      console.log(`[TrainingLoad] Strength workout: 100% anaerobic`);
      return { epoc: epocResult.epoc, loadFocus: this.fullAnaerobicLoadFocus(epocResult.epoc) };
    }
    
    // MIXED workouts (HIIT/CrossFit) - check for sustained aerobic
    if (classification.category === 'mixed' && classification.minContinuousMinutes) {
      const sustainedMinutes = this.calculateSustainedAerobicMinutes(
        workout.heartRateSamples,
        classification.aerobicZones
      );
      
      if (sustainedMinutes < classification.minContinuousMinutes) {
        console.log(`[TrainingLoad] ${workout.type}: No sustained aerobic (${sustainedMinutes.toFixed(1)} min)`);
        return { epoc: epocResult.epoc, loadFocus: this.defaultMixedLoadFocus(epocResult.epoc) };
      }
    }
    
    // SPORT workouts without HR data - use default sport split
    if (classification.category === 'sport' && 
        (!workout.heartRateSamples || workout.heartRateSamples.length === 0)) {
      console.log(`[TrainingLoad] Sport workout without HR: using default split`);
      return { epoc: epocResult.epoc, loadFocus: this.defaultSportLoadFocus(epocResult.epoc) };
    }
    
    // CARDIO and other - use HR-based distribution
    return epocResult;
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

