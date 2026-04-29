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
    __store: store,
  };
});

import { cacheGet, cacheSet, cacheInvalidate, CACHE_KEYS, CACHE_TTL_MS } from '../AppCache';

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
    it('exports the six expected cache keys', () => {
      expect(CACHE_KEYS.PROFILE_BASICS).toBe('cache:profile_basics');
      expect(CACHE_KEYS.PERSONALIZED_RISKS).toBe('cache:personalized_risks');
      expect(CACHE_KEYS.NEXT_TESTS).toBe('cache:next_tests');
      expect(CACHE_KEYS.DASHBOARD).toBe('cache:dashboard');
      expect(CACHE_KEYS.HEALTH_AREAS).toBe('cache:health_areas');
      expect(CACHE_KEYS.SYMPTOMS).toBe('cache:symptoms');
    });

    it('TTL is 24 hours', () => {
      expect(CACHE_TTL_MS).toBe(24 * 60 * 60 * 1000);
    });
  });
});
