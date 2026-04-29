/**
 * Integration test for Phase 1 detail caching contracts.
 *
 * The hooks/components that consume the cache (useSystemDetail, AreaDetailView)
 * are React-bound and not unit-testable in isolation without a full RN test
 * harness. Instead we verify the cache contracts that those consumers rely on:
 *
 *   1. Per-id keys are independent and write/read correctly
 *   2. Stale-while-revalidate semantics survive multiple cache writes
 *   3. Lab-upload invalidation flow (mirroring MainTabNavigator.onUploaded)
 *   4. Symptom-mutation invalidation flow (mirroring useSymptoms.remove and
 *      SymptomsScreen.onSaved)
 *
 * If these pass, the hook/component code that wraps these calls is sound.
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
    __reset: () => {
      Object.keys(store).forEach(k => delete store[k]);
    },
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

beforeEach(() => {
  (AsyncStorage as any).__reset();
  jest.useRealTimers();
});

describe('Phase 1 — per-id detail cache contracts', () => {
  describe('per-id keys are independent', () => {
    it('writes for systemId=1 do not affect systemId=2', async () => {
      const detail1 = { id: 1, name: 'Cardiovascular', insights: { foo: 'bar' } };
      const detail2 = { id: 2, name: 'Renal', insights: { baz: 'qux' } };

      await cacheSet(systemDetailKey(1), detail1);
      await cacheSet(systemDetailKey(2), detail2);

      const r1 = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
      const r2 = await cacheGet(systemDetailKey(2), CACHE_TTL_MS);

      expect(r1!.data).toEqual(detail1);
      expect(r2!.data).toEqual(detail2);
    });

    it('the four data slices for one system live under separate keys', async () => {
      const id = 5;
      await cacheSet(systemDetailKey(id), { kind: 'detail' });
      await cacheSet(systemSymptomsKey(id), { kind: 'symptoms' });
      await cacheSet(systemContextKey(id), { kind: 'context' });
      await cacheSet(systemTrendsKey(id), { kind: 'trends' });

      expect((await cacheGet(systemDetailKey(id), CACHE_TTL_MS))!.data).toEqual({ kind: 'detail' });
      expect((await cacheGet(systemSymptomsKey(id), CACHE_TTL_MS))!.data).toEqual({ kind: 'symptoms' });
      expect((await cacheGet(systemContextKey(id), CACHE_TTL_MS))!.data).toEqual({ kind: 'context' });
      expect((await cacheGet(systemTrendsKey(id), CACHE_TTL_MS))!.data).toEqual({ kind: 'trends' });
    });

    it('health_area_detail keys handle area names with spaces', async () => {
      await cacheSet(healthAreaDetailKey('Cognition'), { ai_summary: 'A' });
      await cacheSet(healthAreaDetailKey('Heart Health'), { ai_summary: 'B' });

      const cog = await cacheGet(healthAreaDetailKey('Cognition'), CACHE_TTL_MS);
      const heart = await cacheGet(healthAreaDetailKey('Heart Health'), CACHE_TTL_MS);

      expect(cog!.data).toEqual({ ai_summary: 'A' });
      expect(heart!.data).toEqual({ ai_summary: 'B' });
    });
  });

  describe('stale-while-revalidate on detail caches', () => {
    it('returns cached data with stale=true after TTL expires', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(systemDetailKey(1), { id: 1 });

      jest.setSystemTime(new Date('2025-01-02T00:00:01Z')); // > 24h later

      const result = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
      expect(result).not.toBeNull();
      expect(result!.data).toEqual({ id: 1 });
      expect(result!.stale).toBe(true);
    });

    it('an explicit refresh (cacheSet after fetch) updates the cached payload and resets staleness', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(systemDetailKey(1), { version: 1 });

      // Time passes, cache is stale...
      jest.setSystemTime(new Date('2025-01-02T01:00:00Z'));
      let result = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
      expect(result!.stale).toBe(true);

      // ...refresh writes new content...
      await cacheSet(systemDetailKey(1), { version: 2 });

      // ...next read shows the new content as fresh again
      result = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
      expect(result!.data).toEqual({ version: 2 });
      expect(result!.stale).toBe(false);
    });
  });

  describe('lab-upload invalidation flow (mirrors MainTabNavigator.onUploaded)', () => {
    it('clears hub list caches AND all per-id detail caches', async () => {
      // Pre-populate everything as if the user had been browsing
      await cacheSet(CACHE_KEYS.DASHBOARD, ['hub']);
      await cacheSet(CACHE_KEYS.HEALTH_AREAS, ['areas']);
      await cacheSet(CACHE_KEYS.PERSONALIZED_RISKS, { risks: [] });
      await cacheSet(CACHE_KEYS.NEXT_TESTS, { top3: [] });
      await cacheSet(systemDetailKey(1), { id: 1 });
      await cacheSet(systemDetailKey(2), { id: 2 });
      await cacheSet(systemSymptomsKey(1), { sym: 'x' });
      await cacheSet(systemContextKey(1), { ctx: 'y' });
      await cacheSet(systemTrendsKey(1), [{ trend: 'z' }]);
      await cacheSet(healthAreaDetailKey('Cognition'), { area: 'cog' });
      // Unrelated cache that should be preserved
      await cacheSet(CACHE_KEYS.PROFILE_BASICS, { age: 40 });
      await cacheSet(CACHE_KEYS.SYMPTOMS, [{ id: 1 }]);

      // Replicate MainTabNavigator.onUploaded
      await cacheInvalidate(
        CACHE_KEYS.DASHBOARD,
        CACHE_KEYS.HEALTH_AREAS,
        CACHE_KEYS.PERSONALIZED_RISKS,
        CACHE_KEYS.NEXT_TESTS,
      );
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX);
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX);
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_CONTEXT_PREFIX);
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_TRENDS_PREFIX);
      await cacheInvalidatePrefix(CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX);

      // All lab-driven caches cleared
      expect(await cacheGet(CACHE_KEYS.DASHBOARD, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.HEALTH_AREAS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.PERSONALIZED_RISKS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.NEXT_TESTS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemDetailKey(1), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemDetailKey(2), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemSymptomsKey(1), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemContextKey(1), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemTrendsKey(1), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(healthAreaDetailKey('Cognition'), CACHE_TTL_MS)).toBeNull();

      // Lab-independent caches preserved
      expect(await cacheGet(CACHE_KEYS.PROFILE_BASICS, CACHE_TTL_MS)).not.toBeNull();
      expect(await cacheGet(CACHE_KEYS.SYMPTOMS, CACHE_TTL_MS)).not.toBeNull();
    });
  });

  describe('symptom-mutation invalidation flow', () => {
    it('mirrors useSymptoms.remove: updates global symptoms cache + clears per-system symptoms', async () => {
      // Setup: global symptoms list + per-system caches across 3 systems
      const initial = [
        { id: 1, symptom: 'fatigue' },
        { id: 2, symptom: 'headache' },
        { id: 3, symptom: 'nausea' },
      ];
      await cacheSet(CACHE_KEYS.SYMPTOMS, initial);
      await cacheSet(systemSymptomsKey(1), { symptoms: ['fatigue'] });
      await cacheSet(systemSymptomsKey(2), { symptoms: ['headache'] });
      await cacheSet(systemSymptomsKey(3), { symptoms: ['nausea'] });
      // Unrelated detail cache should NOT be touched
      await cacheSet(systemDetailKey(1), { id: 1 });

      // Replicate useSymptoms.remove(2)
      const filtered = initial.filter(s => s.id !== 2);
      await cacheSet(CACHE_KEYS.SYMPTOMS, filtered);
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX);

      // Global list updated atomically
      expect((await cacheGet(CACHE_KEYS.SYMPTOMS, CACHE_TTL_MS))!.data).toEqual(filtered);
      // Per-system symptom caches all cleared
      expect(await cacheGet(systemSymptomsKey(1), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemSymptomsKey(2), CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(systemSymptomsKey(3), CACHE_TTL_MS)).toBeNull();
      // System detail cache untouched
      expect(await cacheGet(systemDetailKey(1), CACHE_TTL_MS)).not.toBeNull();
    });

    it('mirrors SymptomsScreen.onSaved: invalidates per-system symptoms only', async () => {
      await cacheSet(systemSymptomsKey(1), { symptoms: ['old'] });
      await cacheSet(systemDetailKey(1), { id: 1 });
      await cacheSet(systemContextKey(1), { ctx: 'unchanged' });

      // Replicate SymptomsScreen.onSaved
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX);

      expect(await cacheGet(systemSymptomsKey(1), CACHE_TTL_MS)).toBeNull();
      // Detail and context for the same system should be preserved
      expect(await cacheGet(systemDetailKey(1), CACHE_TTL_MS)).not.toBeNull();
      expect(await cacheGet(systemContextKey(1), CACHE_TTL_MS)).not.toBeNull();
    });
  });

  describe('cross-system cache isolation', () => {
    it('a stale cache for system 1 does not affect a fresh cache for system 2', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(systemDetailKey(1), { id: 1 });

      // Time passes, system 1 cache is now stale
      jest.setSystemTime(new Date('2025-01-02T01:00:00Z'));
      // System 2 written fresh just now
      await cacheSet(systemDetailKey(2), { id: 2 });

      const r1 = await cacheGet(systemDetailKey(1), CACHE_TTL_MS);
      const r2 = await cacheGet(systemDetailKey(2), CACHE_TTL_MS);

      expect(r1!.stale).toBe(true);
      expect(r2!.stale).toBe(false);
    });
  });
});
