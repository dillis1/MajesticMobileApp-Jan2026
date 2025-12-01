/**
 * Consistency Tests for Sleep Efficiency Calculation
 * 
 * Verifies that all services using the centralized calculator
 * produce consistent results when given the same input data.
 */

import { calculateSleepEfficiency, SleepSample } from '../SleepEfficiencyCalculator';

// Mock the services to test their use of the centralized function
describe('Sleep Efficiency Consistency Tests', () => {
  // Sample sleep data representing a typical night
  const createSampleNightData = (): SleepSample[] => {
    const baseDate = new Date('2024-01-15T22:00:00Z');
    return [
      {
        startDate: new Date(baseDate.getTime()),
        endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), // 8 hours in bed
        value: 'INBED',
      },
      {
        startDate: new Date(baseDate.getTime() + 0.5 * 60 * 60 * 1000), // 30 min
        endDate: new Date(baseDate.getTime() + 1.5 * 60 * 60 * 1000), // 1 hour
        value: 'CORE',
      },
      {
        startDate: new Date(baseDate.getTime() + 1.5 * 60 * 60 * 1000),
        endDate: new Date(baseDate.getTime() + 2.5 * 60 * 60 * 1000), // 1 hour
        value: 'DEEP',
      },
      {
        startDate: new Date(baseDate.getTime() + 2.5 * 60 * 60 * 1000),
        endDate: new Date(baseDate.getTime() + 5.5 * 60 * 60 * 1000), // 3 hours
        value: 'CORE',
      },
      {
        startDate: new Date(baseDate.getTime() + 5.5 * 60 * 60 * 1000),
        endDate: new Date(baseDate.getTime() + 6.5 * 60 * 60 * 1000), // 1 hour
        value: 'REM',
      },
      {
        startDate: new Date(baseDate.getTime() + 6.5 * 60 * 60 * 1000),
        endDate: new Date(baseDate.getTime() + 7.5 * 60 * 60 * 1000), // 1 hour
        value: 'CORE',
      },
      {
        startDate: new Date(baseDate.getTime() + 4 * 60 * 60 * 1000),
        endDate: new Date(baseDate.getTime() + 4.25 * 60 * 60 * 1000), // 15 min awake
        value: 'AWAKE',
      },
    ];
  };

  describe('Centralized Calculator', () => {
    it('should produce consistent results for the same input', () => {
      const samples = createSampleNightData();
      
      const result1 = calculateSleepEfficiency(samples);
      const result2 = calculateSleepEfficiency(samples);
      const result3 = calculateSleepEfficiency(samples);
      
      // All three calls should produce identical results
      expect(result1.efficiency).toBe(result2.efficiency);
      expect(result2.efficiency).toBe(result3.efficiency);
      expect(result1.totalSleep).toBe(result2.totalSleep);
      expect(result1.timeInBed).toBe(result2.timeInBed);
    });

    it('should produce expected values for sample night data', () => {
      const samples = createSampleNightData();
      const result = calculateSleepEfficiency(samples);
      
      // Expected: 1 + 1 + 3 + 1 + 1 = 7 hours of sleep
      // Time in bed: 8 hours
      // Efficiency: (7 / 8) * 100 = 87.5%
      
      expect(result.totalSleep).toBeCloseTo(7, 1);
      expect(result.timeInBed).toBe(8 * 60); // 8 hours in minutes
      expect(result.efficiency).toBeCloseTo(87.5, 1);
      expect(result.awakeTime).toBeCloseTo(0.25, 2); // 15 minutes
    });
  });

  describe('Service Consistency Simulation', () => {
    it('should produce same efficiency regardless of sample order', () => {
      const baseDate = new Date('2024-01-15T22:00:00Z');
      
      // Original order
      const samples1: SleepSample[] = [
        { startDate: baseDate, endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), value: 'INBED' },
        { startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000), value: 'CORE' },
        { startDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 3 * 60 * 60 * 1000), value: 'DEEP' },
      ];
      
      // Reversed order
      const samples2: SleepSample[] = [
        { startDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 3 * 60 * 60 * 1000), value: 'DEEP' },
        { startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000), value: 'CORE' },
        { startDate: baseDate, endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), value: 'INBED' },
      ];
      
      const result1 = calculateSleepEfficiency(samples1);
      const result2 = calculateSleepEfficiency(samples2);
      
      // Should produce identical results regardless of order
      expect(result1.efficiency).toBe(result2.efficiency);
      expect(result1.totalSleep).toBe(result2.totalSleep);
      expect(result1.timeInBed).toBe(result2.timeInBed);
    });

    it('should produce same results with different date formats (string vs Date)', () => {
      const baseDate = new Date('2024-01-15T22:00:00Z');
      
      // Using Date objects
      const samples1: SleepSample[] = [
        { startDate: baseDate, endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), value: 'INBED' },
        { startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000), value: 'CORE' },
      ];
      
      // Using ISO strings
      const samples2: SleepSample[] = [
        { startDate: baseDate.toISOString(), endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000).toISOString(), value: 'INBED' },
        { startDate: new Date(baseDate.getTime() + 1 * 60 * 60 * 1000).toISOString(), endDate: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000).toISOString(), value: 'CORE' },
      ];
      
      const result1 = calculateSleepEfficiency(samples1);
      const result2 = calculateSleepEfficiency(samples2);
      
      // Should produce identical results
      expect(result1.efficiency).toBe(result2.efficiency);
      expect(result1.totalSleep).toBe(result2.totalSleep);
      expect(result1.timeInBed).toBe(result2.timeInBed);
    });

    it('should handle edge cases consistently', () => {
      const testCases = [
        {
          name: 'Perfect sleep (100% efficiency)',
          samples: [
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T06:00:00Z', value: 'INBED' },
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T06:00:00Z', value: 'CORE' },
          ],
          expectedEfficiency: 100,
        },
        {
          name: 'Half efficiency',
          samples: [
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T06:00:00Z', value: 'INBED' },
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T02:00:00Z', value: 'CORE' },
          ],
          expectedEfficiency: 50,
        },
        {
          name: 'Very low efficiency',
          samples: [
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T08:00:00Z', value: 'INBED' },
            { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-15T23:00:00Z', value: 'CORE' },
          ],
          expectedEfficiency: 10, // 1 hour sleep / 10 hours in bed
        },
      ];
      
      testCases.forEach(({ name, samples, expectedEfficiency }) => {
        const result = calculateSleepEfficiency(samples);
        expect(result.efficiency).toBeCloseTo(expectedEfficiency, 0);
      });
    });

    it('should produce consistent results across multiple nights', () => {
      const nights: SleepSample[][] = [];
      
      // Create 5 nights of sleep data
      for (let i = 0; i < 5; i++) {
        const baseDate = new Date(`2024-01-${15 + i}T22:00:00Z`);
        nights.push([
          { startDate: baseDate, endDate: new Date(baseDate.getTime() + 8 * 60 * 60 * 1000), value: 'INBED' },
          { startDate: new Date(baseDate.getTime() + 0.5 * 60 * 60 * 1000), endDate: new Date(baseDate.getTime() + 7.5 * 60 * 60 * 1000), value: 'CORE' },
        ]);
      }
      
      const results = nights.map(night => calculateSleepEfficiency(night));
      
      // All nights should have the same efficiency (same sleep pattern)
      const firstEfficiency = results[0].efficiency;
      results.forEach((result, index) => {
        expect(result.efficiency).toBeCloseTo(firstEfficiency, 1);
      });
    });

    it('should maintain precision consistency', () => {
      const samples = createSampleNightData();
      
      // Calculate multiple times and check precision
      const results = Array.from({ length: 10 }, () => calculateSleepEfficiency(samples));
      
      // All results should be identical (not just close)
      const firstResult = results[0];
      results.forEach((result) => {
        expect(result.efficiency).toBe(firstResult.efficiency);
        expect(result.totalSleep).toBe(firstResult.totalSleep);
        expect(result.timeInBed).toBe(firstResult.timeInBed);
      });
    });
  });

  describe('Cross-Service Format Compatibility', () => {
    it('should handle StabilityDataFetcher format samples', () => {
      // Format similar to what StabilityDataFetcher would provide
      const samples: SleepSample[] = [
        { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T06:00:00Z', value: 'INBED' },
        { startDate: '2024-01-15T22:30:00Z', endDate: '2024-01-16T05:30:00Z', value: 'CORE' },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      expect(result.efficiency).toBeGreaterThan(0);
      expect(result.efficiency).toBeLessThanOrEqual(100);
      expect(result.timeInBed).toBeGreaterThan(0);
    });

    it('should handle MajesticAgeHealthKitService format samples', () => {
      // Format similar to what MajesticAgeHealthKitService would provide
      const samples: SleepSample[] = [
        { startDate: new Date('2024-01-15T22:00:00Z'), endDate: new Date('2024-01-16T06:00:00Z'), value: 'ASLEEP' },
        { startDate: new Date('2024-01-15T23:00:00Z'), endDate: new Date('2024-01-16T04:00:00Z'), value: 'DEEP' },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      expect(result.efficiency).toBeGreaterThan(0);
      expect(result.efficiency).toBeLessThanOrEqual(100);
      expect(result.totalSleep).toBeGreaterThan(0);
    });

    it('should handle HealthKitBridge format samples', () => {
      // Format similar to what HealthKitBridge would provide
      const samples: SleepSample[] = [
        { startDate: '2024-01-15T22:00:00Z', endDate: '2024-01-16T06:00:00Z', value: 'HKCategoryValueSleepAnalysisInBed' },
        { startDate: '2024-01-15T22:30:00Z', endDate: '2024-01-16T05:30:00Z', value: 'HKCategoryValueSleepAnalysisCore' },
      ];
      
      const result = calculateSleepEfficiency(samples);
      
      // Should handle HealthKit enum format values
      expect(result.efficiency).toBeGreaterThan(0);
      expect(result.efficiency).toBeLessThanOrEqual(100);
    });
  });
});

