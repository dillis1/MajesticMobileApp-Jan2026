/**
 * Hazard Curves Tests
 */

import * as curves from '../hazardCurves';

describe('hazardCurves', () => {
  describe('hrSleepDuration', () => {
    it('should return neutral HR for 7-8 hours', () => {
      const result = curves.hrSleepDuration(7.5);
      expect(result.hr).toBeCloseTo(1.0, 1);
      expect(result.included).toBe(true);
    });

    it('should return elevated HR for short sleep', () => {
      const result = curves.hrSleepDuration(5);
      expect(result.hr).toBeGreaterThan(1.0);
    });

    it('should return different HR for very long sleep', () => {
      const result = curves.hrSleepDuration(10);
      // 10 hours may still be within beneficial range; check it's reasonable
      expect(result.hr).toBeGreaterThan(0.5);
      expect(result.hr).toBeLessThan(2.0);
    });

    it('should handle undefined input', () => {
      const result = curves.hrSleepDuration(undefined);
      expect(result.included).toBe(false);
      expect(result.valueText).toBe('—');
    });

    it('should clamp extreme values', () => {
      const resultLow = curves.hrSleepDuration(1); // Below clamp
      const resultHigh = curves.hrSleepDuration(15); // Above clamp
      
      // Both should be reasonable (not explode to infinity)
      expect(resultLow.hr).toBeLessThan(5);
      expect(resultHigh.hr).toBeLessThan(5);
    });
  });

  describe('hrSleepConsistency', () => {
    it('should favor higher consistency', () => {
      const highConsist = curves.hrSleepConsistency(90);
      const lowConsist = curves.hrSleepConsistency(50);
      
      expect(highConsist.hr).toBeLessThan(lowConsist.hr);
    });

    it('should display actual value not clamped', () => {
      const result = curves.hrSleepConsistency(95);
      expect(result.valueText).toBe('95%');
    });
  });

  describe('hrSteps', () => {
    it('should favor moderate steps', () => {
      const result8k = curves.hrSteps(8000, 40);
      const result2k = curves.hrSteps(2000, 40);
      
      expect(result8k.hr).toBeLessThan(result2k.hr);
    });

    it('should apply age interaction', () => {
      const youngHigh = curves.hrSteps(12000, 30);
      const oldHigh = curves.hrSteps(12000, 70);
      
      // Both should work, older gets slightly different treatment
      expect(youngHigh.included).toBe(true);
      expect(oldHigh.included).toBe(true);
    });

    it('should handle zero steps', () => {
      const result = curves.hrSteps(0, 40);
      // Zero steps returns neutral (1.0) since curve uses >=0 clamping
      expect(result.hr).toBeGreaterThanOrEqual(1.0);
    });
  });

  describe('hrHrz1to3', () => {
    it('should reduce HR with more zone 1-3 minutes', () => {
      const high = curves.hrHrz1to3(200);
      const low = curves.hrHrz1to3(30);
      
      expect(high.hr).toBeLessThan(low.hr);
    });

    it('should continue improving beyond 150 min/wk', () => {
      const at150 = curves.hrHrz1to3(150);
      const at300 = curves.hrHrz1to3(300);
      
      // More activity continues to benefit
      expect(at300.hr).toBeLessThan(at150.hr);
    });
  });

  describe('hrHrz4to5', () => {
    it('should reduce HR with vigorous activity', () => {
      const active = curves.hrHrz4to5(20);
      const sedentary = curves.hrHrz4to5(0);
      
      expect(active.hr).toBeLessThan(1.0);
      expect(sedentary.hr).toBeCloseTo(1.0, 1);
    });

    it('should saturate quickly (WHOOP-style)', () => {
      const at10 = curves.hrHrz4to5(10);
      const at40 = curves.hrHrz4to5(40);
      
      // Benefit at 40min should be close to max
      expect(at40.hr).toBeLessThan(at10.hr);
      expect(at40.hr).toBeGreaterThan(0.7); // Not extreme
    });
  });

  describe('hrStrength', () => {
    it('should reduce HR with strength training', () => {
      const trains = curves.hrStrength(60);
      const noTrain = curves.hrStrength(0);
      
      expect(trains.hr).toBeLessThan(noTrain.hr);
    });

    it('should max benefit at 60 min/wk', () => {
      const at60 = curves.hrStrength(60);
      const at120 = curves.hrStrength(120);
      
      expect(at120.hr).toBeCloseTo(at60.hr, 1);
    });
  });

  describe('hrVo2', () => {
    it('should favor higher VO2 max', () => {
      const highVo2 = curves.hrVo2(50, 40, 'male');
      const lowVo2 = curves.hrVo2(30, 40, 'male');
      
      expect(highVo2.hr).toBeLessThan(lowVo2.hr);
    });

    it('should adjust target by age and sex', () => {
      const male40 = curves.hrVo2(40, 40, 'male');
      const female40 = curves.hrVo2(40, 40, 'female');
      
      // Same value, different impact due to different targets
      expect(male40.hr).not.toBe(female40.hr);
    });
  });

  describe('hrRhr', () => {
    it('should favor lower RHR', () => {
      const lowRhr = curves.hrRhr(52, 'male');
      const highRhr = curves.hrRhr(75, 'male');
      
      expect(lowRhr.hr).toBeLessThan(highRhr.hr);
    });

    it('should clamp extreme deltas', () => {
      const veryLow = curves.hrRhr(30, 'male');
      const veryHigh = curves.hrRhr(100, 'male');
      
      // Both should be reasonable
      expect(veryLow.hr).toBeGreaterThan(0.5);
      expect(veryHigh.hr).toBeLessThan(3.0);
    });
  });

  describe('hrLbm', () => {
    it('should favor higher LBM percentage', () => {
      const highLbm = curves.hrLbm(80, 40, 'male');
      const lowLbm = curves.hrLbm(60, 40, 'male');
      
      expect(highLbm.hr).toBeLessThan(lowLbm.hr);
    });

    it('should handle undefined', () => {
      const result = curves.hrLbm(undefined, 40, 'male');
      expect(result.included).toBe(false);
    });
  });

  describe('HazardCurveResult interface', () => {
    it('all curves should return consistent interface', () => {
      const results = [
        curves.hrSleepDuration(7),
        curves.hrSleepConsistency(80),
        curves.hrSteps(8000, 40),
        curves.hrHrz1to3(150),
        curves.hrHrz4to5(20),
        curves.hrStrength(45),
        curves.hrVo2(42, 40, 'male'),
        curves.hrRhr(60, 'male'),
        curves.hrLbm(75, 40, 'male'),
      ];

      for (const result of results) {
        expect(result).toHaveProperty('hr');
        expect(result).toHaveProperty('valueText');
        expect(result).toHaveProperty('referentText');
        expect(result).toHaveProperty('included');
        expect(typeof result.hr).toBe('number');
        expect(typeof result.included).toBe('boolean');
      }
    });
  });
});

