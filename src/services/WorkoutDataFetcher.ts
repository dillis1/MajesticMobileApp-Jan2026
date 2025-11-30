/**
 * Workout Data Fetcher
 * Retrieves workout data from HealthKit including heart rate time series
 */

import {
  WorkoutData,
  WorkoutType,
  HeartRateSample,
} from '../types/trainingLoad';
import HealthKitService from './HealthKitBridge';

export class WorkoutDataFetcher {
  /**
   * Fetch workouts from HealthKit
   * 
   * 🎯 FIRST PLACE WORKOUTS ARE FETCHED - Line 19 in WorkoutDataFetcher.ts
   */
  static async fetchWorkouts(
    startDate: Date,
    endDate: Date
  ): Promise<WorkoutData[]> {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🎯 [WorkoutDataFetcher] ⭐ FIRST PLACE WORKOUTS ARE FETCHED ⭐');
    console.log('📍 Location: WorkoutDataFetcher.ts, line 19');
    console.log(`📅 Date range: ${startDate.toISOString()} to ${endDate.toISOString()}`);
    console.log('═══════════════════════════════════════════════════════════');

    try {
      const workouts = await this.getWorkoutsFromHealthKit(startDate, endDate);
      
      console.log(`✅ [WorkoutDataFetcher] Found ${workouts.length} workouts from HealthKit`);
      
      if (workouts.length === 0) {
        console.log('⚠️ [WorkoutDataFetcher] No workouts found. Make sure workouts are recorded in the Health app.');
        return [];
      }
      
      // Fetch heart rate data for each workout
      const workoutsWithHR = await Promise.all(
        workouts.map(async (workout) => {
          try {
            const heartRateSamples = await this.fetchHeartRateForWorkout(
              workout.startDate,
              workout.endDate
            );
            
            console.log(`📊 [WorkoutDataFetcher] Workout ${workout.id}: ${workout.type}, ${workout.duration.toFixed(1)} min, ${heartRateSamples.length} HR samples`);
            
            return {
              ...workout,
              heartRateSamples,
              averageHeartRate: this.calculateAverageHR(heartRateSamples),
              maxHeartRate: this.calculateMaxHR(heartRateSamples),
            };
          } catch (error) {
            console.warn(`⚠️ [WorkoutDataFetcher] Failed to fetch HR for workout ${workout.id}:`, error);
            return workout;
          }
        })
      );

      console.log(`✅ [WorkoutDataFetcher] Successfully processed ${workoutsWithHR.length} workouts with HR data`);
      return workoutsWithHR;
    } catch (error) {
      console.error('❌ [WorkoutDataFetcher] Error fetching workouts:', error);
      return [];
    }
  }

  /**
   * Get workouts from HealthKit
   * Uses HealthKitBridge to fetch workout samples
   */
  private static async getWorkoutsFromHealthKit(
    startDate: Date,
    endDate: Date
  ): Promise<WorkoutData[]> {
    return new Promise((resolve, reject) => {
      const options = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      };

      console.log('📊 [WorkoutDataFetcher] Requesting workouts from HealthKit:', options);

      // Use HealthKitBridge's getWorkoutSamples method
      HealthKitService.getWorkoutSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.error('❌ [WorkoutDataFetcher] Error getting workouts:', error);
          reject(new Error(error));
        } else {
          console.log(`✅ [WorkoutDataFetcher] Received ${results?.length || 0} workout samples from HealthKit`);
          if (results && results.length > 0) {
            console.log('📋 [WorkoutDataFetcher] First workout sample:', {
              activityType: results[0].value,
              startDate: results[0].startDate,
              endDate: results[0].endDate,
              valueType: results[0].valueType,
            });
          }
          const workouts = (results || []).map(this.parseWorkout.bind(this));
          console.log(`✅ [WorkoutDataFetcher] Parsed ${workouts.length} workouts`);
          resolve(workouts);
        }
      });
    });
  }

  /**
   * Fetch heart rate samples for a specific workout
   */
  static async fetchHeartRateForWorkout(
    startDate: string,
    endDate: string
  ): Promise<HeartRateSample[]> {
    return new Promise((resolve, reject) => {
      const options = {
        startDate,
        endDate,
      };

      // Use HealthKitBridge to fetch heart rate samples
      const healthKit = HealthKitService.getNativeModule();
      if (!healthKit) {
        console.warn('⚠️ [WorkoutDataFetcher] HealthKit not available for HR samples');
        resolve([]);
        return;
      }

      healthKit.getHeartRateSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.warn(`⚠️ [WorkoutDataFetcher] Error fetching HR samples for workout:`, error);
          // Don't reject - return empty array so workout can still be processed
          resolve([]);
        } else {
          const samples = (results || []).map(this.parseHeartRateSample.bind(this));
          console.log(`📊 [WorkoutDataFetcher] Fetched ${samples.length} HR samples for workout (${startDate} to ${endDate})`);
          resolve(samples);
        }
      });
    });
  }

  /**
   * Parse workout from HealthKit format
   * Handles both HealthKitSample format (from getWorkoutSamples) and raw workout format (from getWorkouts)
   */
  private static parseWorkout(raw: any): WorkoutData {
    const startDate = new Date(raw.startDate);
    const endDate = new Date(raw.endDate);
    const duration = (endDate.getTime() - startDate.getTime()) / (1000 * 60); // Minutes

    // Handle both formats: HealthKitSample (value contains activityType) and raw workout (activityType property)
    const activityType = raw.activityType || raw.value || 'HKWorkoutActivityTypeOther';
    const uuid = raw.uuid || raw.id || `${raw.startDate}_${activityType}`;

    console.log(`📋 [WorkoutDataFetcher] Parsing workout:`, {
      activityType,
      startDate: raw.startDate,
      endDate: raw.endDate,
      duration: `${duration.toFixed(1)} min`,
      hasDistance: !!raw.distance,
      hasCalories: !!raw.totalEnergyBurned,
    });

    return {
      id: uuid,
      type: this.mapWorkoutType(activityType),
      startDate: raw.startDate,
      endDate: raw.endDate,
      duration,
      heartRateSamples: [],
      distance: raw.distance || 0,
      // Optional fields from HealthKit
      ...(raw.totalEnergyBurned && { calories: raw.totalEnergyBurned }),
    };
  }

  /**
   * Parse heart rate sample from HealthKit format
   */
  private static parseHeartRateSample(raw: any): HeartRateSample {
    return {
      timestamp: raw.startDate || raw.date,
      value: Math.round(raw.value),
      // HealthKit doesn't provide confidence directly, but we can infer from metadata
      confidence: this.inferConfidence(raw),
    };
  }

  /**
   * Infer confidence from HealthKit metadata
   */
  private static inferConfidence(sample: any): number {
    // HealthKit provides metadata that can indicate quality
    // For now, assume good quality unless indicated otherwise
    if (sample.metadata) {
      // Check for low confidence indicators
      if (sample.metadata.HKMetadataKeyHeartRateMotionContext === 'active') {
        return 0.8; // Slightly lower confidence during activity
      }
    }
    return 1.0; // Default to high confidence
  }

  /**
   * Map HealthKit workout type to our WorkoutType
   */
  private static mapWorkoutType(activityType: string): WorkoutType {
    const typeMap: { [key: string]: WorkoutType } = {
      'HKWorkoutActivityTypeRunning': 'running',
      'HKWorkoutActivityTypeCycling': 'cycling',
      'HKWorkoutActivityTypeSwimming': 'swimming',
      'HKWorkoutActivityTypeWalking': 'walking',
      'HKWorkoutActivityTypeHiking': 'hiking',
      'HKWorkoutActivityTypeTraditionalStrengthTraining': 'strength',
      'HKWorkoutActivityTypeFunctionalStrengthTraining': 'strength',
      'HKWorkoutActivityTypeHighIntensityIntervalTraining': 'hiit',
      'HKWorkoutActivityTypeYoga': 'yoga',
      // Add more mappings as needed
    };

    return typeMap[activityType] || 'other';
  }

  /**
   * Calculate average heart rate from samples
   */
  private static calculateAverageHR(samples: HeartRateSample[]): number {
    if (samples.length === 0) return 0;
    const sum = samples.reduce((total, sample) => total + sample.value, 0);
    return Math.round(sum / samples.length);
  }

  /**
   * Calculate maximum heart rate from samples
   */
  private static calculateMaxHR(samples: HeartRateSample[]): number {
    if (samples.length === 0) return 0;
    return Math.max(...samples.map(s => s.value));
  }

  /**
   * Fetch most recent workout
   */
  static async fetchMostRecentWorkout(): Promise<WorkoutData | null> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7); // Look back 7 days

    const workouts = await this.fetchWorkouts(startDate, endDate);
    
    if (workouts.length === 0) return null;

    // Return most recent
    return workouts.sort((a, b) => 
      new Date(b.endDate).getTime() - new Date(a.endDate).getTime()
    )[0];
  }

  /**
   * Fetch workouts for specific date range with filtering
   */
  static async fetchWorkoutsFiltered(
    startDate: Date,
    endDate: Date,
    options?: {
      minDuration?: number; // Minimum duration in minutes
      workoutTypes?: WorkoutType[];
      includeHeartRate?: boolean;
    }
  ): Promise<WorkoutData[]> {
    let workouts = await this.fetchWorkouts(startDate, endDate);

    // Apply filters
    if (options?.minDuration) {
      workouts = workouts.filter(w => w.duration >= options.minDuration!);
    }

    if (options?.workoutTypes && options.workoutTypes.length > 0) {
      workouts = workouts.filter(w => options.workoutTypes!.includes(w.type));
    }

    // Optionally skip heart rate fetching for better performance
    if (options?.includeHeartRate === false) {
      workouts = workouts.map(w => ({
        ...w,
        heartRateSamples: [],
      }));
    }

    return workouts;
  }

  /**
   * Get workout count for period
   */
  static async getWorkoutCount(
    startDate: Date,
    endDate: Date,
    workoutType?: WorkoutType
  ): Promise<number> {
    const workouts = await this.fetchWorkouts(startDate, endDate);
    
    if (workoutType) {
      return workouts.filter(w => w.type === workoutType).length;
    }

    return workouts.length;
  }

  /**
   * Get total workout duration for period
   */
  static async getTotalWorkoutDuration(
    startDate: Date,
    endDate: Date
  ): Promise<number> {
    const workouts = await this.fetchWorkouts(startDate, endDate);
    return workouts.reduce((total, w) => total + w.duration, 0);
  }

  /**
   * Check if HealthKit workouts are available
   */
  static async isAvailable(): Promise<boolean> {
    if (!AppleHealthKit) return false;

    return new Promise((resolve) => {
      AppleHealthKit.isAvailable((error: string, available: boolean) => {
        if (error) {
          resolve(false);
        } else {
          resolve(available);
        }
      });
    });
  }

  /**
   * Request workout permissions
   */
  static async requestPermissions(): Promise<boolean> {
    if (!AppleHealthKit) return false;

    return new Promise((resolve) => {
      const permissions = {
        permissions: {
          read: [
            'Workout',
            'HeartRate',
            'DistanceWalkingRunning',
            'DistanceCycling',
            'ActiveEnergyBurned',
          ],
        },
      };

      AppleHealthKit.initHealthKit(permissions, (error: string) => {
        if (error) {
          console.error('Error requesting workout permissions:', error);
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  }
}

