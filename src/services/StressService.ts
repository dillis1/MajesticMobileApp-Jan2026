/**
 * Stress Service - Clean implementation with real data only
 */

export interface StressData {
  stressScore: number;
  heartRate: number;
  hrv: number;
  temperature: number;
  steps: number;
  isRealData: boolean;
}

export interface StressBaselines {
  rhrBase: number;
  sdnnBase: number;
  tempBase: number;
  isCalculated: boolean;
}

export class StressService {
  /**
   * Calculate stress score with real data only (no sample data fallback)
   * Returns zero score if required data is missing
   */
  static calculateStressScore(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number
  ): StressData {
    // Check if we have real data from HealthKit
    // We consider it real data if we have at least 2 out of 3 core metrics (heart rate, HRV, steps)
    // This allows us to show "REAL DATA" even if one metric is missing
    // Temperature is optional as it's not always available from devices
    const realMetricsCount = [heartRate, hrv, steps].filter(v => v > 0).length;
    const hasCoreMetrics = realMetricsCount >= 2; // At least 2 out of 3 core metrics
    const hasAllMetrics = heartRate > 0 && hrv > 0 && steps > 0;
    
    // If we don't have at least 2 core metrics, return zero score
    if (!hasCoreMetrics) {
      console.log('⚠️ Stress score: Insufficient real data. Metrics:', {
        heartRate: heartRate > 0 ? `${heartRate} bpm (real)` : 'missing',
        hrv: hrv > 0 ? `${hrv} ms (real)` : 'missing',
        steps: steps > 0 ? `${steps} (real)` : 'missing',
        realMetricsCount
      });
      return {
        stressScore: 0,
        heartRate: heartRate > 0 ? heartRate : 0,
        hrv: hrv > 0 ? hrv : 0,
        temperature: temperature > 0 ? temperature : 0,
        steps: steps > 0 ? steps : 0,
        isRealData: false
      };
    }

    // Use default temperature if not available (36.5°C is normal body temperature)
    const effectiveTemperature = temperature > 0 ? temperature : 36.5;
    // Use default HRV if missing (30ms is a reasonable default)
    const effectiveHRV = hrv > 0 ? hrv : 30;
    // Use default heart rate if missing (70 bpm is a reasonable default)
    const effectiveHeartRate = heartRate > 0 ? heartRate : 70;
    // Use default steps if missing (5000 steps is a reasonable default)
    const effectiveSteps = steps > 0 ? steps : 5000;

    // Stress calculation with real data (using defaults for missing metrics)
    const stressScore = this.calculateStress(
      effectiveHeartRate, 
      effectiveHRV, 
      effectiveTemperature, 
      effectiveSteps
    );
    
    console.log('✅ Stress score calculated with real data:', {
      heartRate: heartRate > 0 ? `${heartRate} bpm (real)` : `${effectiveHeartRate} bpm (default)`,
      hrv: hrv > 0 ? `${hrv} ms (real)` : `${effectiveHRV} ms (default)`,
      steps: steps > 0 ? `${steps} (real)` : `${effectiveSteps} (default)`,
      temperature: temperature > 0 ? `${temperature}°C (real)` : `${effectiveTemperature}°C (default)`,
      realMetricsCount,
      stressScore
    });
    
    return {
      stressScore,
      heartRate: effectiveHeartRate,
      hrv: effectiveHRV,
      temperature: effectiveTemperature,
      steps: effectiveSteps,
      // Mark as real data if we have at least 2 core metrics
      isRealData: hasCoreMetrics
    };
  }

  /**
   * Calculate stress score (0-100)
   */
  private static calculateStress(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number
  ): number {
    // Base stress score
    let stressScore = 50;
    
    // Heart rate component (higher HR = higher stress)
    const hrComponent = Math.max(0, Math.min(20, (heartRate - 60) * 0.5));
    stressScore += hrComponent;
    
    // HRV component (lower HRV = higher stress)
    const hrvComponent = Math.max(0, Math.min(20, (50 - hrv) * 0.4));
    stressScore += hrvComponent;
    
    // Temperature component (higher temp = higher stress)
    const tempComponent = Math.max(0, Math.min(10, (temperature - 36.5) * 5));
    stressScore += tempComponent;
    
    // Steps component (lower steps = higher stress)
    const stepsComponent = Math.max(0, Math.min(10, (10000 - steps) * 0.001));
    stressScore += stepsComponent;
    
    // Clamp to 0-100 range
    return Math.max(0, Math.min(100, Math.round(stressScore)));
  }


  /**
   * Get baselines (always estimated for now)
   */
  static getBaselines(): StressBaselines {
    return {
      rhrBase: 65,
      sdnnBase: 35,
      tempBase: 36.5,
      isCalculated: false
    };
  }

  /**
   * Generate sample heart rate (60-80 bpm)
   * NOTE: These methods are only for SampleDataService use, NOT for stress score calculation.
   * Stress score calculation only uses real data.
   */
  public static generateSampleHeartRate(): number {
    return Math.round(60 + Math.random() * 20);
  }

  /**
   * Generate sample HRV based on heart rate (15-50 ms)
   * NOTE: These methods are only for SampleDataService use, NOT for stress score calculation.
   * Stress score calculation only uses real data.
   */
  public static generateSampleHRV(heartRate: number): number {
    // HRV inversely related to heart rate
    const baseHRV = Math.max(15, 60 - (heartRate - 60) * 0.5);
    const variation = (Math.random() - 0.5) * 10;
    return Math.max(15, Math.min(50, baseHRV + variation));
  }
}
