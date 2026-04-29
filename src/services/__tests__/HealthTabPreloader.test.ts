/**
 * HealthTabPreloader tests — verify cooldown debounce and skip-fresh behaviour.
 *
 * The preloader uses module-level cooldown state, so we use jest.isolateModules
 * for tests that need a fresh module instance.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    getItem: jest.fn((k: string) => Promise.resolve(store[k] ?? null)),
    setItem: jest.fn((k: string, v: string) => {
      store[k] = v;
      return Promise.resolve();
    }),
    multiRemove: jest.fn((keys: string[]) => {
      keys.forEach(k => delete store[k]);
      return Promise.resolve();
    }),
    __store: store,
    __reset: () => {
      Object.keys(store).forEach(k => delete store[k]);
    },
  };
});

const mockProfile = jest.fn();
const mockPersonalized = jest.fn();
const mockNextTests = jest.fn();
const mockDashboard = jest.fn();
const mockHealthAreas = jest.fn();
const mockSymptoms = jest.fn();

jest.mock('../TopRisksService', () => ({
  fetchProfileBasics: () => mockProfile(),
  fetchPersonalizedRisks: () => mockPersonalized(),
  fetchNextTests: () => mockNextTests(),
}));
jest.mock('../BodySystemsService', () => ({
  fetchDashboard: () => mockDashboard(),
}));
jest.mock('../FunctionalHealthService', () => ({
  fetchHealthAreas: () => mockHealthAreas(),
}));
jest.mock('../SymptomsService', () => ({
  listSymptoms: () => mockSymptoms(),
}));

// Helper that gives each test a fresh preloader (cooldown reset).
// isolateModules creates a separate module registry per call so the
// module-level `lastRanAt` starts as null for every test.
function freshPreloader(): typeof import('../HealthTabPreloader') {
  let mod!: typeof import('../HealthTabPreloader');
  jest.isolateModules(() => {
    mod = require('../HealthTabPreloader');
  });
  return mod;
}

beforeEach(() => {
  jest.clearAllMocks();
  (AsyncStorage as any).__reset();
  mockProfile.mockResolvedValue({ age: 40, sex: 'male' });
  mockPersonalized.mockResolvedValue({ risks: [] });
  mockNextTests.mockResolvedValue({ top3: [], top10: [] });
  mockDashboard.mockResolvedValue({ dashboard: [{ id: 1 }] });
  mockHealthAreas.mockResolvedValue({ areas: [{ id: 'a' }] });
  mockSymptoms.mockResolvedValue([{ id: 1, symptom: 'fatigue' }]);
});

describe('HealthTabPreloader', () => {
  it('fetches all six Category B endpoints in parallel on first call', async () => {
    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();

    expect(mockProfile).toHaveBeenCalledTimes(1);
    expect(mockPersonalized).toHaveBeenCalledTimes(1);
    expect(mockNextTests).toHaveBeenCalledTimes(1);
    expect(mockDashboard).toHaveBeenCalledTimes(1);
    expect(mockHealthAreas).toHaveBeenCalledTimes(1);
    expect(mockSymptoms).toHaveBeenCalledTimes(1);
  });

  it('does not re-fetch on second call within cooldown window', async () => {
    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();
    jest.clearAllMocks();

    await preloadHealthTabData();

    expect(mockProfile).not.toHaveBeenCalled();
    expect(mockPersonalized).not.toHaveBeenCalled();
    expect(mockDashboard).not.toHaveBeenCalled();
  });

  it('writes results to AsyncStorage under expected cache keys', async () => {
    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();

    const dashboard = await AsyncStorage.getItem('cache:dashboard');
    expect(dashboard).not.toBeNull();
    expect(JSON.parse(dashboard!).data).toEqual([{ id: 1 }]);

    const areas = await AsyncStorage.getItem('cache:health_areas');
    expect(JSON.parse(areas!).data).toEqual([{ id: 'a' }]);

    const symptoms = await AsyncStorage.getItem('cache:symptoms');
    expect(JSON.parse(symptoms!).data).toEqual([{ id: 1, symptom: 'fatigue' }]);
  });

  it('does not cache empty profile basics', async () => {
    mockProfile.mockResolvedValue({});
    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();

    const profile = await AsyncStorage.getItem('cache:profile_basics');
    expect(profile).toBeNull();
  });

  it('caches profile when it has age but no sex', async () => {
    mockProfile.mockResolvedValue({ age: 30 });
    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();

    const profile = await AsyncStorage.getItem('cache:profile_basics');
    expect(profile).not.toBeNull();
    expect(JSON.parse(profile!).data).toEqual({ age: 30 });
  });

  it('survives one fetch failing — uses Promise.allSettled', async () => {
    mockDashboard.mockRejectedValue(new Error('network down'));
    const { preloadHealthTabData } = freshPreloader();

    await expect(preloadHealthTabData()).resolves.toBeUndefined();

    const symptoms = await AsyncStorage.getItem('cache:symptoms');
    expect(symptoms).not.toBeNull();
    const dashboard = await AsyncStorage.getItem('cache:dashboard');
    expect(dashboard).toBeNull();
  });

  it('skips fetches that already have fresh cache entries', async () => {
    // Pre-populate dashboard cache as fresh
    const fresh = { data: [{ id: 99 }], cachedAt: Date.now() };
    await AsyncStorage.setItem('cache:dashboard', JSON.stringify(fresh));

    const { preloadHealthTabData } = freshPreloader();
    await preloadHealthTabData();

    // Dashboard should NOT have been fetched — it's already fresh
    expect(mockDashboard).not.toHaveBeenCalled();
    // Others still fetched
    expect(mockSymptoms).toHaveBeenCalledTimes(1);
  });
});
