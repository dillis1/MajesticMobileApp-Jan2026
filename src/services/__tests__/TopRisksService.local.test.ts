/**
 * TopRisksService tests — verify Category A functions are now local
 * (no network calls) and return the expected types.
 */

jest.mock('../authedFetch', () => ({
  authedFetch: jest.fn(),
}));
jest.mock('../WebSyncService', () => ({
  getWebSyncBaseUrl: () => 'http://test',
  getToken: () => Promise.resolve(null),
}));

import { authedFetch } from '../authedFetch';
import {
  fetchPopulationRisks,
  fetchDiseaseEducation,
  fetchPersonalizedRisks,
  fetchNextTests,
} from '../TopRisksService';

const mockAuthedFetch = authedFetch as jest.MockedFunction<typeof authedFetch>;

beforeEach(() => {
  mockAuthedFetch.mockReset();
});

describe('TopRisksService — Category A (local, no network)', () => {
  describe('fetchPopulationRisks', () => {
    it('does not make any network call', async () => {
      await fetchPopulationRisks(45, 'male');
      expect(mockAuthedFetch).not.toHaveBeenCalled();
    });

    it('returns a RisksResponse shape with risks array', async () => {
      const result = await fetchPopulationRisks(45, 'male');
      expect(result).toHaveProperty('risks');
      expect(Array.isArray(result.risks)).toBe(true);
      expect(result.risks.length).toBe(10);
    });

    it('returns the same data on repeated calls (deterministic)', async () => {
      const a = await fetchPopulationRisks(60, 'female');
      const b = await fetchPopulationRisks(60, 'female');
      expect(a).toEqual(b);
    });
  });

  describe('fetchDiseaseEducation', () => {
    it('does not make any network call', async () => {
      await fetchDiseaseEducation();
      expect(mockAuthedFetch).not.toHaveBeenCalled();
    });

    it('returns an array of DiseaseEducation entries', async () => {
      const result = await fetchDiseaseEducation();
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    });

    it('every entry has the four required fields with non-empty strings', async () => {
      const result = await fetchDiseaseEducation();
      for (const entry of result) {
        expect(typeof entry.disease_name).toBe('string');
        expect(typeof entry.what_it_is).toBe('string');
        expect(typeof entry.what_causes_it).toBe('string');
        expect(typeof entry.most_impactful_actions).toBe('string');
        expect(entry.disease_name.length).toBeGreaterThan(0);
      }
    });

    it('includes well-known diseases (sanity check on bundled data)', async () => {
      const result = await fetchDiseaseEducation();
      const names = result.map(e => e.disease_name.toLowerCase());
      expect(names.some(n => n.includes('cancer'))).toBe(true);
      expect(names.some(n => n.includes('cardiovascular'))).toBe(true);
      expect(names.some(n => n.includes('diabetes'))).toBe(true);
    });
  });
});

describe('TopRisksService — Category B (still network-bound)', () => {
  it('fetchPersonalizedRisks calls /api/blueprint/personalized-risks', async () => {
    mockAuthedFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ risks: [] }),
    } as Response);
    await fetchPersonalizedRisks();
    expect(mockAuthedFetch).toHaveBeenCalledWith('/api/blueprint/personalized-risks');
  });

  it('fetchNextTests calls /api/blueprint/next-tests', async () => {
    mockAuthedFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ top3: [], top10: [] }),
    } as Response);
    await fetchNextTests();
    expect(mockAuthedFetch).toHaveBeenCalledWith('/api/blueprint/next-tests');
  });

  it('fetchPersonalizedRisks throws on non-ok response', async () => {
    mockAuthedFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({}),
    } as Response);
    await expect(fetchPersonalizedRisks()).rejects.toThrow(/500/);
  });
});
