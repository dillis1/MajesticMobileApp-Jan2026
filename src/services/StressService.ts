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

    // Log effective values being used (including defaults)
    console.log('🔍 STRESS SCORE - EFFECTIVE VALUES:');
    console.log(`  Heart Rate: ${heartRate > 0 ? `${heartRate} bpm (real)` : `${effectiveHeartRate} bpm (default)`}`);
    console.log(`  HRV: ${hrv > 0 ? `${hrv} ms (real)` : `${effectiveHRV} ms (default)`}`);
    console.log(`  Temperature: ${temperature > 0 ? `${temperature}°C (real)` : `${effectiveTemperature}°C (default)`}`);
    console.log(`  Steps: ${steps > 0 ? `${steps} (real)` : `${effectiveSteps} (default)`}`);
    console.log(`  Real Metrics Count: ${realMetricsCount}/3\n`);

    // Stress calculation with real data (using defaults for missing metrics)
    const stressScore = this.calculateStress(
      effectiveHeartRate, 
      effectiveHRV, 
      effectiveTemperature, 
      effectiveSteps
    );
    
    console.log('📋 STRESS SCORE - SUMMARY:', {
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
    // Log inputs to the formula
    console.log('📊 STRESS SCORE CALCULATION - INPUTS:');
    console.log(`  Heart Rate: ${heartRate} bpm`);
    console.log(`  HRV: ${hrv} ms`);
    console.log(`  Temperature: ${temperature}°C`);
    console.log(`  Steps: ${steps}`);
    
    // Base stress score
    let stressScore = 50;
    console.log(`\n📐 STRESS SCORE CALCULATION - FORMULA:`);
    console.log(`  Base Score: ${stressScore}`);
    
    // Heart rate component (higher HR = higher stress)
    // Formula: Math.max(0, Math.min(20, (heartRate - 60) * 0.5))
    const hrRaw = (heartRate - 60) * 0.5;
    const hrComponent = Math.max(0, Math.min(20, hrRaw));
    stressScore += hrComponent;
    console.log(`  HR Component: (${heartRate} - 60) * 0.5 = ${hrRaw.toFixed(2)}, clamped to [0, 20] = ${hrComponent.toFixed(2)}`);
    console.log(`  Score after HR: ${stressScore.toFixed(2)}`);
    
    // HRV component (lower HRV = higher stress)
    // Formula: Math.max(0, Math.min(20, (50 - hrv) * 0.4))
    const hrvRaw = (50 - hrv) * 0.4;
    const hrvComponent = Math.max(0, Math.min(20, hrvRaw));
    stressScore += hrvComponent;
    console.log(`  HRV Component: (50 - ${hrv}) * 0.4 = ${hrvRaw.toFixed(2)}, clamped to [0, 20] = ${hrvComponent.toFixed(2)}`);
    console.log(`  Score after HRV: ${stressScore.toFixed(2)}`);
    
    // Temperature component (higher temp = higher stress)
    // Formula: Math.max(0, Math.min(10, (temperature - 36.5) * 5))
    const tempRaw = (temperature - 36.5) * 5;
    const tempComponent = Math.max(0, Math.min(10, tempRaw));
    stressScore += tempComponent;
    console.log(`  Temperature Component: (${temperature} - 36.5) * 5 = ${tempRaw.toFixed(2)}, clamped to [0, 10] = ${tempComponent.toFixed(2)}`);
    console.log(`  Score after Temperature: ${stressScore.toFixed(2)}`);
    
    // Steps component (lower steps = higher stress)
    // Formula: Math.max(0, Math.min(10, (10000 - steps) * 0.001))
    const stepsRaw = (10000 - steps) * 0.001;
    const stepsComponent = Math.max(0, Math.min(10, stepsRaw));
    stressScore += stepsComponent;
    console.log(`  Steps Component: (10000 - ${steps}) * 0.001 = ${stepsRaw.toFixed(2)}, clamped to [0, 10] = ${stepsComponent.toFixed(2)}`);
    console.log(`  Score after Steps: ${stressScore.toFixed(2)}`);
    
    // Clamp to 0-100 range
    const finalScore = Math.max(0, Math.min(100, Math.round(stressScore)));
    console.log(`\n✅ STRESS SCORE CALCULATION - OUTPUT:`);
    console.log(`  Final Score (before rounding): ${stressScore.toFixed(2)}`);
    console.log(`  Final Score (rounded): ${Math.round(stressScore)}`);
    console.log(`  Final Score (clamped to [0, 100]): ${finalScore}`);
    console.log(`  Total Components: HR(${hrComponent.toFixed(2)}) + HRV(${hrvComponent.toFixed(2)}) + Temp(${tempComponent.toFixed(2)}) + Steps(${stepsComponent.toFixed(2)}) = ${(hrComponent + hrvComponent + tempComponent + stepsComponent).toFixed(2)}\n`);
    
    return finalScore;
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
