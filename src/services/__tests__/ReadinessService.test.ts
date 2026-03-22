import {
  clamp,
  calculateReadiness,
  calculateReadinessV1_3,
  generateSampleReadinessData,
  getReadinessStatus,
} from '../ReadinessService';

const baseData = {
  RHR_min: 50,
  RHR_min_base: 52,
  TTN: 3,
  TTN_base: 3.5,
  RMSSD: 45,
  RMSSD_base: 40,
  sleep14: 7.5,
  sleep60_median: 7.8,
  debt7: 0,
  load7: 2500,
  load14: 5000,
  load60_avg: 300,
  metYesterday: 250,
  tempNight: 36.6,
  tempBase: 36.6,
};

describe('ReadinessService', () => {
  describe('clamp', () => {
    it('returns value when within min and max', () => {
      expect(clamp(50, 0, 100)).toBe(50);
      expect(clamp(0, 0, 100)).toBe(0);
      expect(clamp(100, 0, 100)).toBe(100);
    });

    it('returns min when value is below min', () => {
      expect(clamp(-10, 0, 100)).toBe(0);
      expect(clamp(5, 10, 20)).toBe(10);
    });

    it('returns max when value is above max', () => {
      expect(clamp(150, 0, 100)).toBe(100);
      expect(clamp(25, 10, 20)).toBe(20);
    });
  });

  describe('calculateReadinessV1_3', () => {
    it('returns all component keys and final is 0–100 integer', () => {
      const result = calculateReadinessV1_3(baseData);
      expect(result).toHaveProperty('recovery');
      expect(result).toHaveProperty('sleepBalance');
      expect(result).toHaveProperty('activityBalance');
      expect(result).toHaveProperty('acuteActivity');
      expect(result).toHaveProperty('tempPenalty');
      expect(result).toHaveProperty('final');
      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
      expect(Number.isInteger(result.final)).toBe(true);
    });

    it('uses safe defaults when base values are zero', () => {
      const data = {
        ...baseData,
        RHR_min_base: 0,
        RMSSD_base: 0,
        RMSSD: 0,
        load60_avg: 0,
      };
      const result = calculateReadinessV1_3(data);
      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
    });

    it('produces higher recovery when RHR is lower and HRV higher', () => {
      const lowStress = { ...baseData, RHR_min: 48, RMSSD: 55 };
      const highStress = { ...baseData, RHR_min: 58, RMSSD: 28 };
      const r1 = calculateReadinessV1_3(lowStress);
      const r2 = calculateReadinessV1_3(highStress);
      expect(r1.recovery).toBeGreaterThanOrEqual(r2.recovery);
    });

    it('produces higher sleep score when sleep meets need', () => {
      const goodSleep = { ...baseData, sleep14: 8.5, sleep60_median: 8 };
      const poorSleep = { ...baseData, sleep14: 6, sleep60_median: 7.5 };
      const r1 = calculateReadinessV1_3(goodSleep);
      const r2 = calculateReadinessV1_3(poorSleep);
      expect(r1.sleepBalance).toBeGreaterThanOrEqual(r2.sleepBalance);
    });

    it('handles temperature deviation (temp_score branches)', () => {
      const noDev = { ...baseData, tempNight: 36.6, tempBase: 36.6 };
      const smallDev = { ...baseData, tempNight: 36.7, tempBase: 36.6 };
      const largeDev = { ...baseData, tempNight: 37.2, tempBase: 36.6 };
      const a = calculateReadinessV1_3(noDev);
      const b = calculateReadinessV1_3(smallDev);
      const c = calculateReadinessV1_3(largeDev);
      expect(a.final).toBeGreaterThanOrEqual(c.final);
      expect(b.final).toBeGreaterThanOrEqual(c.final);
    });

    it('clamps component scores to 0–100', () => {
      const extreme = {
        ...baseData,
        RHR_min: 30,
        RHR_min_base: 90,
        RMSSD: 80,
        RMSSD_base: 20,
        sleep14: 10,
        load14: 100,
        load60_avg: 500,
        metYesterday: 50,
        tempNight: 36.5,
        tempBase: 36.5,
      };
      const result = calculateReadinessV1_3(extreme);
      expect(result.recovery).toBeGreaterThanOrEqual(0);
      expect(result.recovery).toBeLessThanOrEqual(100);
      expect(result.sleepBalance).toBeGreaterThanOrEqual(0);
      expect(result.sleepBalance).toBeLessThanOrEqual(100);
      expect(result.activityBalance).toBeGreaterThanOrEqual(0);
      expect(result.activityBalance).toBeLessThanOrEqual(100);
    });
  });

  describe('calculateReadiness', () => {
    it('should calculate readiness score correctly', () => {
      const sampleData = generateSampleReadinessData();
      const result = calculateReadiness(sampleData);

      expect(result).toHaveProperty('recovery');
      expect(result).toHaveProperty('sleepBalance');
      expect(result).toHaveProperty('activityBalance');
      expect(result).toHaveProperty('acuteActivity');
      expect(result).toHaveProperty('tempPenalty');
      expect(result).toHaveProperty('final');

      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
      expect(Number.isInteger(result.final)).toBe(true);
    });

    it('should handle edge cases', () => {
      const edgeCaseData = {
        RHR_min: 50,
        RHR_min_base: 50,
        TTN: 3,
        TTN_base: 3,
        RMSSD: 40,
        RMSSD_base: 40,
        sleep14: 8,
        sleep60_median: 8,
        debt7: 0,
        load7: 2500,
        load14: 5000,
        load60_avg: 2500,
        metYesterday: 2500,
        tempNight: 36.7,
        tempBase: 36.7,
      };

      const result = calculateReadiness(edgeCaseData);
      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
      expect(Number.isInteger(result.final)).toBe(true);
    });

    it('applies acute activity penalty when metYesterday is high', () => {
      const highLoad = { ...baseData, metYesterday: 6000, load60_avg: 2500 };
      const normalLoad = { ...baseData, metYesterday: 2500, load60_avg: 2500 };
      const rHigh = calculateReadiness(highLoad);
      const rNormal = calculateReadiness(normalLoad);
      expect(rHigh.acuteActivity).toBeLessThanOrEqual(rNormal.acuteActivity);
    });

    it('applies temperature penalty when temp deviation is large', () => {
      const highTemp = { ...baseData, tempNight: 37.5, tempBase: 36.6 };
      const normalTemp = { ...baseData, tempNight: 36.6, tempBase: 36.6 };
      expect(calculateReadiness(highTemp).tempPenalty).toBeGreaterThan(
        calculateReadiness(normalTemp).tempPenalty
      );
    });
  });

  describe('getReadinessStatus', () => {
    it('should return correct status for different scores', () => {
      expect(getReadinessStatus(85)).toEqual({
        status: 'Excellent',
        color: '#00FF88',
        description: 'You\'re ready for high-intensity training'
      });

      expect(getReadinessStatus(70)).toEqual({
        status: 'Good',
        color: '#00D4FF',
        description: 'Good to go for moderate activity'
      });

      expect(getReadinessStatus(50)).toEqual({
        status: 'Fair',
        color: '#FFB800',
        description: 'Consider lighter training today'
      });

      expect(getReadinessStatus(30)).toEqual({
        status: 'Poor',
        color: '#FF3B30',
        description: 'Focus on recovery and rest'
      });
    });

    it('returns Excellent at boundary 80', () => {
      expect(getReadinessStatus(80).status).toBe('Excellent');
      expect(getReadinessStatus(79).status).toBe('Good');
    });

    it('returns Good at boundary 60', () => {
      expect(getReadinessStatus(60).status).toBe('Good');
      expect(getReadinessStatus(59).status).toBe('Fair');
    });

    it('returns Fair at boundary 40', () => {
      expect(getReadinessStatus(40).status).toBe('Fair');
      expect(getReadinessStatus(39).status).toBe('Poor');
    });
  });

  describe('generateSampleReadinessData', () => {
    it('should generate valid sample data', () => {
      const sampleData = generateSampleReadinessData();

      expect(sampleData.RHR_min).toBeGreaterThan(0);
      expect(sampleData.RHR_min_base).toBeGreaterThan(0);
      expect(sampleData.TTN).toBeGreaterThan(0);
      expect(sampleData.TTN_base).toBeGreaterThan(0);
      expect(sampleData.RMSSD).toBeGreaterThan(0);
      expect(sampleData.RMSSD_base).toBeGreaterThan(0);
      expect(sampleData.sleep14).toBeGreaterThan(0);
      expect(sampleData.sleep60_median).toBeGreaterThan(0);
      expect(sampleData.load7).toBeGreaterThan(0);
      expect(sampleData.load14).toBeGreaterThan(0);
      expect(sampleData.load60_avg).toBeGreaterThan(0);
      expect(sampleData.metYesterday).toBeGreaterThan(0);
      expect(sampleData.tempNight).toBeGreaterThan(0);
      expect(sampleData.tempBase).toBeGreaterThan(0);
    });
  });
});
