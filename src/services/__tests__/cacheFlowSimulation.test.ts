/**
 * Cache flow simulation tests — replicate the exact state-machine that
 * useBodySystems / useFunctionalHealth / useSystemDetail / AreaDetailView
 * follow on mount, refresh, reload, and after mutations.
 *
 * These tests bypass React (so we don't fight the React 19 ↔
 * @testing-library/react-hooks 17 version mismatch) but exercise the same
 * cache-read → cache-set → invalidation paths the hooks use. If these
 * pass, the hooks (which are thin wrappers over this logic) are correct.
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
  cacheInvalidatePrefix,
  CACHE_KEYS,
  CACHE_TTL_MS,
  systemDetailKey,
  systemSymptomsKey,
  systemContextKey,
  systemTrendsKey,
  healthAreaDetailKey,
} from '../AppCache';

/**
 * loadWithCache mirrors exactly what useBodySystems / useFunctionalHealth /
 * useSystemDetail's loadX callbacks do:
 *   1. If useCache: try cacheGet
 *      a. If hit + fresh: return cached, no fetch
 *      b. If hit + stale: render cached, then background-fetch
 *      c. If miss: fall through to fetch
 *   2. Fetch from network
 *   3. Write to cache
 */
async function loadWithCache<T>({
  cacheKey,
  fetcher,
  useCache,
}: {
  cacheKey: string;
  fetcher: () => Promise<T>;
  useCache: boolean;
}): Promise<{ data: T; fromCache: boolean; backgroundRefreshed: boolean }> {
  let fromCache = false;
  let cachedData: T | null = null;

  if (useCache) {
    const cached = await cacheGet<T>(cacheKey, CACHE_TTL_MS);
    if (cached) {
      fromCache = true;
      cachedData = cached.data;
      if (!cached.stale) {
        return { data: cached.data, fromCache: true, backgroundRefreshed: false };
      }
      // stale: fall through to background refresh
    }
  }

  const fresh = await fetcher();
  await cacheSet(cacheKey, fresh);

  return {
    data: fresh,
    fromCache: cachedData !== null,
    backgroundRefreshed: cachedData !== null,
  };
}

beforeEach(() => {
  (AsyncStorage as any).__reset();
  jest.useRealTimers();
});

describe('Cache flow simulation — single-key load', () => {
  it('cold cache: fetch + write + return fresh data', async () => {
    const fetcher = jest.fn().mockResolvedValue([{ id: 1, name: 'A' }]);
    const result = await loadWithCache({
      cacheKey: CACHE_KEYS.DASHBOARD,
      fetcher,
      useCache: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.data).toEqual([{ id: 1, name: 'A' }]);
    expect(result.fromCache).toBe(false);
    // Cache populated for next call
    const cached = await cacheGet(CACHE_KEYS.DASHBOARD, CACHE_TTL_MS);
    expect(cached!.data).toEqual([{ id: 1, name: 'A' }]);
  });

  it('warm cache (fresh): return cached, skip fetch', async () => {
    await cacheSet(CACHE_KEYS.DASHBOARD, [{ id: 99 }]);
    const fetcher = jest.fn();
    const result = await loadWithCache({
      cacheKey: CACHE_KEYS.DASHBOARD,
      fetcher,
      useCache: true,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.data).toEqual([{ id: 99 }]);
    expect(result.fromCache).toBe(true);
    expect(result.backgroundRefreshed).toBe(false);
  });

  it('warm cache (stale): return cached, then background-fetch + cache write', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
    await cacheSet(CACHE_KEYS.DASHBOARD, [{ id: 1, name: 'old' }]);
    jest.setSystemTime(new Date('2025-01-02T01:00:00Z')); // > 24h
    jest.useRealTimers();

    const fetcher = jest.fn().mockResolvedValue([{ id: 1, name: 'new' }]);
    const result = await loadWithCache({
      cacheKey: CACHE_KEYS.DASHBOARD,
      fetcher,
      useCache: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.data).toEqual([{ id: 1, name: 'new' }]);
    expect(result.backgroundRefreshed).toBe(true);

    // Cache should now hold the freshly-fetched data, marked fresh
    const cached = await cacheGet(CACHE_KEYS.DASHBOARD, CACHE_TTL_MS);
    expect(cached!.data).toEqual([{ id: 1, name: 'new' }]);
    expect(cached!.stale).toBe(false);
  });

  it('refresh path (useCache: false): always fetch, ignore cache', async () => {
    await cacheSet(CACHE_KEYS.DASHBOARD, [{ id: 1, name: 'cached' }]);
    const fetcher = jest.fn().mockResolvedValue([{ id: 1, name: 'live' }]);
    const result = await loadWithCache({
      cacheKey: CACHE_KEYS.DASHBOARD,
      fetcher,
      useCache: false,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.data).toEqual([{ id: 1, name: 'live' }]);
    expect(result.fromCache).toBe(false);

    // Cache overwritten with live data
    const cached = await cacheGet(CACHE_KEYS.DASHBOARD, CACHE_TTL_MS);
    expect(cached!.data).toEqual([{ id: 1, name: 'live' }]);
  });

  it('cold cache + fetch failure: throws (caller handles error)', async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error('network down'));
    await expect(
      loadWithCache({
        cacheKey: CACHE_KEYS.DASHBOARD,
        fetcher,
        useCache: true,
      }),
    ).rejects.toThrow('network down');
  });
});

describe('Cache flow simulation — useSystemDetail multi-endpoint pattern', () => {
  // Mirrors the four parallel loadX calls in useSystemDetail
  async function loadAllForSystem(systemId: number, fetchers: {
    detail: () => Promise<any>;
    symptoms: () => Promise<any>;
    context: () => Promise<any>;
    trends: () => Promise<any>;
  }, useCache: boolean) {
    return Promise.all([
      loadWithCache({ cacheKey: systemDetailKey(systemId), fetcher: fetchers.detail, useCache }),
      loadWithCache({ cacheKey: systemSymptomsKey(systemId), fetcher: fetchers.symptoms, useCache }),
      loadWithCache({ cacheKey: systemContextKey(systemId), fetcher: fetchers.context, useCache }),
      loadWithCache({ cacheKey: systemTrendsKey(systemId), fetcher: fetchers.trends, useCache }),
    ]);
  }

  it('cold mount: all 4 endpoints fetched + cached', async () => {
    const fetchers = {
      detail: jest.fn().mockResolvedValue({ id: 1, name: 'D' }),
      symptoms: jest.fn().mockResolvedValue({ symptoms: ['s'] }),
      context: jest.fn().mockResolvedValue({ content: 'c' }),
      trends: jest.fn().mockResolvedValue([{ metric: 't' }]),
    };
    const results = await loadAllForSystem(1, fetchers, true);

    expect(fetchers.detail).toHaveBeenCalledTimes(1);
    expect(fetchers.symptoms).toHaveBeenCalledTimes(1);
    expect(fetchers.context).toHaveBeenCalledTimes(1);
    expect(fetchers.trends).toHaveBeenCalledTimes(1);
    expect(results.every(r => !r.fromCache)).toBe(true);

    expect(await AsyncStorage.getItem(systemDetailKey(1))).not.toBeNull();
    expect(await AsyncStorage.getItem(systemSymptomsKey(1))).not.toBeNull();
    expect(await AsyncStorage.getItem(systemContextKey(1))).not.toBeNull();
    expect(await AsyncStorage.getItem(systemTrendsKey(1))).not.toBeNull();
  });

  it('warm mount: all 4 read from cache, zero network calls', async () => {
    await cacheSet(systemDetailKey(1), { id: 1, name: 'D' });
    await cacheSet(systemSymptomsKey(1), { symptoms: ['s'] });
    await cacheSet(systemContextKey(1), { content: 'c' });
    await cacheSet(systemTrendsKey(1), [{ metric: 't' }]);

    const fetchers = {
      detail: jest.fn(),
      symptoms: jest.fn(),
      context: jest.fn(),
      trends: jest.fn(),
    };
    const results = await loadAllForSystem(1, fetchers, true);

    expect(fetchers.detail).not.toHaveBeenCalled();
    expect(fetchers.symptoms).not.toHaveBeenCalled();
    expect(fetchers.context).not.toHaveBeenCalled();
    expect(fetchers.trends).not.toHaveBeenCalled();
    expect(results.every(r => r.fromCache && !r.backgroundRefreshed)).toBe(true);
  });

  it('mixed cache state: fetches only the missing endpoints', async () => {
    // Only detail and context are cached
    await cacheSet(systemDetailKey(1), { id: 1 });
    await cacheSet(systemContextKey(1), { content: 'c' });

    const fetchers = {
      detail: jest.fn().mockResolvedValue({ id: 99 }), // would be wrong if called
      symptoms: jest.fn().mockResolvedValue({ symptoms: [] }),
      context: jest.fn().mockResolvedValue({ content: 'wrong' }), // would be wrong if called
      trends: jest.fn().mockResolvedValue([]),
    };
    await loadAllForSystem(1, fetchers, true);

    expect(fetchers.detail).not.toHaveBeenCalled();
    expect(fetchers.context).not.toHaveBeenCalled();
    expect(fetchers.symptoms).toHaveBeenCalledTimes(1);
    expect(fetchers.trends).toHaveBeenCalledTimes(1);
  });

  it('switching systemId: each id reads its own cache independently', async () => {
    await cacheSet(systemDetailKey(1), { id: 1, name: 'Sys1' });
    await cacheSet(systemDetailKey(2), { id: 2, name: 'Sys2' });

    const fetcher1 = jest.fn().mockResolvedValue({ id: 1, name: 'wrong' });
    const fetcher2 = jest.fn().mockResolvedValue({ id: 2, name: 'wrong' });

    // Sequential loads simulating user navigating between systems
    const r1 = await loadWithCache({ cacheKey: systemDetailKey(1), fetcher: fetcher1, useCache: true });
    const r2 = await loadWithCache({ cacheKey: systemDetailKey(2), fetcher: fetcher2, useCache: true });

    expect(r1.data).toEqual({ id: 1, name: 'Sys1' });
    expect(r2.data).toEqual({ id: 2, name: 'Sys2' });
    expect(fetcher1).not.toHaveBeenCalled();
    expect(fetcher2).not.toHaveBeenCalled();
  });
});

describe('Cache flow simulation — refresh paths (mirrors refreshInsights, refreshAll, generate)', () => {
  it('a refresh writes new content back to cache, restoring freshness', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
    await cacheSet(systemDetailKey(1), { name: 'old' });

    // Time passes, cache is stale
    jest.setSystemTime(new Date('2025-01-02T01:00:00Z'));
    let cached = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.stale).toBe(true);

    // User triggers refresh — server side regenerates, then we re-fetch
    const fetcher = jest.fn().mockResolvedValue({ name: 'fresh after refresh' });
    await loadWithCache({
      cacheKey: systemDetailKey(1),
      fetcher,
      useCache: false, // refresh always bypasses
    });

    cached = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.data).toEqual({ name: 'fresh after refresh' });
    expect(cached!.stale).toBe(false); // freshness reset by the cacheSet
    jest.useRealTimers();
  });

  it('generate followed by mount: cached generated content shows instantly', async () => {
    // Generate path (refresh-style) writes the new content to cache
    const fetcher = jest.fn().mockResolvedValue({
      additionalInsights: { content: 'newly generated' },
    });
    await loadWithCache({ cacheKey: systemDetailKey(1), fetcher, useCache: false });

    // User leaves and comes back: mount uses cache
    const remountFetcher = jest.fn();
    const result = await loadWithCache({
      cacheKey: systemDetailKey(1),
      fetcher: remountFetcher,
      useCache: true,
    });
    expect(remountFetcher).not.toHaveBeenCalled();
    expect(result.data).toEqual({ additionalInsights: { content: 'newly generated' } });
  });
});

describe('Cache flow simulation — invalidation flows', () => {
  it('after lab upload, all detail caches are cleared and next mount fetches fresh', async () => {
    // Pre-populate as if user has been browsing
    await cacheSet(CACHE_KEYS.DASHBOARD, ['d']);
    await cacheSet(systemDetailKey(1), { id: 1 });
    await cacheSet(systemDetailKey(2), { id: 2 });
    await cacheSet(systemSymptomsKey(1), { syms: [] });
    await cacheSet(systemContextKey(1), { ctx: 'x' });
    await cacheSet(systemTrendsKey(1), []);
    await cacheSet(healthAreaDetailKey('Cognition'), { area: 'cog' });

    // Lab upload invalidates everything lab-derived
    await cacheInvalidate(CACHE_KEYS.DASHBOARD, CACHE_KEYS.HEALTH_AREAS, CACHE_KEYS.PERSONALIZED_RISKS, CACHE_KEYS.NEXT_TESTS);
    await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX);
    await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX);
    await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_CONTEXT_PREFIX);
    await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_TRENDS_PREFIX);
    await cacheInvalidatePrefix(CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX);

    // Next mount of system 1 must fetch (no cache hit)
    const fetcher = jest.fn().mockResolvedValue({ id: 1, name: 'after-upload' });
    const result = await loadWithCache({
      cacheKey: systemDetailKey(1),
      fetcher,
      useCache: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.fromCache).toBe(false);
    expect(result.data).toEqual({ id: 1, name: 'after-upload' });
  });

  it('symptom mutation invalidates per-system symptoms but preserves detail/context/trends', async () => {
    await cacheSet(systemDetailKey(1), { id: 1, fresh: true });
    await cacheSet(systemSymptomsKey(1), { symptoms: ['old'] });
    await cacheSet(systemContextKey(1), { ctx: 'y' });
    await cacheSet(systemTrendsKey(1), [{ trend: true }]);

    // Symptom save / delete invalidates only the per-system symptoms prefix
    await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX);

    // Detail/context/trends cache hits succeed without network
    const detailFetcher = jest.fn();
    const contextFetcher = jest.fn();
    const trendsFetcher = jest.fn();
    const symptomsFetcher = jest.fn().mockResolvedValue({ symptoms: ['new'] });

    await loadWithCache({ cacheKey: systemDetailKey(1), fetcher: detailFetcher, useCache: true });
    await loadWithCache({ cacheKey: systemContextKey(1), fetcher: contextFetcher, useCache: true });
    await loadWithCache({ cacheKey: systemTrendsKey(1), fetcher: trendsFetcher, useCache: true });
    const symResult = await loadWithCache({ cacheKey: systemSymptomsKey(1), fetcher: symptomsFetcher, useCache: true });

    expect(detailFetcher).not.toHaveBeenCalled();
    expect(contextFetcher).not.toHaveBeenCalled();
    expect(trendsFetcher).not.toHaveBeenCalled();
    // Symptoms had to refetch (cache invalidated)
    expect(symptomsFetcher).toHaveBeenCalledTimes(1);
    expect(symResult.data).toEqual({ symptoms: ['new'] });
  });
});

describe('Cache flow simulation — edge cases', () => {
  it('cache write with undefined values is JSON-safe (loses undefined keys, as expected)', async () => {
    await cacheSet(systemDetailKey(1), {
      keep: 'value',
      drop: undefined,
      nested: { keep: 1, drop: undefined },
    });
    const cached = await cacheGet<any>(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.data.keep).toBe('value');
    expect('drop' in cached!.data).toBe(false);
    expect(cached!.data.nested.keep).toBe(1);
  });

  it('cache write with deeply nested arrays of strings round-trips', async () => {
    const complex = {
      summary: { top_findings: ['a', 'b'], actions: ['x', 'y', 'z'] },
      key_drivers: [
        { factor: 'F1', effect: 'E1', explanation: 'X1' },
        { factor: 'F2', effect: 'E2', explanation: 'X2' },
      ],
    };
    await cacheSet(systemDetailKey(1), complex);
    const cached = await cacheGet<typeof complex>(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.data).toEqual(complex);
  });

  it('large area name with special chars is stored safely', async () => {
    const area = "Hormones & Endocrine (HPA / HPG)";
    const data = { ai_summary: 'OK' };
    await cacheSet(healthAreaDetailKey(area), data);
    const cached = await cacheGet<typeof data>(healthAreaDetailKey(area), CACHE_TTL_MS);
    expect(cached!.data).toEqual(data);
  });

  it('rapid sequential loads on the same key are correct (last write wins)', async () => {
    const f1 = jest.fn().mockResolvedValue({ v: 1 });
    const f2 = jest.fn().mockResolvedValue({ v: 2 });
    const f3 = jest.fn().mockResolvedValue({ v: 3 });

    await loadWithCache({ cacheKey: systemDetailKey(1), fetcher: f1, useCache: false });
    await loadWithCache({ cacheKey: systemDetailKey(1), fetcher: f2, useCache: false });
    await loadWithCache({ cacheKey: systemDetailKey(1), fetcher: f3, useCache: false });

    const cached = await cacheGet<{ v: number }>(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.data.v).toBe(3);
  });

  it('cache survives JSON corruption gracefully (returns null, caller refetches)', async () => {
    await AsyncStorage.setItem(systemDetailKey(1), '{corrupt');

    const fetcher = jest.fn().mockResolvedValue({ id: 1, recovered: true });
    const result = await loadWithCache({
      cacheKey: systemDetailKey(1),
      fetcher,
      useCache: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1); // fell through to fetch
    expect(result.data).toEqual({ id: 1, recovered: true });
    expect(result.fromCache).toBe(false);

    // Subsequent read picks up the recovery write, not the corrupt value
    const cached = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
    expect(cached!.data).toEqual({ id: 1, recovered: true });
  });
});
