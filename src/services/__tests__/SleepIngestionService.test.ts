import {
  classifySource,
  selectPrioritySource,
  deduplicateSamples,
  ingestSleepSamples,
  getSelectedSource,
  SourceType,
} from '../SleepIngestionService';
import { HealthKitSample } from '../HealthKitBridge';

describe('SleepIngestionService', () => {
  // Helper to create mock samples
  const createSample = (
    stage: string,
    startDate: Date,
    endDate: Date,
    sourceName: string = 'Apple Watch'
  ): HealthKitSample => ({
    value: stage,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    sourceRevision: {
      source: { name: sourceName },
    },
  } as HealthKitSample);

  describe('classifySource', () => {
    it('should classify Apple Watch correctly', () => {
      const sample = createSample('ASLEEP', new Date(), new Date(), 'Apple Watch');
      expect(classifySource(sample)).toBe('APPLE_WATCH');
    });

    it('should classify Oura Ring correctly', () => {
      const sample = createSample('ASLEEP', new Date(), new Date(), 'Oura');
      expect(classifySource(sample)).toBe('OURA_RING');
    });

    it('should classify AutoSleep as THIRD_PARTY', () => {
      const sample = createSample('ASLEEP', new Date(), new Date(), 'AutoSleep');
      expect(classifySource(sample)).toBe('THIRD_PARTY');
    });

    it('should classify inferred sleep correctly', () => {
      const sample = {
        value: 'ASLEEP',
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString(),
        // No sourceRevision = inferred
      } as HealthKitSample;
      expect(classifySource(sample)).toBe('APPLE_INFERRED');
    });
  });

  describe('selectPrioritySource', () => {
    it('should select Apple Watch over other sources', () => {
      const baseDate = new Date();
      const appleWatch = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Apple Watch');
      const oura = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Oura');
      const autoSleep = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'AutoSleep');

      const result = selectPrioritySource([appleWatch, oura, autoSleep]);
      expect(result.length).toBe(1);
      expect(result[0]).toBe(appleWatch);
    });

    it('should select Oura when Apple Watch is not present', () => {
      const baseDate = new Date();
      const oura = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Oura');
      const autoSleep = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'AutoSleep');

      const result = selectPrioritySource([oura, autoSleep]);
      expect(result.length).toBe(1);
      expect(result[0]).toBe(oura);
    });

    it('should return all samples if only one source', () => {
      const baseDate = new Date();
      const sample1 = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Apple Watch');
      const sample2 = createSample('DEEP', new Date(baseDate.getTime() + 3600000), new Date(baseDate.getTime() + 7200000), 'Apple Watch');

      const result = selectPrioritySource([sample1, sample2]);
      expect(result.length).toBe(2);
    });
  });

  describe('deduplicateSamples', () => {
    it('should remove contained samples', () => {
      const baseDate = new Date();
      const outer = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 8 * 3600000), 'Apple Watch');
      const inner = createSample('ASLEEP', new Date(baseDate.getTime() + 3600000), new Date(baseDate.getTime() + 2 * 3600000), 'Apple Watch');

      const result = deduplicateSamples([outer, inner]);
      expect(result.length).toBe(1);
      expect(result[0]).toBe(outer);
    });

    it('should keep non-overlapping samples', () => {
      const baseDate = new Date();
      const sample1 = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 4 * 3600000), 'Apple Watch');
      const sample2 = createSample('ASLEEP', new Date(baseDate.getTime() + 5 * 3600000), new Date(baseDate.getTime() + 8 * 3600000), 'Apple Watch');

      const result = deduplicateSamples([sample1, sample2]);
      expect(result.length).toBe(2);
    });
  });

  describe('ingestSleepSamples', () => {
    it('should select priority source and deduplicate', () => {
      const baseDate = new Date();
      const appleWatch = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Apple Watch');
      const oura = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Oura');
      const autoSleep = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'AutoSleep');

      const result = ingestSleepSamples([appleWatch, oura, autoSleep]);
      expect(result.length).toBe(1);
      expect(result[0]).toBe(appleWatch);
    });

    it('should return empty array for empty input', () => {
      const result = ingestSleepSamples([]);
      expect(result.length).toBe(0);
    });

    it('should handle single source correctly', () => {
      const baseDate = new Date();
      const sample = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Apple Watch');
      const result = ingestSleepSamples([sample]);
      expect(result.length).toBe(1);
    });
  });

  describe('getSelectedSource', () => {
    it('should return the selected source type', () => {
      const baseDate = new Date();
      const appleWatch = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Apple Watch');
      const oura = createSample('ASLEEP', baseDate, new Date(baseDate.getTime() + 3600000), 'Oura');

      expect(getSelectedSource([appleWatch, oura])).toBe('APPLE_WATCH');
      expect(getSelectedSource([oura])).toBe('OURA_RING');
    });

    it('should return null for empty array', () => {
      expect(getSelectedSource([])).toBeNull();
    });
  });
});






