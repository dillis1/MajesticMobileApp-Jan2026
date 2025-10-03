/**
 * Stress Service - Clean implementation with real data + sample fallback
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
   * Calculate stress score with real data when available, sample data as fallback
   */
  static calculateStressScore(
    heartRate: number,
    hrv: number,
    temperature: number,
    steps: number
  ): StressData {
    // Use real data if available, otherwise generate sample data
    const realHeartRate = heartRate > 0 ? heartRate : this.generateSampleHeartRate();
    const realHRV = hrv > 0 ? hrv : this.generateSampleHRV(realHeartRate);
    const realTemperature = temperature > 0 ? temperature : this.generateSampleTemperature();
    const realSteps = steps > 0 ? steps : this.generateSampleSteps();
    
    const isRealData = heartRate > 0 && hrv > 0 && temperature > 0 && steps > 0;

    // Stress calculation
    const stressScore = this.calculateStress(realHeartRate, realHRV, realTemperature, realSteps);
    
    return {
      stressScore,
      heartRate: realHeartRate,
      hrv: realHRV,
      temperature: realTemperature,
      steps: realSteps,
      isRealData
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
   * Generate sample heart rate (60-80 bpm)
   */
  public static generateSampleHeartRate(): number {
    return Math.round(60 + Math.random() * 20);
  }

  /**
   * Generate sample HRV based on heart rate (15-50 ms)
   */
  public static generateSampleHRV(heartRate: number): number {
    // HRV inversely related to heart rate
    const baseHRV = Math.max(15, 60 - (heartRate - 60) * 0.5);
    const variation = (Math.random() - 0.5) * 10;
    return Math.max(15, Math.min(50, baseHRV + variation));
  }

  /**
   * Generate sample temperature (36.0-37.0°C)
   */
  private static generateSampleTemperature(): number {
    return Math.round((36.0 + Math.random() * 1.0) * 10) / 10;
  }

  /**
   * Generate sample steps (5000-15000)
   */
  private static generateSampleSteps(): number {
    return Math.round(5000 + Math.random() * 10000);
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
}
