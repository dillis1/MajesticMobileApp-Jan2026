/**
 * Phase 2 healthProfileCache contract tests.
 *
 * Mirrors the simulation pattern from cacheFlowSimulation.test.ts —
 * exercises the cache state-machine that useHealthProfile follows on mount,
 * save, and refresh, including:
 *   - Cold cache → fetch + write
 *   - Warm cache (fresh) → render, skip fetch
 *   - Warm cache (stale) → render + background refresh
 *   - Save direct write (Path A — discovery 5 confirmed shape match)
 *   - Save success + cache write failure → recovery semantics (stale within
 *     TTL, no background refresh fires, pull-to-refresh recovers)
 *   - profile_basics invalidation on save
 */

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
    getAllKeys: jest.fn(() => Promise.resolve(Object.keys(store))),
    __store: store,
    __reset: () => {
      Object.keys(store).forEach(k => delete store[k]);
    },
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cacheGet,
  cacheSet,
  cacheInvalidate,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../AppCache';

const profileFixture = {
  sex: 'Male',
  dateOfBirth: '1980-01-01',
  heightIn: 70,
  weightLb: 180,
  preferredUnitSystem: 'US',
  countryOfResidence: 'US',
  ethnicity: 'White',
  smoker: false,
  packsPerWeek: null,
  alcoholDrinksPerWeek: 5,
  pregnant: null,
  pregnancyStartDate: null,
  cyclePhase: null,
  familyHeart: false,
  familyDiabetes: false,
  familyCancer: false,
  familyStroke: false,
  highBloodPressure: false,
  chronicConditions: [],
  allergies: [],
  medications: [],
};

beforeEach(() => {
  (AsyncStorage as any).__reset();
  jest.useRealTimers();
});

/**
 * loadHealthProfile mirrors useHealthProfile.load() at the cache layer.
 * Excludes React state setters; just verifies the cache contract.
 */
async function loadHealthProfile({
  fetcher,
  useCache,
}: {
  fetcher: () => Promise<typeof profileFixture>;
  useCache: boolean;
}): Promise<{ data: typeof profileFixture; fromCache: boolean; backgroundRefreshed: boolean }> {
  let cachedData: typeof profileFixture | null = null;

  if (useCache) {
    const hit = await cacheGet<typeof profileFixture>(
      CACHE_KEYS.HEALTH_PROFILE,
      CACHE_TTL_MS,
    );
    if (hit) {
      cachedData = hit.data;
      if (!hit.stale) {
        return { data: hit.data, fromCache: true, backgroundRefreshed: false };
      }
    }
  }

  const fresh = await fetcher();
  await cacheSet(CACHE_KEYS.HEALTH_PROFILE, fresh).catch(() => {});

  return {
    data: fresh,
    fromCache: cachedData !== null,
    backgroundRefreshed: cachedData !== null,
  };
}

/**
 * saveHealthProfile mirrors useHealthProfile.save() at the cache layer.
 * Path A: writes save response directly to cache.
 */
async function saveHealthProfile(
  saveResponse: typeof profileFixture,
): Promise<{ savedToCache: boolean; profileBasicsInvalidated: boolean }> {
  let savedToCache = false;
  let profileBasicsInvalidated = false;

  try {
    await cacheSet(CACHE_KEYS.HEALTH_PROFILE, saveResponse);
    savedToCache = true;
  } catch {
    // Non-fatal
  }

  try {
    await cacheInvalidate(CACHE_KEYS.PROFILE_BASICS);
    profileBasicsInvalidated = true;
  } catch {
    // Non-fatal
  }

  return { savedToCache, profileBasicsInvalidated };
}

describe('Health Profile cache contracts', () => {
  describe('mount cache flow', () => {
    it('cold cache: fetches profile and writes to cache', async () => {
      const fetcher = jest.fn().mockResolvedValue(profileFixture);
      const result = await loadHealthProfile({ fetcher, useCache: true });

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.data).toEqual(profileFixture);
      expect(result.fromCache).toBe(false);

      // Cache populated for next mount
      const cached = await cacheGet(CACHE_KEYS.HEALTH_PROFILE, CACHE_TTL_MS);
      expect(cached!.data).toEqual(profileFixture);
    });

    it('warm cache (fresh): renders cached, skips fetch', async () => {
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, profileFixture);
      const fetcher = jest.fn();
      const result = await loadHealthProfile({ fetcher, useCache: true });

      expect(fetcher).not.toHaveBeenCalled();
      expect(result.data).toEqual(profileFixture);
      expect(result.fromCache).toBe(true);
      expect(result.backgroundRefreshed).toBe(false);
    });

    it('warm cache (stale): returns cached + background fetches and overwrites', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, { ...profileFixture, dateOfBirth: 'old' });
      jest.setSystemTime(new Date('2025-01-02T01:00:00Z')); // > 24h
      jest.useRealTimers();

      const fetcher = jest.fn().mockResolvedValue({ ...profileFixture, dateOfBirth: 'new' });
      const result = await loadHealthProfile({ fetcher, useCache: true });

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.data.dateOfBirth).toBe('new');
      expect(result.backgroundRefreshed).toBe(true);

      const cached = await cacheGet<typeof profileFixture>(
        CACHE_KEYS.HEALTH_PROFILE,
        CACHE_TTL_MS,
      );
      expect(cached!.data.dateOfBirth).toBe('new');
      expect(cached!.stale).toBe(false);
    });

    it('refresh path (useCache: false): always fetches and overwrites cache', async () => {
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, { ...profileFixture, dateOfBirth: 'cached' });
      const fetcher = jest.fn().mockResolvedValue({ ...profileFixture, dateOfBirth: 'live' });
      const result = await loadHealthProfile({ fetcher, useCache: false });

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.data.dateOfBirth).toBe('live');
      expect(result.fromCache).toBe(false);
    });
  });

  describe('save flow (Path A — direct write)', () => {
    it('save response writes directly to cache, invalidates profile_basics', async () => {
      // Pre-populate profile_basics from a prior session
      await cacheSet(CACHE_KEYS.PROFILE_BASICS, { age: 40, sex: 'Male' });

      const updated = { ...profileFixture, dateOfBirth: '1990-05-15' };
      const result = await saveHealthProfile(updated);

      expect(result.savedToCache).toBe(true);
      expect(result.profileBasicsInvalidated).toBe(true);

      // Cache holds the save response (no fetch needed on next mount)
      const cached = await cacheGet<typeof profileFixture>(
        CACHE_KEYS.HEALTH_PROFILE,
        CACHE_TTL_MS,
      );
      expect(cached!.data).toEqual(updated);

      // profile_basics is gone — useTopRisks will refetch on next mount
      const basics = await cacheGet(CACHE_KEYS.PROFILE_BASICS, CACHE_TTL_MS);
      expect(basics).toBeNull();
    });

    it('save followed by mount: instant render from cache, no fetch', async () => {
      const updated = { ...profileFixture, dateOfBirth: '1990-05-15' };
      await saveHealthProfile(updated);

      const fetcher = jest.fn();
      const result = await loadHealthProfile({ fetcher, useCache: true });

      expect(fetcher).not.toHaveBeenCalled();
      expect(result.data).toEqual(updated);
      expect(result.fromCache).toBe(true);
    });
  });

  describe('save failure modes', () => {
    it('save success + cache write failure: cache holds prior data, NO background refresh fires within TTL', async () => {
      // Prior cached profile (within TTL).
      // Keep fake timers active for the entire test — switching to real timers
      // mid-test would make Date.now() jump from the mocked 2025 to actual
      // current time, blowing past TTL and falsely triggering a refresh.
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, { ...profileFixture, dateOfBirth: 'pre-save' });

      // Simulate AsyncStorage.setItem rejecting once (the save's cache write fails)
      (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));

      // Save attempts to write the new profile but fails
      await saveHealthProfile({ ...profileFixture, dateOfBirth: 'post-save' });

      // Move time forward but stay within TTL (1 hour later); fake timers active
      jest.setSystemTime(new Date('2025-01-01T01:00:00Z'));

      // Next mount reads cache — data is the PRE-SAVE version
      // and staleness check returns false (fresh-by-TTL)
      const fetcher = jest.fn().mockResolvedValue({ ...profileFixture, dateOfBirth: 'should-not-fetch' });
      const result = await loadHealthProfile({ fetcher, useCache: true });

      // Critical: NO background refresh fired because cache is fresh-by-TTL
      // even though it's stale-by-content. User sees pre-save data until TTL
      // expires (24h) or pull-to-refresh.
      expect(fetcher).not.toHaveBeenCalled();
      expect(result.data.dateOfBirth).toBe('pre-save');
      expect(result.fromCache).toBe(true);
      expect(result.backgroundRefreshed).toBe(false);

      jest.useRealTimers();
    });

    it('save success + cache write failure: pull-to-refresh recovers', async () => {
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, { ...profileFixture, dateOfBirth: 'pre-save' });

      // Simulate save's cache write failing
      (AsyncStorage.setItem as jest.Mock).mockImplementationOnce((k: string, v: string) => {
        if (k === CACHE_KEYS.HEALTH_PROFILE) return Promise.reject(new Error('disk full'));
        const store = (AsyncStorage as any).__store;
        store[k] = v;
        return Promise.resolve();
      });
      await saveHealthProfile({ ...profileFixture, dateOfBirth: 'post-save' });

      // User triggers pull-to-refresh — load with useCache: false
      const fetcher = jest.fn().mockResolvedValue({ ...profileFixture, dateOfBirth: 'live' });
      const result = await loadHealthProfile({ fetcher, useCache: false });

      // Pull-to-refresh recovers: fetches fresh and writes successfully
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.data.dateOfBirth).toBe('live');
    });
  });

  describe('cross-cache isolation', () => {
    it('health_profile invalidation does not affect unrelated caches', async () => {
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, profileFixture);
      await cacheSet(CACHE_KEYS.DASHBOARD, ['unrelated']);
      await cacheSet(CACHE_KEYS.SYMPTOMS, [{ id: 1 }]);

      await cacheInvalidate(CACHE_KEYS.HEALTH_PROFILE);

      expect(await cacheGet(CACHE_KEYS.HEALTH_PROFILE, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.DASHBOARD, CACHE_TTL_MS)).not.toBeNull();
      expect(await cacheGet(CACHE_KEYS.SYMPTOMS, CACHE_TTL_MS)).not.toBeNull();
    });
  });
});
