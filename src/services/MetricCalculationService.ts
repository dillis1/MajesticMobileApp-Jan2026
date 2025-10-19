import { HEALTH_COLORS } from '../constants/healthConstants';

export interface MetricStatus {
  color: string;
  status: string;
}

export interface MetricCalculationResult {
  recovery: MetricStatus;
  strain: MetricStatus;
  readiness: MetricStatus;
  stress: MetricStatus;
  sleep: MetricStatus;
}

export class MetricCalculationService {
  /**
   * Calculate recovery metric status and color
   */
  static calculateRecoveryStatus(value: number): MetricStatus {
    if (value >= 70) {
      return {
        color: HEALTH_COLORS.recovery.high,
        status: 'Optimal'
      };
    }
    if (value >= 40) {
      return {
        color: HEALTH_COLORS.recovery.medium,
        status: 'Moderate'
      };
    }
    return {
      color: HEALTH_COLORS.recovery.low,
      status: 'Low'
    };
  }

  /**
   * Calculate strain metric status and color
   */
  static calculateStrainStatus(value: number): MetricStatus {
    if (value >= 15) {
      return {
        color: HEALTH_COLORS.strain.high,
        status: 'High'
      };
    }
    if (value >= 8) {
      return {
        color: HEALTH_COLORS.strain.medium,
        status: 'Moderate'
      };
    }
    return {
      color: HEALTH_COLORS.strain.low,
      status: 'Low'
    };
  }

  /**
   * Calculate readiness metric status and color
   */
  static calculateReadinessStatus(value: number): MetricStatus {
    if (value >= 80) {
      return {
        color: HEALTH_COLORS.readiness.high,
        status: 'Excellent'
      };
    }
    if (value >= 60) {
      return {
        color: HEALTH_COLORS.readiness.medium,
        status: 'Good'
      };
    }
    if (value >= 40) {
      return {
        color: HEALTH_COLORS.readiness.low,
        status: 'Fair'
      };
    }
    return {
      color: HEALTH_COLORS.readiness.poor,
      status: 'Poor'
    };
  }

  /**
   * Calculate stress metric status and color
   */
  static calculateStressStatus(value: number): MetricStatus {
    if (value >= 75) {
      return {
        color: '#FF3B30', // Stressed
        status: 'Stressed'
      };
    }
    if (value >= 50) {
      return {
        color: '#FFB800', // Engaged
        status: 'Engaged'
      };
    }
    if (value >= 25) {
      return {
        color: '#00D4FF', // Calm
        status: 'Calm'
      };
    }
    return {
      color: '#00FF88', // Recovered
      status: 'Recovered'
    };
  }

  /**
   * Calculate sleep metric status and color
   */
  static calculateSleepStatus(value: number): MetricStatus {
    const status = value >= 7 ? 'Good' : value >= 6 ? 'Fair' : 'Poor';
    return {
      color: HEALTH_COLORS.sleep,
      status
    };
  }

  /**
   * Calculate all metric statuses at once
   */
  static calculateAllMetricStatuses(
    recovery: number,
    strain: number,
    readiness: number,
    stressScore: number,
    sleep: number
  ): MetricCalculationResult {
    return {
      recovery: this.calculateRecoveryStatus(recovery),
      strain: this.calculateStrainStatus(strain),
      readiness: this.calculateReadinessStatus(readiness),
      stress: stressScore !== undefined ? this.calculateStressStatus(stressScore) : { color: HEALTH_COLORS.text.secondary, status: 'N/A' },
      sleep: this.calculateSleepStatus(sleep)
    };
  }

  /**
   * Get progress percentage for strain metric (out of 21)
   */
  static getStrainProgress(value: number): number {
    return Math.min((value / 21) * 100, 100);
  }

  /**
   * Get progress percentage for sleep metric (out of 8 hours)
   */
  static getSleepProgress(value: number): number {
    return Math.min((value / 8) * 100, 100);
  }

  /**
   * Format number with k suffix for large numbers
   */
  static formatLargeNumber(num: number): string {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'k';
    }
    return num.toString();
  }
}
