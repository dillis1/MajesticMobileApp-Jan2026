import { SleepScoreService } from '../SleepScoreService';
import { SleepScoreData } from '../../types/health';

describe('SleepScoreService', () => {
  describe('generateSampleSleepData', () => {
    it('should generate valid sample sleep data', () => {
      const sampleData = SleepScoreService.generateSampleSleepData();
      
      expect(sampleData).toHaveProperty('stages');
      expect(sampleData).toHaveProperty('fragmentation');
      expect(sampleData).toHaveProperty('timing');
      expect(sampleData).toHaveProperty('restoration');
      expect(sampleData.stages).toHaveProperty('asleepCore');
      expect(sampleData.stages).toHaveProperty('asleepDeep');
      expect(sampleData.stages).toHaveProperty('asleepREM');
      expect(sampleData.stages).toHaveProperty('inBed');
    });
  });

  describe('calculateSleepScore', () => {
    it('should calculate sleep score with sample data', () => {
      const sampleData = SleepScoreService.generateSampleSleepData();
      const result = SleepScoreService.calculateSleepScore(sampleData);
      
      expect(result).toHaveProperty('final');
      expect(result).toHaveProperty('duration');
      expect(result).toHaveProperty('efficiency');
      expect(result).toHaveProperty('restfulness');
      expect(result).toHaveProperty('stageBalance');
      expect(result).toHaveProperty('timing');
      expect(result).toHaveProperty('restoration');
      
      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
      expect(typeof result.final).toBe('number');
    });

    it('should handle edge case values', () => {
      const edgeCaseData = {
        stages: {
          asleepCore: 0,
          asleepDeep: 0,
          asleepREM: 0,
          inBed: 0,
        },
        fragmentation: {
          awakenings: 0,
          totalWakeTime: 0,
        },
        timing: {
          bedtime: '00:00',
          chronotype: '00:00',
        },
        restoration: {
          rhrMin: 0,
          rhrBaseline: 0,
          sdnn: 0,
          sdnnBaseline: 0,
        },
        modifiers: {
          spo2: 0,
          respiration: 0,
          wristTemp: 0,
          wristTempBaseline: 0,
        },
        bedtimeHistory: ['00:00'],
        durationBaseline: 0,
      };

      const result = SleepScoreService.calculateSleepScore(edgeCaseData);
      
      expect(result.final).toBeGreaterThanOrEqual(0);
      expect(result.final).toBeLessThanOrEqual(100);
      expect(typeof result.final).toBe('number');
    });
  });
});
