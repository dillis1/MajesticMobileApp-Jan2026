/**
 * AppCache tests — verify stale-while-revalidate semantics.
 *
 * Critical contract:
 *   cacheGet returns null         → key missing entirely
 *   cacheGet returns { stale: false } → fresh
 *   cacheGet returns { stale: true }  → expired but data still returned
 *
 * Never returning null on TTL expiry is the whole point — it's what avoids
 * spinners on every session after the first.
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
    getAllKeys: jest.fn(() => Promise.resolve(Object.keys(store))),
    __store: store,
  };
});

import {
  cacheGet,
  cacheSet,
  cacheInvalidate,
  cacheInvalidatePrefix,
  CACHE_KEYS,
  CACHE_TTL_MS,
  systemDetailKey,
  systemSymptomsKey,
  systemContextKey,
  systemTrendsKey,
  healthAreaDetailKey,
} from '../AppCache';

const TTL = 60_000;

beforeEach(() => {
  // Reset the underlying store between tests
  const store = (AsyncStorage as any).__store;
  Object.keys(store).forEach(k => delete store[k]);
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('AppCache', () => {
  describe('cacheGet', () => {
    it('returns null when key has never been written', async () => {
      const result = await cacheGet('missing-key', TTL);
      expect(result).toBeNull();
    });

    it('returns { stale: false } for fresh data', async () => {
      await cacheSet('fresh-key', { hello: 'world' });
      const result = await cacheGet<{ hello: string }>('fresh-key', TTL);
      expect(result).not.toBeNull();
      expect(result!.data).toEqual({ hello: 'world' });
      expect(result!.stale).toBe(false);
    });

    it('returns { stale: true } when TTL has expired but data still present', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet('expiring-key', [1, 2, 3]);

      // Advance time past TTL
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z').getTime() + TTL + 1000);

      const result = await cacheGet<number[]>('expiring-key', TTL);
      expect(result).not.toBeNull();
      expect(result!.data).toEqual([1, 2, 3]); // data still returned
      expect(result!.stale).toBe(true);
    });

    it('returns null gracefully when stored JSON is corrupt', async () => {
      await AsyncStorage.setItem('corrupt-key', '{not valid json');
      const result = await cacheGet('corrupt-key', TTL);
      expect(result).toBeNull();
    });

    it('preserves complex nested data structures', async () => {
      const complex = {
        risks: [{ diseaseName: 'X', rank: 1, drivers: [{ factor: 'Y' }] }],
        meta: { generatedAt: '2025-01-01' },
      };
      await cacheSet('complex-key', complex);
      const result = await cacheGet<typeof complex>('complex-key', TTL);
      expect(result!.data).toEqual(complex);
    });
  });

  describe('cacheSet', () => {
    it('writes data with timestamp wrapper', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-06-15T12:00:00Z'));
      await cacheSet('ts-key', 'value');

      const raw = await AsyncStorage.getItem('ts-key');
      const parsed = JSON.parse(raw!);
      expect(parsed.data).toBe('value');
      expect(parsed.cachedAt).toBe(new Date('2025-06-15T12:00:00Z').getTime());
    });

    it('overwrites existing values', async () => {
      await cacheSet('overwrite-key', 'first');
      await cacheSet('overwrite-key', 'second');
      const result = await cacheGet<string>('overwrite-key', TTL);
      expect(result!.data).toBe('second');
    });

    it('does not throw if AsyncStorage rejects', async () => {
      (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
      await expect(cacheSet('fail-key', 'value')).resolves.toBeUndefined();
    });
  });

  describe('cacheInvalidate', () => {
    it('removes a single key', async () => {
      await cacheSet('drop-key', 'value');
      await cacheInvalidate('drop-key');
      const result = await cacheGet('drop-key', TTL);
      expect(result).toBeNull();
    });

    it('removes multiple keys at once', async () => {
      await cacheSet('a', 1);
      await cacheSet('b', 2);
      await cacheSet('c', 3);
      await cacheInvalidate('a', 'b');

      expect(await cacheGet('a', TTL)).toBeNull();
      expect(await cacheGet('b', TTL)).toBeNull();
      expect((await cacheGet<number>('c', TTL))!.data).toBe(3);
    });

    it('does not throw when invalidating non-existent keys', async () => {
      await expect(cacheInvalidate('never-existed')).resolves.toBeUndefined();
    });
  });

  describe('CACHE_KEYS constants', () => {
    it('exports the six hub-level cache keys', () => {
      expect(CACHE_KEYS.PROFILE_BASICS).toBe('cache:profile_basics');
      expect(CACHE_KEYS.PERSONALIZED_RISKS).toBe('cache:personalized_risks');
      expect(CACHE_KEYS.NEXT_TESTS).toBe('cache:next_tests');
      expect(CACHE_KEYS.DASHBOARD).toBe('cache:dashboard');
      expect(CACHE_KEYS.HEALTH_AREAS).toBe('cache:health_areas');
      expect(CACHE_KEYS.SYMPTOMS).toBe('cache:symptoms');
    });

    it('exports the five per-id detail prefixes', () => {
      expect(CACHE_KEYS.SYSTEM_DETAIL_PREFIX).toBe('cache:system_detail:');
      expect(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX).toBe('cache:system_symptoms:');
      expect(CACHE_KEYS.SYSTEM_CONTEXT_PREFIX).toBe('cache:system_context:');
      expect(CACHE_KEYS.SYSTEM_TRENDS_PREFIX).toBe('cache:system_trends:');
      expect(CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX).toBe('cache:health_area_detail:');
    });

    it('TTL is 24 hours', () => {
      expect(CACHE_TTL_MS).toBe(24 * 60 * 60 * 1000);
    });
  });

  describe('key builders', () => {
    it('systemDetailKey appends id', () => {
      expect(systemDetailKey(1)).toBe('cache:system_detail:1');
      expect(systemDetailKey(42)).toBe('cache:system_detail:42');
    });

    it('systemSymptomsKey, systemContextKey, systemTrendsKey use distinct prefixes', () => {
      expect(systemSymptomsKey(7)).toBe('cache:system_symptoms:7');
      expect(systemContextKey(7)).toBe('cache:system_context:7');
      expect(systemTrendsKey(7)).toBe('cache:system_trends:7');
    });

    it('healthAreaDetailKey URL-encodes the area name (handles spaces and special chars)', () => {
      expect(healthAreaDetailKey('Cognition')).toBe('cache:health_area_detail:Cognition');
      expect(healthAreaDetailKey('Heart Health')).toBe('cache:health_area_detail:Heart%20Health');
      expect(healthAreaDetailKey('Hormones & Endocrine'))
        .toBe('cache:health_area_detail:Hormones%20%26%20Endocrine');
    });

    it('keys for different ids do not collide', () => {
      expect(systemDetailKey(1)).not.toBe(systemDetailKey(2));
      expect(systemSymptomsKey(1)).not.toBe(systemDetailKey(1));
    });
  });

  describe('cacheInvalidatePrefix', () => {
    it('removes all keys matching the prefix', async () => {
      await cacheSet(systemDetailKey(1), { id: 1 });
      await cacheSet(systemDetailKey(2), { id: 2 });
      await cacheSet(systemDetailKey(3), { id: 3 });
      // Unrelated key should be preserved
      await cacheSet(CACHE_KEYS.DASHBOARD, ['unrelated']);

      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX);

      expect(await cacheGet(systemDetailKey(1), TTL)).toBeNull();
      expect(await cacheGet(systemDetailKey(2), TTL)).toBeNull();
      expect(await cacheGet(systemDetailKey(3), TTL)).toBeNull();
      // Dashboard should NOT have been touched
      expect(await cacheGet(CACHE_KEYS.DASHBOARD, TTL)).not.toBeNull();
    });

    it('does not affect keys with similar but non-matching prefixes', async () => {
      await cacheSet(systemDetailKey(1), { id: 1 });
      await cacheSet(systemSymptomsKey(1), { syms: [] });
      await cacheSet(systemContextKey(1), { ctx: 'x' });

      // Invalidate ONLY the system_detail prefix
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX);

      expect(await cacheGet(systemDetailKey(1), TTL)).toBeNull();
      // Symptoms and context should be untouched (different prefixes)
      expect(await cacheGet(systemSymptomsKey(1), TTL)).not.toBeNull();
      expect(await cacheGet(systemContextKey(1), TTL)).not.toBeNull();
    });

    it('is a no-op when no keys match', async () => {
      await cacheSet(CACHE_KEYS.DASHBOARD, ['x']);
      await expect(
        cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX),
      ).resolves.toBeUndefined();
      expect(await cacheGet(CACHE_KEYS.DASHBOARD, TTL)).not.toBeNull();
    });

    it('handles URL-encoded area names in health_area_detail prefix', async () => {
      await cacheSet(healthAreaDetailKey('Cognition'), { name: 'Cognition' });
      await cacheSet(healthAreaDetailKey('Heart Health'), { name: 'Heart Health' });

      await cacheInvalidatePrefix(CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX);

      expect(await cacheGet(healthAreaDetailKey('Cognition'), TTL)).toBeNull();
      expect(await cacheGet(healthAreaDetailKey('Heart Health'), TTL)).toBeNull();
    });
  });
});
