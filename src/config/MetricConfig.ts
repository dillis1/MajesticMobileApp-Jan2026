/**
 * Centralized configuration for all health metrics
 */

export interface MetricThresholds {
  recovery: {
    optimal: { min: number; max: number };
    moderate: { min: number; max: number };
    low: { min: number; max: number };
  };
  strain: {
    low: { min: number; max: number };
    moderate: { min: number; max: number };
    high: { min: number; max: number };
  };
  readiness: {
    excellent: { min: number; max: number };
    good: { min: number; max: number };
    fair: { min: number; max: number };
    poor: { min: number; max: number };
  };
  stress: {
    recovered: { min: number; max: number };
    calm: { min: number; max: number };
    engaged: { min: number; max: number };
    stressed: { min: number; max: number };
  };
  sleep: {
    good: { min: number; max: number };
    fair: { min: number; max: number };
    poor: { min: number; max: number };
  };
}

export interface MetricWeights {
  readiness: {
    recovery: number;
    sleepBalance: number;
    activityBalance: number;
  };
  sleep: {
    duration: number;
    efficiency: number;
    restfulness: number;
    stageBalance: number;
    timing: number;
    restoration: number;
  };
  stress: {
    heartRate: number;
    hrv: number;
    temperature: number;
    motion: number;
  };
}

export interface MetricRanges {
  recovery: { min: number; max: number };
  strain: { min: number; max: number };
  sleep: { min: number; max: number };
  readiness: { min: number; max: number };
  stressScore: { min: number; max: number };
  heartRate: { min: number; max: number };
  steps: { min: number; max: number };
  calories: { min: number; max: number };
  distance: { min: number; max: number };
  weight: { min: number; max: number };
  height: { min: number; max: number };
  bloodPressureSystolic: { min: number; max: number };
  bloodPressureDiastolic: { min: number; max: number };
  heartRateVariability: { min: number; max: number };
  bodyTemperature: { min: number; max: number };
}

export interface DataFetchConfig {
  timeRanges: {
    basic: number; // days for basic metrics
    readiness: number; // days for readiness calculation
    sleep: number; // days for sleep analysis
    stress: number; // days for stress calculation
  };
  retryAttempts: number;
  timeoutMs: number;
  validationEnabled: boolean;
}

export interface BaselineConfig {
  calculationPeriod: number; // days for baseline calculation
  minDataPoints: number; // minimum data points required for baseline
  updateFrequency: number; // hours between baseline updates
  smoothingFactor: number; // exponential smoothing factor
}

export interface MetricConfig {
  thresholds: MetricThresholds;
  weights: MetricWeights;
  ranges: MetricRanges;
  dataFetch: DataFetchConfig;
  baselines: BaselineConfig;
  display: {
    decimalPlaces: {
      recovery: number;
      strain: number;
      sleep: number;
      readiness: number;
      stressScore: number;
      heartRate: number;
      steps: number;
      calories: number;
      distance: number;
      weight: number;
      height: number;
      bloodPressureSystolic: number;
      bloodPressureDiastolic: number;
      heartRateVariability: number;
      bodyTemperature: number;
    };
    units: {
      recovery: string;
      strain: string;
      sleep: string;
      readiness: string;
      stressScore: string;
      heartRate: string;
      steps: string;
      calories: string;
      distance: string;
      weight: string;
      height: string;
      bloodPressureSystolic: string;
      bloodPressureDiastolic: string;
      heartRateVariability: string;
      bodyTemperature: string;
    };
  };
}

/**
 * Default configuration for health metrics
 */
export const DEFAULT_METRIC_CONFIG: MetricConfig = {
  thresholds: {
    recovery: {
      optimal: { min: 70, max: 100 },
      moderate: { min: 40, max: 69 },
      low: { min: 0, max: 39 },
    },
    strain: {
      low: { min: 0, max: 7 },
      moderate: { min: 8, max: 14 },
      high: { min: 15, max: 21 },
    },
    readiness: {
      excellent: { min: 80, max: 100 },
      good: { min: 60, max: 79 },
      fair: { min: 40, max: 59 },
      poor: { min: 0, max: 39 },
    },
    stress: {
      recovered: { min: 0, max: 24 },
      calm: { min: 25, max: 49 },
      engaged: { min: 50, max: 74 },
      stressed: { min: 75, max: 100 },
    },
    sleep: {
      good: { min: 7, max: 24 },
      fair: { min: 6, max: 6.9 },
      poor: { min: 0, max: 5.9 },
    },
  },
  weights: {
    readiness: {
      recovery: 0.45,
      sleepBalance: 0.30,
      activityBalance: 0.20,
    },
    sleep: {
      duration: 0.375,
      efficiency: 0.15,
      restfulness: 0.125,
      stageBalance: 0.10,
      timing: 0.175,
      restoration: 0.20,
    },
    stress: {
      heartRate: 0.3,
      hrv: 0.3,
      temperature: 0.2,
      motion: 0.2,
    },
  },
  ranges: {
    recovery: { min: 0, max: 100 },
    strain: { min: 0, max: 21 },
    sleep: { min: 0, max: 24 },
    readiness: { min: 0, max: 100 },
    stressScore: { min: 0, max: 100 },
    heartRate: { min: 30, max: 220 },
    steps: { min: 0, max: 100000 },
    calories: { min: 0, max: 10000 },
    distance: { min: 0, max: 100000 },
    weight: { min: 20, max: 300 },
    height: { min: 100, max: 250 },
    bloodPressureSystolic: { min: 50, max: 250 },
    bloodPressureDiastolic: { min: 30, max: 150 },
    heartRateVariability: { min: 0, max: 200 },
    bodyTemperature: { min: 35, max: 42 },
  },
  dataFetch: {
    timeRanges: {
      basic: 7,
      readiness: 60,
      sleep: 30,
      stress: 7,
    },
    retryAttempts: 2,
    timeoutMs: 10000,
    validationEnabled: true,
  },
  baselines: {
    calculationPeriod: 60,
    minDataPoints: 14,
    updateFrequency: 24,
    smoothingFactor: 0.1,
  },
  display: {
    decimalPlaces: {
      recovery: 0,
      strain: 0,
      sleep: 1,
      readiness: 0,
      stressScore: 0,
      heartRate: 0,
      steps: 0,
      calories: 0,
      distance: 2,
      weight: 1,
      height: 0,
      bloodPressureSystolic: 0,
      bloodPressureDiastolic: 0,
      heartRateVariability: 1,
      bodyTemperature: 1,
    },
    units: {
      recovery: '%',
      strain: '/21',
      sleep: 'hrs',
      readiness: '%',
      stressScore: '%',
      heartRate: 'bpm',
      steps: 'steps',
      calories: 'kcal',
      distance: 'km',
      weight: 'kg',
      height: 'cm',
      bloodPressureSystolic: 'mmHg',
      bloodPressureDiastolic: 'mmHg',
      heartRateVariability: 'ms',
      bodyTemperature: '°C',
    },
  },
};

/**
 * Configuration manager for health metrics
 */
export class MetricConfigManager {
  private static config: MetricConfig = DEFAULT_METRIC_CONFIG;

  /**
   * Get current configuration
   */
  static getConfig(): MetricConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  static updateConfig(updates: Partial<MetricConfig>): void {
    this.config = { ...this.config, ...updates };
  }

  /**
   * Get thresholds for a specific metric
   */
  static getThresholds(metric: keyof MetricThresholds): MetricThresholds[keyof MetricThresholds] {
    return this.config.thresholds[metric];
  }

  /**
   * Get weights for a specific metric type
   */
  static getWeights(metricType: keyof MetricWeights): MetricWeights[keyof MetricWeights] {
    return this.config.weights[metricType];
  }

  /**
   * Get range for a specific metric
   */
  static getRange(metric: keyof MetricRanges): MetricRanges[keyof MetricRanges] {
    return this.config.ranges[metric];
  }

  /**
   * Get display configuration for a metric
   */
  static getDisplayConfig(metric: keyof MetricConfig['display']['decimalPlaces']) {
    return {
      decimalPlaces: this.config.display.decimalPlaces[metric],
      unit: this.config.display.units[metric],
    };
  }

  /**
   * Validate a metric value against its range
   */
  static validateMetricValue(metric: keyof MetricRanges, value: number): boolean {
    const range = this.getRange(metric);
    return value >= range.min && value <= range.max;
  }

  /**
   * Get status for a metric value based on thresholds
   */
  static getMetricStatus(metric: keyof MetricThresholds, value: number): string {
    const thresholds = this.getThresholds(metric);
    
    for (const [status, range] of Object.entries(thresholds)) {
      if (value >= range.min && value <= range.max) {
        return status;
      }
    }
    
    return 'unknown';
  }

  /**
   * Reset to default configuration
   */
  static resetToDefaults(): void {
    this.config = { ...DEFAULT_METRIC_CONFIG };
  }
}

