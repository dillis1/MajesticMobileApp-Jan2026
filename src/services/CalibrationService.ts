/**
 * Calibration Service
 * Implements Garmin calibration with isotonic regression
 */

import {
  CalibrationSession,
  CalibrationInput,
  CalibrationResult,
  CalibrationParameters,
} from '../types/trainingLoad';

export class CalibrationService {
  /**
   * Calibrate EPOC mapping using paired sessions
   */
  static calibrate(input: CalibrationInput): CalibrationResult {
    const { sessions, method } = input;

    if (sessions.length < 5) {
      throw new Error('At least 5 paired sessions required for calibration');
    }

    // Sort sessions by Majestic EPOC
    const sortedSessions = [...sessions].sort((a, b) => a.majesticEPOC - b.majesticEPOC);

    let parameters: CalibrationParameters;
    let residuals: number[];

    if (method === 'isotonic') {
      // Isotonic regression for monotonic mapping
      const result = this.isotonicRegression(sortedSessions);
      parameters = result.parameters;
      residuals = result.residuals;
    } else {
      // Power law fitting: y = a × x^b
      const result = this.powerLawFit(sortedSessions);
      parameters = result.parameters;
      residuals = result.residuals;
    }

    // Calculate error metrics
    const error = this.calculateMAE(residuals);
    const r2 = this.calculateR2(sortedSessions, parameters);

    return {
      parameters,
      error,
      r2,
      residuals,
    };
  }

  /**
   * Isotonic regression (PAVA algorithm)
   */
  private static isotonicRegression(sessions: CalibrationSession[]): {
    parameters: CalibrationParameters;
    residuals: number[];
  } {
    const x = sessions.map(s => s.majesticEPOC);
    const y = sessions.map(s => s.garminEPOC);

    // Apply Pool Adjacent Violators Algorithm
    const fitted = this.pava(x, y);

    // Fit power law to isotonic result for smooth function
    const powerLawResult = this.fitPowerLawToPoints(x, fitted);

    const residuals = y.map((yi, i) => yi - this.applyCalibration(x[i], powerLawResult));

    return {
      parameters: {
        ...powerLawResult,
        lastCalibrated: new Date().toISOString(),
        source: 'garmin',
      },
      residuals,
    };
  }

  /**
   * Pool Adjacent Violators Algorithm
   */
  private static pava(x: number[], y: number[]): number[] {
    const n = x.length;
    const fitted = [...y];
    const weights = new Array(n).fill(1);

    let i = 0;
    while (i < n - 1) {
      // Check if monotonicity is violated
      if (fitted[i] > fitted[i + 1]) {
        // Pool adjacent violators
        let j = i + 1;
        let sumWeights = weights[i] + weights[j];
        let sumValues = fitted[i] * weights[i] + fitted[j] * weights[j];

        // Continue pooling while violation persists
        while (j < n - 1 && sumValues / sumWeights > fitted[j + 1]) {
          j++;
          sumWeights += weights[j];
          sumValues += fitted[j] * weights[j];
        }

        // Update pooled values
        const pooledValue = sumValues / sumWeights;
        for (let k = i; k <= j; k++) {
          fitted[k] = pooledValue;
          if (k > i) weights[i] += weights[k];
        }

        // Backtrack to check previous values
        i = Math.max(0, i - 1);
      } else {
        i++;
      }
    }

    return fitted;
  }

  /**
   * Power law fitting: y = a × x^b with constraints
   */
  private static powerLawFit(sessions: CalibrationSession[]): {
    parameters: CalibrationParameters;
    residuals: number[];
  } {
    const x = sessions.map(s => s.majesticEPOC);
    const y = sessions.map(s => s.garminEPOC);

    const result = this.fitPowerLawToPoints(x, y);
    const residuals = y.map((yi, i) => yi - this.applyCalibration(x[i], result));

    return {
      parameters: {
        ...result,
        lastCalibrated: new Date().toISOString(),
        source: 'garmin',
      },
      residuals,
    };
  }

  /**
   * Fit power law to points using log-linear regression
   */
  private static fitPowerLawToPoints(x: number[], y: number[]): {
    a: number;
    b: number;
    confidence: number;
    sessionCount: number;
  } {
    // Transform to log space: log(y) = log(a) + b × log(x)
    const logX = x.map(xi => Math.log(xi + 1)); // +1 to avoid log(0)
    const logY = y.map(yi => Math.log(yi + 1));

    // Linear regression in log space
    const n = logX.length;
    const sumLogX = logX.reduce((a, b) => a + b, 0);
    const sumLogY = logY.reduce((a, b) => a + b, 0);
    const sumLogXY = logX.reduce((sum, xi, i) => sum + xi * logY[i], 0);
    const sumLogXX = logX.reduce((sum, xi) => sum + xi * xi, 0);

    // Calculate slope (b) and intercept (log(a))
    let b = (n * sumLogXY - sumLogX * sumLogY) / (n * sumLogXX - sumLogX * sumLogX);
    const logA = (sumLogY - b * sumLogX) / n;

    // Constrain b to [1.15, 1.28]
    b = Math.max(1.15, Math.min(1.28, b));

    const a = Math.exp(logA);

    // Calculate confidence based on R²
    const yMean = sumLogY / n;
    const ssTotal = logY.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
    const ssResidual = logY.reduce((sum, yi, i) => {
      const predicted = logA + b * logX[i];
      return sum + Math.pow(yi - predicted, 2);
    }, 0);
    const r2 = 1 - ssResidual / ssTotal;
    const confidence = Math.max(0, Math.min(1, r2));

    return {
      a,
      b,
      confidence,
      sessionCount: n,
    };
  }

  /**
   * Apply calibration to EPOC value
   */
  static applyCalibration(epoc: number, calibration: CalibrationParameters): number {
    return calibration.a * Math.pow(epoc, calibration.b);
  }

  /**
   * Calculate Mean Absolute Error
   */
  private static calculateMAE(residuals: number[]): number {
    if (residuals.length === 0) return 0;
    return residuals.reduce((sum, r) => sum + Math.abs(r), 0) / residuals.length;
  }

  /**
   * Calculate R² (coefficient of determination)
   */
  private static calculateR2(
    sessions: CalibrationSession[],
    parameters: CalibrationParameters
  ): number {
    const y = sessions.map(s => s.garminEPOC);
    const yMean = y.reduce((a, b) => a + b, 0) / y.length;

    const ssTotal = y.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
    const ssResidual = sessions.reduce((sum, session) => {
      const predicted = this.applyCalibration(session.majesticEPOC, parameters);
      return sum + Math.pow(session.garminEPOC - predicted, 2);
    }, 0);

    return 1 - ssResidual / ssTotal;
  }

  /**
   * Get default calibration parameters
   */
  static getDefaultCalibration(): CalibrationParameters {
    return {
      a: 0.80,
      b: 1.22,
      confidence: 0.5,
      sessionCount: 0,
      lastCalibrated: new Date().toISOString(),
      source: 'default',
    };
  }

  /**
   * Check if calibration needs update
   */
  static needsCalibration(
    calibration: CalibrationParameters,
    newSessionCount: number
  ): boolean {
    // Need calibration if:
    // 1. Using default calibration
    if (calibration.source === 'default') return newSessionCount >= 5;

    // 2. Low confidence and have more sessions
    if (calibration.confidence < 0.7 && newSessionCount >= calibration.sessionCount + 3) {
      return true;
    }

    // 3. Haven't calibrated in 90 days and have new sessions
    const daysSinceCalibration =
      (Date.now() - new Date(calibration.lastCalibrated).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceCalibration > 90 && newSessionCount >= calibration.sessionCount + 5) {
      return true;
    }

    return false;
  }

  /**
   * Validate calibration session
   */
  static validateSession(session: CalibrationSession): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (session.majesticEPOC <= 0) {
      errors.push('Majestic EPOC must be positive');
    }

    if (session.garminEPOC <= 0) {
      errors.push('Garmin EPOC must be positive');
    }

    if (session.duration <= 0) {
      errors.push('Duration must be positive');
    }

    if (session.averageHR < 60 || session.averageHR > 200) {
      errors.push('Average HR must be between 60 and 200');
    }

    // Check for reasonable EPOC values
    if (session.majesticEPOC > 500 || session.garminEPOC > 500) {
      errors.push('EPOC values seem unreasonably high (>500)');
    }

    // Check for reasonable ratio
    const ratio = session.garminEPOC / session.majesticEPOC;
    if (ratio < 0.5 || ratio > 2.0) {
      errors.push('EPOC ratio between systems is outside reasonable range (0.5-2.0)');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get calibration quality description
   */
  static getCalibrationQuality(calibration: CalibrationParameters): {
    quality: 'poor' | 'fair' | 'good' | 'excellent';
    description: string;
  } {
    if (calibration.source === 'default') {
      return {
        quality: 'poor',
        description: 'Using default calibration. Add Garmin sessions to improve accuracy.',
      };
    }

    if (calibration.confidence >= 0.9 && calibration.sessionCount >= 10) {
      return {
        quality: 'excellent',
        description: `Excellent calibration from ${calibration.sessionCount} sessions.`,
      };
    }

    if (calibration.confidence >= 0.8 && calibration.sessionCount >= 7) {
      return {
        quality: 'good',
        description: `Good calibration from ${calibration.sessionCount} sessions.`,
      };
    }

    if (calibration.confidence >= 0.7 && calibration.sessionCount >= 5) {
      return {
        quality: 'fair',
        description: `Fair calibration from ${calibration.sessionCount} sessions. More data will improve accuracy.`,
      };
    }

    return {
      quality: 'poor',
      description: `Limited calibration data (${calibration.sessionCount} sessions). Add more paired sessions.`,
    };
  }
}

