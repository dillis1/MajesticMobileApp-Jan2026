/**
 * populationRisksLocal tests — verify client-side port matches server logic.
 *
 * The server's getPopulationRisks() in services/riskWorkbook.js is the source
 * of truth. These tests check the same shape, normalisation, sort order, and
 * fallback behaviour the server provides.
 */

import { getPopulationRisksLocal } from '../populationRisksLocal';

describe('getPopulationRisksLocal', () => {
  describe('exact range match', () => {
    it('returns top 10 risks for Male age 45 (40-49 range)', () => {
      const result = getPopulationRisksLocal(45, 'male');
      expect(result.risks).toHaveLength(10);
      expect(result.risks[0].rank).toBe(1);
      expect(result.risks[9].rank).toBe(10);
      expect(result.risks[0].ageRange).toBe('40-49');
    });

    it('returns top 10 risks for Female age 65 (60-69 range)', () => {
      const result = getPopulationRisksLocal(65, 'female');
      expect(result.risks).toHaveLength(10);
      expect(result.risks[0].ageRange).toBe('60-69');
    });

    it('matches at the lower bound of a range (age = age_min)', () => {
      const result = getPopulationRisksLocal(40, 'male');
      expect(result.risks[0].ageRange).toBe('40-49');
    });

    it('matches at the upper bound of a range (age = age_max)', () => {
      const result = getPopulationRisksLocal(49, 'male');
      expect(result.risks[0].ageRange).toBe('40-49');
    });

    it('returns risks sorted ascending by rank', () => {
      const result = getPopulationRisksLocal(50, 'female');
      const ranks = result.risks.map(r => r.rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });
  });

  describe('sex normalisation', () => {
    it('handles "male" lowercase', () => {
      const result = getPopulationRisksLocal(45, 'male');
      expect(result.risks).toHaveLength(10);
    });

    it('handles "MALE" uppercase', () => {
      const result = getPopulationRisksLocal(45, 'MALE');
      expect(result.risks).toHaveLength(10);
    });

    it('handles "Male" mixed case', () => {
      const result = getPopulationRisksLocal(45, 'Male');
      expect(result.risks).toHaveLength(10);
    });

    it('produces identical results regardless of input case', () => {
      const lower = getPopulationRisksLocal(45, 'male');
      const upper = getPopulationRisksLocal(45, 'MALE');
      const mixed = getPopulationRisksLocal(45, 'Male');
      expect(lower).toEqual(upper);
      expect(upper).toEqual(mixed);
    });
  });

  describe('age fallback (out of range)', () => {
    it('falls back to highest range for very old age', () => {
      const result = getPopulationRisksLocal(110, 'male');
      expect(result.risks.length).toBeGreaterThan(0);
      // Workbook tops out at 90-99, so 110 should fall back to that
      expect(result.risks[0].ageRange).toBe('90-99');
    });

    it('falls back to lowest range for very young age', () => {
      const result = getPopulationRisksLocal(5, 'female');
      expect(result.risks.length).toBeGreaterThan(0);
      // Workbook starts at 10-19, so 5 should fall back to that
      expect(result.risks[0].ageRange).toBe('10-19');
    });

    it('still sorts fallback results by rank', () => {
      const result = getPopulationRisksLocal(110, 'male');
      const ranks = result.risks.map(r => r.rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });
  });

  describe('unknown sex', () => {
    it('returns empty array (not throw) for unknown sex', () => {
      // Server throws for unknown sex; client returns empty so UI handles gracefully
      const result = getPopulationRisksLocal(45, 'other');
      expect(result.risks).toEqual([]);
    });
  });

  describe('response shape', () => {
    it('returns object with risks array', () => {
      const result = getPopulationRisksLocal(45, 'male');
      expect(result).toHaveProperty('risks');
      expect(Array.isArray(result.risks)).toBe(true);
    });

    it('each risk has diseaseName, rank, ageRange', () => {
      const result = getPopulationRisksLocal(45, 'male');
      for (const r of result.risks) {
        expect(typeof r.diseaseName).toBe('string');
        expect(typeof r.rank).toBe('number');
        expect(typeof r.ageRange).toBe('string');
        expect(r.diseaseName.length).toBeGreaterThan(0);
        expect(r.rank).toBeGreaterThanOrEqual(1);
        expect(r.rank).toBeLessThanOrEqual(10);
      }
    });

    it('ageRange format is "min-max"', () => {
      const result = getPopulationRisksLocal(45, 'male');
      for (const r of result.risks) {
        expect(r.ageRange).toMatch(/^\d+-\d+$/);
      }
    });
  });

  describe('data coverage', () => {
    it('returns 10 ranked diseases for every standard age decade', () => {
      const ages = [15, 25, 35, 45, 55, 65, 75, 85, 95];
      for (const age of ages) {
        const m = getPopulationRisksLocal(age, 'male');
        const f = getPopulationRisksLocal(age, 'female');
        expect(m.risks.length).toBe(10);
        expect(f.risks.length).toBe(10);
      }
    });

    it('male and female top risks differ at age 50 (validates data integrity)', () => {
      // Just verify the data isn't accidentally identical for both sexes
      const m = getPopulationRisksLocal(50, 'male');
      const f = getPopulationRisksLocal(50, 'female');
      const mNames = m.risks.map(r => r.diseaseName).join(',');
      const fNames = f.risks.map(r => r.diseaseName).join(',');
      // They share many diseases but the order differs — the joined string
      // shouldn't be exactly equal if rank order is different
      expect(mNames === fNames).toBe(false);
    });
  });
});
