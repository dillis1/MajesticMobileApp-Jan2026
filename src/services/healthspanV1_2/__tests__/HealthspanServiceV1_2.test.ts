/**
 * Healthspan Service v1.2 Tests
 */

import { computeMajesticAge, computePaceOfAging } from '../HealthspanServiceV1_2';
import { HealthspanInputs } from '../../../types/healthspanV1_2';

describe('HealthspanServiceV1_2', () => {
  const fullInputs: HealthspanInputs = {
    chronoAgeYears: 40,
    sex: 'male',

    // 180d window (current age)
    sleepHours_180d: 7.5,
    sleepConsistencyPct_180d: 75,
    stepsPerDay_180d: 8000,
    hrz1to3MinPerWeek_180d: 150,
    hrz4to5MinPerWeek_180d: 20,
    strengthMinPerWeek_180d: 45,
    vo2Max_180d: 42,
    rhrBpm_180d: 58,
    lbmPct_180d: 78,

    // 30d window (projected)
    sleepHours_30d: 8.0,
    sleepConsistencyPct_30d: 80,
    stepsPerDay_30d: 10000,
    hrz1to3MinPerWeek_30d: 180,
    hrz4to5MinPerWeek_30d: 30,
    strengthMinPerWeek_30d: 60,
    vo2Max_30d: 43,
    rhrBpm_30d: 55,
    lbmPct_30d: 79,
  };

  describe('computeMajesticAge', () => {
    it('should compute Majestic Age with all 9 contributors', () => {
      const result = computeMajesticAge(fullInputs, '180d');

      expect(result.chronoAgeYears).toBe(40);
      expect(result.includedCount).toBe(9);
      expect(result.omitted).toHaveLength(0);
      expect(typeof result.ageYears).toBe('number');
      expect(typeof result.deltaYears).toBe('number');
      expect(result.window).toBe('180d');
    });

    it('should compute Majestic Age for 30d window', () => {
      const result = computeMajesticAge(fullInputs, '30d');

      expect(result.includedCount).toBe(9);
      expect(result.window).toBe('30d');
    });

    it('should handle missing contributors gracefully', () => {
      const partialInputs: HealthspanInputs = {
        chronoAgeYears: 40,
        sex: 'male',
        sleepHours_180d: 7.5,
        stepsPerDay_180d: 8000,
        rhrBpm_180d: 60,
      };

      const result = computeMajesticAge(partialInputs, '180d');

      expect(result.includedCount).toBeLessThan(9);
      expect(result.omitted.length).toBeGreaterThan(0);
      // Age should still be computed with available contributors
      expect(typeof result.ageYears).toBe('number');
    });

    it('should return younger age for healthy contributors', () => {
      const healthyInputs: HealthspanInputs = {
        chronoAgeYears: 40,
        sex: 'male',
        sleepHours_180d: 8.0,  // Optimal sleep
        sleepConsistencyPct_180d: 85,  // Good consistency
        stepsPerDay_180d: 12000,  // High activity
        hrz1to3MinPerWeek_180d: 200,  // Good aerobic
        hrz4to5MinPerWeek_180d: 30,  // Good vigorous
        strengthMinPerWeek_180d: 60,  // Good strength
        vo2Max_180d: 50,  // Above average VO2
        rhrBpm_180d: 50,  // Athletic RHR
      };

      const result = computeMajesticAge(healthyInputs, '180d');

      expect(result.ageYears).toBeLessThan(40);
      expect(result.deltaYears).toBeLessThan(0);
    });

    it('should return older age for unhealthy contributors', () => {
      const unhealthyInputs: HealthspanInputs = {
        chronoAgeYears: 40,
        sex: 'male',
        sleepHours_180d: 5.0,  // Poor sleep
        sleepConsistencyPct_180d: 50,  // Poor consistency
        stepsPerDay_180d: 3000,  // Sedentary
        hrz1to3MinPerWeek_180d: 30,  // Low activity
        hrz4to5MinPerWeek_180d: 0,  // No vigorous
        strengthMinPerWeek_180d: 0,  // No strength
        vo2Max_180d: 28,  // Below average VO2
        rhrBpm_180d: 80,  // Elevated RHR
      };

      const result = computeMajesticAge(unhealthyInputs, '180d');

      expect(result.ageYears).toBeGreaterThan(40);
      expect(result.deltaYears).toBeGreaterThan(0);
    });
  });

  describe('computePaceOfAging', () => {
    it('should compute pace of aging', () => {
      const result = computePaceOfAging(fullInputs, { age: 180, pace: 30 });

      expect(typeof result.pace).toBe('number');
      expect(typeof result.paceRaw).toBe('number');
      expect(typeof result.paceClamped).toBe('number');
      expect(typeof result.paceMultiplierRaw).toBe('number');
      expect(typeof result.paceMultiplierClamped).toBe('number');
      expect(typeof result.deltaYearsIn6Months).toBe('number');
      expect(typeof result.deltaYearsIn6MonthsRaw).toBe('number');
      expect(typeof result.deltaYearsIn6MonthsClamped).toBe('number');
      expect(result.ageNow.window).toBe('180d');
      expect(result.ageProj.window).toBe('30d');
    });

    it('should mark as provisional with insufficient data', () => {
      const result = computePaceOfAging(fullInputs, { age: 90, pace: 15 });

      expect(result.isProvisional).toBe(true);
    });

    it('should not be provisional with sufficient data', () => {
      const result = computePaceOfAging(fullInputs, { age: 180, pace: 30 });

      expect(result.isProvisional).toBe(false);
    });

    it('should show improving pace when 30d is better than 180d', () => {
      // 30d values are better (more sleep, more activity, lower RHR)
      const result = computePaceOfAging(fullInputs, { age: 180, pace: 30 });

      // With improved behaviors in 30d, pace should be negative (slowing aging)
      expect(result.ageProj.ageYears).toBeLessThanOrEqual(result.ageNow.ageYears);
    });

    it('should clamp pace to valid range', () => {
      const result = computePaceOfAging(fullInputs, { age: 180, pace: 30 });

      expect(result.pace).toBeGreaterThanOrEqual(-0.2);
      expect(result.pace).toBeLessThanOrEqual(0.5);
      expect(result.paceMultiplierClamped).toBeGreaterThanOrEqual(0.8);
      expect(result.paceMultiplierClamped).toBeLessThanOrEqual(1.5);
    });
  });

  describe('contributor calculations', () => {
    it('should include all domain labels', () => {
      const result = computeMajesticAge(fullInputs, '180d');

      const domains = result.contributors.map(c => c.domain);
      expect(domains).toContain('Sleep Health');
      expect(domains).toContain('Physical Activity');
      expect(domains).toContain('Fitness');
    });

    it('should calculate reasonable age impacts', () => {
      const result = computeMajesticAge(fullInputs, '180d');

      for (const contributor of result.contributors) {
        if (contributor.included) {
          // Individual impacts should be reasonable (within ±10 years)
          expect(contributor.ageImpactYears).toBeGreaterThanOrEqual(-10);
          expect(contributor.ageImpactYears).toBeLessThanOrEqual(10);
        }
      }
    });

    it('should have display values for included contributors', () => {
      const result = computeMajesticAge(fullInputs, '180d');

      for (const contributor of result.contributors) {
        if (contributor.included) {
          expect(contributor.valueText).not.toBe('—');
          expect(contributor.referentText.length).toBeGreaterThan(0);
        }
      }
    });
  });
});


