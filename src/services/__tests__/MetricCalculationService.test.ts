import { MetricCalculationService } from '../MetricCalculationService';
import { HEALTH_COLORS } from '../../constants/healthConstants';

describe('MetricCalculationService', () => {
  describe('calculateRecoveryStatus', () => {
    it('should return high status for values >= 70', () => {
      const result = MetricCalculationService.calculateRecoveryStatus(75);
      
      expect(result.status).toBe('Optimal');
      expect(result.color).toBe(HEALTH_COLORS.recovery.high);
    });

    it('should return medium status for values 40-69', () => {
      const result = MetricCalculationService.calculateRecoveryStatus(50);
      
      expect(result.status).toBe('Moderate');
      expect(result.color).toBe(HEALTH_COLORS.recovery.medium);
    });

    it('should return low status for values < 40', () => {
      const result = MetricCalculationService.calculateRecoveryStatus(30);
      
      expect(result.status).toBe('Low');
      expect(result.color).toBe(HEALTH_COLORS.recovery.low);
    });
  });

  describe('calculateStrainStatus', () => {
    it('should return high status for values >= 15', () => {
      const result = MetricCalculationService.calculateStrainStatus(18);
      
      expect(result.status).toBe('High');
      expect(result.color).toBe(HEALTH_COLORS.strain.high);
    });

    it('should return medium status for values 8-14', () => {
      const result = MetricCalculationService.calculateStrainStatus(10);
      
      expect(result.status).toBe('Moderate');
      expect(result.color).toBe(HEALTH_COLORS.strain.medium);
    });

    it('should return low status for values < 8', () => {
      const result = MetricCalculationService.calculateStrainStatus(5);
      
      expect(result.status).toBe('Low');
      expect(result.color).toBe(HEALTH_COLORS.strain.low);
    });
  });

  describe('calculateReadinessStatus', () => {
    it('should return excellent status for values >= 80', () => {
      const result = MetricCalculationService.calculateReadinessStatus(85);
      
      expect(result.status).toBe('Excellent');
      expect(result.color).toBe(HEALTH_COLORS.readiness.high);
    });

    it('should return good status for values 60-79', () => {
      const result = MetricCalculationService.calculateReadinessStatus(70);
      
      expect(result.status).toBe('Good');
      expect(result.color).toBe(HEALTH_COLORS.readiness.medium);
    });

    it('should return fair status for values 40-59', () => {
      const result = MetricCalculationService.calculateReadinessStatus(50);
      
      expect(result.status).toBe('Fair');
      expect(result.color).toBe(HEALTH_COLORS.readiness.low);
    });

    it('should return poor status for values < 40', () => {
      const result = MetricCalculationService.calculateReadinessStatus(30);
      
      expect(result.status).toBe('Poor');
      expect(result.color).toBe(HEALTH_COLORS.readiness.poor);
    });
  });

  describe('calculateStressStatus', () => {
    it('should return stressed status for values >= 75', () => {
      const result = MetricCalculationService.calculateStressStatus(80);
      
      expect(result.status).toBe('Stressed');
      expect(result.color).toBe('#FF3B30');
    });

    it('should return engaged status for values 50-74', () => {
      const result = MetricCalculationService.calculateStressStatus(60);
      
      expect(result.status).toBe('Engaged');
      expect(result.color).toBe('#FFB800');
    });

    it('should return calm status for values 25-49', () => {
      const result = MetricCalculationService.calculateStressStatus(35);
      
      expect(result.status).toBe('Calm');
      expect(result.color).toBe('#00D4FF');
    });

    it('should return recovered status for values < 25', () => {
      const result = MetricCalculationService.calculateStressStatus(15);
      
      expect(result.status).toBe('Recovered');
      expect(result.color).toBe('#00FF88');
    });
  });

  describe('calculateSleepStatus', () => {
    it('should return good status for values >= 7 hours', () => {
      const result = MetricCalculationService.calculateSleepStatus(7.5);
      
      expect(result.status).toBe('Good');
      expect(result.color).toBe(HEALTH_COLORS.sleep);
    });

    it('should return fair status for values 6-6.9 hours', () => {
      const result = MetricCalculationService.calculateSleepStatus(6.5);
      
      expect(result.status).toBe('Fair');
      expect(result.color).toBe(HEALTH_COLORS.sleep);
    });

    it('should return poor status for values < 6 hours', () => {
      const result = MetricCalculationService.calculateSleepStatus(5.5);
      
      expect(result.status).toBe('Poor');
      expect(result.color).toBe(HEALTH_COLORS.sleep);
    });
  });

  describe('formatLargeNumber', () => {
    it('should format numbers >= 1000 with k suffix', () => {
      expect(MetricCalculationService.formatLargeNumber(1500)).toBe('1.5k');
      expect(MetricCalculationService.formatLargeNumber(2000)).toBe('2.0k');
      expect(MetricCalculationService.formatLargeNumber(12500)).toBe('12.5k');
    });

    it('should return original number for values < 1000', () => {
      expect(MetricCalculationService.formatLargeNumber(500)).toBe('500');
      expect(MetricCalculationService.formatLargeNumber(999)).toBe('999');
      expect(MetricCalculationService.formatLargeNumber(0)).toBe('0');
    });
  });

  describe('calculateAllMetricStatuses', () => {
    it('should calculate all metric statuses correctly', () => {
      const result = MetricCalculationService.calculateAllMetricStatuses(
        75, // recovery
        12, // strain
        80, // readiness
        60, // stressScore
        7.5 // sleep
      );

      expect(result).toHaveProperty('recovery');
      expect(result).toHaveProperty('strain');
      expect(result).toHaveProperty('readiness');
      expect(result).toHaveProperty('sleep');
      expect(result).toHaveProperty('stress');

      expect(result.recovery.status).toBe('Optimal');
      expect(result.strain.status).toBe('Moderate');
      expect(result.readiness.status).toBe('Excellent');
      expect(result.sleep.status).toBe('Good');
      expect(result.stress.status).toBe('Engaged');
    });

    it('should handle undefined stress score', () => {
      const result = MetricCalculationService.calculateAllMetricStatuses(
        75, // recovery
        12, // strain
        80, // readiness
        undefined as any, // stressScore
        7.5 // sleep
      );

      expect(result.stress.status).toBe('N/A');
      expect(result.stress.color).toBe(HEALTH_COLORS.text.secondary);
    });
  });
});
