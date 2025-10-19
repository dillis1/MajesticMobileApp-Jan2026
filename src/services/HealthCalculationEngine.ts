import { MetricConfigManager } from '../config/MetricConfig';
import { HealthMetrics, ReadinessComponents, SleepScoreComponents, StressScoreComponents } from '../types/health';
import { StressData } from './StressService';
import { ReadinessService } from './ReadinessService';
import { SleepScoreService } from './SleepScoreService';

export interface CalculationResult<T> {
  data: T;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  metadata: {
    calculationTime: number;
    dataSource: 'real' | 'sample' | 'fallback';
    version: string;
  };
}

export interface HealthMetricsCalculationResult {
  metrics: CalculationResult<HealthMetrics>;
  readiness: CalculationResult<ReadinessComponents>;
  sleep: CalculationResult<SleepScoreComponents>;
  stress: CalculationResult<StressData>;
  overall: {
    isValid: boolean;
    totalErrors: number;
    totalWarnings: number;
    calculationDuration: number;
  };
}

/**
 * Centralized health metrics calculation engine
 */
export class HealthCalculationEngine {
  private static readonly VERSION = '1.0.0';

  /**
   * Calculate all health metrics with validation and error handling
   */
  static async calculateAllMetrics(rawData: any): Promise<HealthMetricsCalculationResult> {
    const startTime = Date.now();
    const allErrors: string[] = [];
    const allWarnings: string[] = [];

    try {
      // Calculate individual metrics
      const [metrics, readiness, sleep, stress] = await Promise.allSettled([
        this.calculateHealthMetrics(rawData),
        this.calculateReadiness(rawData),
        this.calculateSleep(rawData),
        this.calculateStress(rawData),
      ]);

      // Process results
      const metricsResult = metrics.status === 'fulfilled' ? metrics.value : this.createErrorResult('metrics', 'Failed to calculate health metrics');
      const readinessResult = readiness.status === 'fulfilled' ? readiness.value : this.createErrorResult('readiness', 'Failed to calculate readiness');
      const sleepResult = sleep.status === 'fulfilled' ? sleep.value : this.createErrorResult('sleep', 'Failed to calculate sleep score');
      const stressResult = stress.status === 'fulfilled' ? stress.value : this.createErrorResult('stress', 'Failed to calculate stress score');

      // Collect all errors and warnings
      allErrors.push(...metricsResult.errors, ...readinessResult.errors, ...sleepResult.errors, ...stressResult.errors);
      allWarnings.push(...metricsResult.warnings, ...readinessResult.warnings, ...sleepResult.warnings, ...stressResult.warnings);

      return {
        metrics: metricsResult,
        readiness: readinessResult,
        sleep: sleepResult,
        stress: stressResult,
        overall: {
          isValid: allErrors.length === 0,
          totalErrors: allErrors.length,
          totalWarnings: allWarnings.length,
          calculationDuration: Date.now() - startTime,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown calculation error';
      allErrors.push(errorMessage);

      return {
        metrics: this.createErrorResult('metrics', errorMessage),
        readiness: this.createErrorResult('readiness', errorMessage),
        sleep: this.createErrorResult('sleep', errorMessage),
        stress: this.createErrorResult('stress', errorMessage),
        overall: {
          isValid: false,
          totalErrors: allErrors.length,
          totalWarnings: 0,
          calculationDuration: Date.now() - startTime,
        },
      };
    }
  }

  /**
   * Calculate health metrics
   */
  private static async calculateHealthMetrics(rawData: any): Promise<CalculationResult<HealthMetrics>> {
    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      // Extract basic metrics from raw data
      const basicMetrics = rawData.basicMetrics?.data || {};
      
      // Validate basic metrics
      const validatedMetrics = this.validateBasicMetrics(basicMetrics, errors, warnings);

      // Calculate derived metrics
      const derivedMetrics = await this.calculateDerivedMetrics(rawData, errors, warnings);

      // Combine all metrics
      const healthMetrics: HealthMetrics = {
        ...validatedMetrics,
        ...derivedMetrics,
        // Ensure required fields have values
        recovery: derivedMetrics.recovery || 0,
        strain: derivedMetrics.strain || 0,
        sleep: derivedMetrics.sleep || 0,
        readiness: derivedMetrics.readiness || 0,
        stressScore: derivedMetrics.stressScore || 0,
      };

      // Final validation
      const isValid = this.validateHealthMetrics(healthMetrics, errors, warnings);

      return {
        data: healthMetrics,
        isValid,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: this.determineDataSource(rawData),
          version: this.VERSION,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error in health metrics calculation';
      errors.push(errorMessage);

      return {
        data: this.createFallbackHealthMetrics(),
        isValid: false,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: 'fallback',
          version: this.VERSION,
        },
      };
    }
  }

  /**
   * Calculate readiness components
   */
  private static async calculateReadiness(rawData: any): Promise<CalculationResult<ReadinessComponents>> {
    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const readinessData = rawData.readinessData?.data;
      
      if (!readinessData) {
        errors.push('No readiness data available');
        return {
          data: this.createFallbackReadinessComponents(),
          isValid: false,
          errors,
          warnings,
          metadata: {
            calculationTime: Date.now() - startTime,
            dataSource: 'fallback',
            version: this.VERSION,
          },
        };
      }

      const readiness = ReadinessService.calculateReadiness(readinessData);
      
      // Validate readiness components
      const isValid = this.validateReadinessComponents(readiness, errors, warnings);

      return {
        data: readiness,
        isValid,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: this.determineDataSource(rawData),
          version: this.VERSION,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error in readiness calculation';
      errors.push(errorMessage);

      return {
        data: this.createFallbackReadinessComponents(),
        isValid: false,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: 'fallback',
          version: this.VERSION,
        },
      };
    }
  }

  /**
   * Calculate sleep score
   */
  private static async calculateSleep(rawData: any): Promise<CalculationResult<SleepScoreComponents>> {
    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const sleepData = rawData.sleepData?.data;
      
      if (!sleepData) {
        errors.push('No sleep data available');
        return {
          data: this.createFallbackSleepComponents(),
          isValid: false,
          errors,
          warnings,
          metadata: {
            calculationTime: Date.now() - startTime,
            dataSource: 'fallback',
            version: this.VERSION,
          },
        };
      }

      const sleepScore = SleepScoreService.calculateSleepScore(sleepData);
      
      // Validate sleep components
      const isValid = this.validateSleepComponents(sleepScore, errors, warnings);

      return {
        data: sleepScore,
        isValid,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: this.determineDataSource(rawData),
          version: this.VERSION,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error in sleep calculation';
      errors.push(errorMessage);

      return {
        data: this.createFallbackSleepComponents(),
        isValid: false,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: 'fallback',
          version: this.VERSION,
        },
      };
    }
  }

  /**
   * Calculate stress score
   */
  private static async calculateStress(rawData: any): Promise<CalculationResult<StressData>> {
    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const stressData = rawData.stressData?.data;
      const basicMetrics = rawData.basicMetrics?.data || {};
      
      if (!stressData && !basicMetrics.heartRate) {
        errors.push('No stress data available');
        return {
          data: this.createFallbackStressData(),
          isValid: false,
          errors,
          warnings,
          metadata: {
            calculationTime: Date.now() - startTime,
            dataSource: 'fallback',
            version: this.VERSION,
          },
        };
      }

      // Use stress data if available, otherwise extract from basic metrics
      const stressInputs = stressData || {
        heartRate: basicMetrics.heartRate || 0,
        hrv: basicMetrics.heartRateVariability || 0,
        temperature: basicMetrics.bodyTemperature || 0,
        steps: basicMetrics.steps || 0,
      };

      const stress = StressService.calculateStressScore(
        stressInputs.heartRate,
        stressInputs.hrv,
        stressInputs.temperature,
        stressInputs.steps
      );
      
      // Validate stress data
      const isValid = this.validateStressData(stress, errors, warnings);

      return {
        data: stress,
        isValid,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: this.determineDataSource(rawData),
          version: this.VERSION,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error in stress calculation';
      errors.push(errorMessage);

      return {
        data: this.createFallbackStressData(),
        isValid: false,
        errors,
        warnings,
        metadata: {
          calculationTime: Date.now() - startTime,
          dataSource: 'fallback',
          version: this.VERSION,
        },
      };
    }
  }

  /**
   * Calculate derived metrics (recovery, strain, etc.)
   */
  private static async calculateDerivedMetrics(rawData: any, errors: string[], warnings: string[]): Promise<Partial<HealthMetrics>> {
    const derived: Partial<HealthMetrics> = {};

    try {
      // Calculate recovery (placeholder - needs proper implementation)
      derived.recovery = this.calculateRecovery(rawData, errors, warnings);
      
      // Calculate strain (placeholder - needs proper implementation)
      derived.strain = this.calculateStrain(rawData, errors, warnings);
      
      // Extract sleep score from sleep data
      const sleepData = rawData.sleepData?.data;
      if (sleepData) {
        const sleepScore = SleepScoreService.calculateSleepScore(sleepData);
        derived.sleep = sleepScore.final;
      }
      
      // Extract readiness from readiness data
      const readinessData = rawData.readinessData?.data;
      if (readinessData) {
        const readiness = ReadinessService.calculateReadiness(readinessData);
        derived.readiness = readiness.final;
      }
      
      // Extract stress score
      const stressData = rawData.stressData?.data;
      if (stressData) {
        const stress = StressService.calculateStressScore(
          stressData.heartRate || 0,
          stressData.hrv || 0,
          stressData.temperature || 0,
          stressData.steps || 0
        );
        derived.stressScore = stress.stressScore;
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error in derived metrics calculation';
      errors.push(errorMessage);
    }

    return derived;
  }

  /**
   * Calculate recovery metric (placeholder implementation)
   */
  private static calculateRecovery(rawData: any, errors: string[], warnings: string[]): number {
    // TODO: Implement proper recovery calculation
    warnings.push('Recovery calculation not yet implemented');
    return 0;
  }

  /**
   * Calculate strain metric (placeholder implementation)
   */
  private static calculateStrain(rawData: any, errors: string[], warnings: string[]): number {
    // TODO: Implement proper strain calculation
    warnings.push('Strain calculation not yet implemented');
    return 0;
  }

  /**
   * Validate basic metrics
   */
  private static validateBasicMetrics(metrics: any, errors: string[], warnings: string[]): Partial<HealthMetrics> {
    const validated: Partial<HealthMetrics> = {};
    
    const metricKeys: (keyof HealthMetrics)[] = [
      'steps', 'distance', 'calories', 'heartRate', 'weight', 'height',
      'bloodPressureSystolic', 'bloodPressureDiastolic', 'heartRateVariability',
      'bodyTemperature', 'sleepDuration', 'activityLoad', 'restingHeartRate'
    ];

    metricKeys.forEach(key => {
      const value = metrics[key];
      if (value !== undefined && value !== null) {
        if (MetricConfigManager.validateMetricValue(key, value)) {
          validated[key] = value;
        } else {
          warnings.push(`Invalid ${key} value: ${value}`);
        }
      }
    });

    return validated;
  }

  /**
   * Validate health metrics
   */
  private static validateHealthMetrics(metrics: HealthMetrics, errors: string[], warnings: string[]): boolean {
    let isValid = true;

    // Check required fields
    const requiredFields: (keyof HealthMetrics)[] = ['recovery', 'strain', 'sleep', 'readiness', 'stressScore'];
    requiredFields.forEach(field => {
      if (metrics[field] === undefined || metrics[field] === null) {
        errors.push(`Missing required field: ${field}`);
        isValid = false;
      }
    });

    // Validate ranges
    const metricKeys = Object.keys(metrics) as (keyof HealthMetrics)[];
    metricKeys.forEach(key => {
      const value = metrics[key];
      if (typeof value === 'number' && !MetricConfigManager.validateMetricValue(key, value)) {
        warnings.push(`Metric ${key} value ${value} is outside expected range`);
      }
    });

    return isValid;
  }

  /**
   * Validate readiness components
   */
  private static validateReadinessComponents(components: ReadinessComponents, errors: string[], warnings: string[]): boolean {
    const requiredFields = ['recovery', 'sleepBalance', 'activityBalance', 'final'];
    let isValid = true;

    requiredFields.forEach(field => {
      if (components[field as keyof ReadinessComponents] === undefined) {
        errors.push(`Missing readiness component: ${field}`);
        isValid = false;
      }
    });

    if (components.final < 0 || components.final > 100) {
      warnings.push(`Readiness score ${components.final} is outside expected range (0-100)`);
    }

    return isValid;
  }

  /**
   * Validate sleep components
   */
  private static validateSleepComponents(components: SleepScoreComponents, errors: string[], warnings: string[]): boolean {
    const requiredFields = ['duration', 'efficiency', 'restfulness', 'stageBalance', 'timing', 'restoration', 'final'];
    let isValid = true;

    requiredFields.forEach(field => {
      if (components[field as keyof SleepScoreComponents] === undefined) {
        errors.push(`Missing sleep component: ${field}`);
        isValid = false;
      }
    });

    if (components.final < 0 || components.final > 100) {
      warnings.push(`Sleep score ${components.final} is outside expected range (0-100)`);
    }

    return isValid;
  }

  /**
   * Validate stress data
   */
  private static validateStressData(stress: StressData, errors: string[], warnings: string[]): boolean {
    if (stress.stressScore < 0 || stress.stressScore > 100) {
      warnings.push(`Stress score ${stress.stressScore} is outside expected range (0-100)`);
    }

    if (stress.heartRate < 30 || stress.heartRate > 220) {
      warnings.push(`Heart rate ${stress.heartRate} is outside expected range (30-220)`);
    }

    return true;
  }

  /**
   * Determine data source
   */
  private static determineDataSource(rawData: any): 'real' | 'sample' | 'fallback' {
    if (rawData.basicMetrics?.isRealData) return 'real';
    if (rawData.basicMetrics?.source === 'sample') return 'sample';
    return 'fallback';
  }

  /**
   * Create error result
   */
  private static createErrorResult(type: string, message: string): any {
    return {
      data: this.createFallbackData(type),
      isValid: false,
      errors: [message],
      warnings: [],
      metadata: {
        calculationTime: 0,
        dataSource: 'fallback' as const,
        version: this.VERSION,
      },
    };
  }

  /**
   * Create fallback data based on type
   */
  private static createFallbackData(type: string): any {
    switch (type) {
      case 'metrics':
        return this.createFallbackHealthMetrics();
      case 'readiness':
        return this.createFallbackReadinessComponents();
      case 'sleep':
        return this.createFallbackSleepComponents();
      case 'stress':
        return this.createFallbackStressData();
      default:
        return {};
    }
  }

  /**
   * Create fallback health metrics
   */
  private static createFallbackHealthMetrics(): HealthMetrics {
    return {
      recovery: 0,
      strain: 0,
      sleep: 0,
      readiness: 0,
      stressScore: 0,
      heartRate: 70,
      steps: 0,
      calories: 0,
      distance: 0,
      weight: 70,
      height: 170,
      bloodPressureSystolic: 120,
      bloodPressureDiastolic: 80,
      heartRateVariability: 30,
      bodyTemperature: 36.5,
      sleepDuration: 0,
      sleepStages: [],
      sleepDebt: 0,
      activityLoad: 0,
      restingHeartRate: 0,
    };
  }

  /**
   * Create fallback readiness components
   */
  private static createFallbackReadinessComponents(): ReadinessComponents {
    return {
      recovery: 0,
      sleepBalance: 0,
      activityBalance: 0,
      acuteActivity: 0,
      tempPenalty: 0,
      final: 0,
    };
  }

  /**
   * Create fallback sleep components
   */
  private static createFallbackSleepComponents(): SleepScoreComponents {
    return {
      duration: 0,
      efficiency: 0,
      restfulness: 0,
      stageBalance: 0,
      timing: 0,
      restoration: 0,
      modifiers: 0,
      final: 0,
    };
  }

  /**
   * Create fallback stress data
   */
  private static createFallbackStressData(): StressData {
    return {
      stressScore: 0,
      heartRate: 70,
      hrv: 30,
      temperature: 36.5,
      steps: 0,
      isRealData: false,
    };
  }
}

