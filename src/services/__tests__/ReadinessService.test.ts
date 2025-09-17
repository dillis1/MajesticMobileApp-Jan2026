import { calculateReadiness, generateSampleReadinessData, getReadinessStatus } from '../ReadinessService';

describe('ReadinessService', () => {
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
