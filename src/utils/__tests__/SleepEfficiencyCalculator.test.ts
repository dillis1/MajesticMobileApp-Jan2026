/**
 * Unit tests for Sleep Efficiency Calculator
 * 
 * Tests verify the centralized calculation logic and ensures consistency
 * across all services that use it.
 */

import { calculateSleepEfficiency, SleepSample } from '../SleepEfficiencyCalculator';

describe('SleepEfficiencyCalculator', () => {
  describe('calculateSleepEfficiency', () => {
    it('should return empty result for empty input', () => {
      const result = calculateSleepEfficiency([]);
      
      expect(result.totalSleep).toBe(0);
      expect(result.efficiency).toBe(0);
      expect(result.timeInBed).toBe(0);
      expect(result.sleepOnset).toBe('00:00:00');
      expect(result.sleepWake).toBe('00:00:00');
      expect(result.coreSleep).toBe(0);
      expect(result.asleepSleep).toBe(0);
      expect(result.deepSleep).toBe(0);
      expect(result.remSleep).toBe(0);
      expect(result.awakeTime).toBe(0);
    });

    it('should return empty result for null/undefined input', () => {
      const result1 = calculateSleepEfficiency(null as any);
      const result2 = calculateSleepEfficiency(undefined as any);
      
      expect(result1.totalSleep).toBe(0);
      expect(result2.totalSleep).toBe(0);
    });

    it('should filter out invalid samples (missing dates)', () => {
      const samples: SleepSample[] = [
        { startDate: '', endDate: '', value: 'CORE' },
        { startDate: '2024-01-01T22:00:00Z', endDate: '2024-01-01T23:00:00Z', value: 'CORE' },
        { startDate: '2024-01-01T23:00:00Z', endDate: '', value: 'DEEP' },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Should only process the valid sample
      expect(result.totalSleep).toBeGreaterThan(0);
    });

    it('should calculate sleep efficiency correctly for a full night', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      const samples: SleepSample[] = [
        {
          startDate: new Date(baseDate.getTime()),
          endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), // 8 hours total
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 0.5 * 60 * 60 * 1000), // 30 min after start
          endDate: new Date(baseDate.getTime() + 1.5 * 60 * 60 * 1000), // 1 hour duration
          value: 'CORE',
        },
        {
          startDate: new Date(baseDate.getTime() + 1.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 2.5 * 60 * 60 * 1000),
          value: 'DEEP',
        },
        {
          startDate: new Date(baseDate.getTime() + 2.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 4.5 * 60 * 60 * 1000),
          value: 'CORE',
        },
        {
          startDate: new Date(baseDate.getTime() + 4.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 5.5 * 60 * 60 * 1000),
          value: 'REM',
        },
        {
          startDate: new Date(baseDate.getTime() + 5.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 7.5 * 60 * 60 * 1000),
          value: 'CORE',
        },
        {
          startDate: new Date(baseDate.getTime() + 6 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 6.25 * 60 * 60 * 1000), // 15 min awake
          value: 'AWAKE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Total sleep: 1 + 1 + 2 + 1 + 2 - 0.25 awake = 6.75 hours
      // Time in bed: 8 hours (22:00 to 06:00)
      // Efficiency: (6.75 / 8) * 100 = 84.375%
      
      expect(result.timeInBed).toBe(8 * 60); // 8 hours in minutes
      expect(result.totalSleep).toBeCloseTo(6.75, 1);
      expect(result.efficiency).toBeCloseTo(84.4, 1);
      expect(result.awakeTime).toBeCloseTo(0.25, 2);
    });

    it('should use span method for time in bed (earliest start to latest end)', () => {
      // Samples that span midnight
      const samples: SleepSample[] = [
        {
          startDate: '2024-01-01T23:00:00Z',
          endDate: '2024-01-02T07:00:00Z',
          value: 'INBED',
        },
        {
          startDate: '2024-01-01T23:30:00Z',
          endDate: '2024-01-02T06:30:00Z',
          value: 'CORE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Time in bed should be from 23:00 to 07:00 = 8 hours
      expect(result.timeInBed).toBe(8 * 60);
      expect(result.sleepOnset).toBeTruthy();
      expect(result.sleepWake).toBeTruthy();
    });

    it('should aggregate all sleep stages correctly', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      const samples: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 9 * 60 * 60 * 1000),
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          value: 'CORE',
        },
        {
          startDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 3 * 60 * 60 * 1000),
          value: 'ASLEEP', // Unspecified sleep
        },
        {
          startDate: new Date(baseDate.getTime() + 3 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 4 * 60 * 60 * 1000),
          value: 'DEEP',
        },
        {
          startDate: new Date(baseDate.getTime() + 4 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 5 * 60 * 60 * 1000),
          value: 'REM',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      expect(result.coreSleep).toBeCloseTo(1, 1);
      expect(result.asleepSleep).toBeCloseTo(1, 1);
      expect(result.deepSleep).toBeCloseTo(1, 1);
      expect(result.remSleep).toBeCloseTo(1, 1);
      expect(result.totalSleep).toBeCloseTo(4, 1); // 1 + 1 + 1 + 1
    });

    it('should cap efficiency at 100%', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      const samples: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 7 * 60 * 60 * 1000),
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 0.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 7.5 * 60 * 60 * 1000), // Sleep extends beyond INBED
          value: 'CORE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // If sleep time > time in bed, efficiency should be capped at 100%
      expect(result.efficiency).toBeLessThanOrEqual(100);
    });

    it('should handle different sleep stage value formats (string vs enum)', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      
      // Test with string values
      const samples1: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000),
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          value: 'CORE',
        },
      ];
      
      // Test with HealthKit enum format
      const samples2: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000),
          value: 'HKCategoryValueSleepAnalysisInBed',
        },
        {
          startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          value: 'HKCategoryValueSleepAnalysisCore',
        },
      ];
      
      const result1 = calculateSleepEfficiency(samples1);
      const result2 = calculateSleepEfficiency(samples2);
      
      // Both should produce the same result
      expect(result1.totalSleep).toBeCloseTo(result2.totalSleep, 1);
      expect(result1.efficiency).toBeCloseTo(result2.efficiency, 1);
    });

    it('should ignore unknown sleep stage values', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      const samples: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000),
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          value: 'CORE',
        },
        {
          startDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 3 * 60 * 60 * 1000),
          value: 'UNKNOWN_STAGE', // Should be ignored
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Should only count the CORE sleep (1 hour)
      expect(result.totalSleep).toBeCloseTo(1, 1);
      expect(result.efficiency).toBeGreaterThan(0);
    });

    it('should handle sleep periods spanning midnight correctly', () => {
      // Sleep from 11 PM to 7 AM (spans midnight)
      const samples: SleepSample[] = [
        {
          startDate: '2024-01-01T23:00:00Z',
          endDate: '2024-01-02T07:00:00Z',
          value: 'INBED',
        },
        {
          startDate: '2024-01-01T23:30:00Z',
          endDate: '2024-01-02T06:30:00Z',
          value: 'CORE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Time in bed should be 8 hours (23:00 to 07:00)
      expect(result.timeInBed).toBe(8 * 60);
      expect(result.totalSleep).toBeCloseTo(7, 1); // 7 hours of sleep
      expect(result.efficiency).toBeCloseTo(87.5, 1); // (7/8) * 100
    });

    it('should calculate correct onset and wake times', () => {
      const samples: SleepSample[] = [
        {
          startDate: '2024-01-01T22:30:00Z',
          endDate: '2024-01-02T06:45:00Z',
          value: 'CORE',
        },
        {
          startDate: '2024-01-01T23:00:00Z',
          endDate: '2024-01-02T07:00:00Z',
          value: 'DEEP',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Onset should be 22:30:00 (earliest start)
      expect(result.sleepOnset).toMatch(/22:30:00/);
      // Wake should be 07:00:00 (latest end)
      expect(result.sleepWake).toMatch(/07:00:00/);
    });

    it('should round efficiency to 1 decimal place', () => {
      const baseDate = new Date('2024-01-01T22:00:00Z');
      const samples: SleepSample[] = [
        {
          startDate: baseDate,
          endDate: new Date(baseDate.getTime() + 7.333 * 60 * 60 * 1000),
          value: 'INBED',
        },
        {
          startDate: new Date(baseDate.getTime() + 0.5 * 60 * 60 * 1000),
          endDate: new Date(baseDate.getTime() + 6.5 * 60 * 60 * 1000),
          value: 'CORE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Efficiency should be rounded to 1 decimal place
      const efficiencyString = result.efficiency.toString();
      const decimalPlaces = efficiencyString.includes('.') 
        ? efficiencyString.split('.')[1].length 
        : 0;
      expect(decimalPlaces).toBeLessThanOrEqual(1);
    });

    it('should handle unsorted samples correctly', () => {
      // Samples not in chronological order
      const samples: SleepSample[] = [
        {
          startDate: '2024-01-01T02:00:00Z',
          endDate: '2024-01-01T03:00:00Z',
          value: 'CORE',
        },
        {
          startDate: '2024-01-01T00:00:00Z',
          endDate: '2024-01-01T01:00:00Z',
          value: 'DEEP',
        },
        {
          startDate: '2024-01-01T01:00:00Z',
          endDate: '2024-01-01T02:00:00Z',
          value: 'REM',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Should still calculate correctly despite unsorted order
      expect(result.totalSleep).toBeCloseTo(3, 1); // 1 + 1 + 1 hours
      expect(result.timeInBed).toBe(3 * 60); // Span from 00:00 to 03:00
    });

    it('should return 0 efficiency when time in bed is 0', () => {
      // Edge case: samples with no duration
      const samples: SleepSample[] = [
        {
          startDate: '2024-01-01T22:00:00Z',
          endDate: '2024-01-01T22:00:00Z', // Same start and end
          value: 'CORE',
        },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      expect(result.efficiency).toBe(0);
      expect(result.timeInBed).toBe(0);
    });
  });
});

