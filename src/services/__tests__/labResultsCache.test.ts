/**
 * Phase 2 Lab Results cache contract tests.
 *
 * Covers the three caches: lab_uploads, metrics, pending_suggestions.
 * Mirrors the simulation pattern from cacheFlowSimulation.test.ts.
 *
 * Includes:
 *   - Cold/warm/stale flows for each key
 *   - Lab-upload invalidation flow (mirrors MainTabNavigator.onUploaded)
 *   - LabReviewScreen.submit invalidation flow (processing-complete +
 *     suggestion mutation)
 *   - Multi-key cache isolation
 *   - Module-cache layering for pending_suggestions
 *     (write order: AsyncStorage first, then module)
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
} from '../AppCache';

// Module cache simulation: a plain ref. In production these are module
// variables in LabResultsService. The contract under test is the layering:
// AsyncStorage write happens FIRST; only on success do we update the module.
let MODULE_PENDING: any = null;
const setModulePending = (v: any) => { MODULE_PENDING = v; };
const resetModulePending = () => { MODULE_PENDING = null; };

let MODULE_UPLOADS: any = null;
const setModuleUploads = (v: any) => { MODULE_UPLOADS = v; };
const resetModuleUploads = () => { MODULE_UPLOADS = null; };

beforeEach(() => {
  (AsyncStorage as any).__reset();
  resetModulePending();
  resetModuleUploads();
  jest.useRealTimers();
});

const uploadsFixture = {
  uploads: [
    { id: 1, processing_status: 'completed', filename: 'a.pdf' },
    { id: 2, processing_status: 'processing', filename: 'b.pdf' },
  ],
};
const metricsFixture = { metrics: [{ name: 'LDL', value: 100 }] };
const pendingFixture = {
  pending_suggestions: [{ id: 1, status: 'pending' }],
};

describe('Lab Results cache contracts', () => {
  describe('lab_uploads', () => {
    it('cold cache: fetches and writes', async () => {
      const fetcher = jest.fn().mockResolvedValue(uploadsFixture);

      const hit = await cacheGet(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS);
      expect(hit).toBeNull();

      const data = await fetcher();
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, data);

      const cached = await cacheGet<typeof uploadsFixture>(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS);
      expect(cached!.data).toEqual(uploadsFixture);
    });

    it('warm cache fresh: returns immediately, skip fetch', async () => {
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      const hit = await cacheGet<typeof uploadsFixture>(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS);
      expect(hit!.stale).toBe(false);
      expect(hit!.data.uploads).toHaveLength(2);
    });

    it('preserves processing_status field for UI rendering', async () => {
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      const hit = await cacheGet<typeof uploadsFixture>(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS);
      // Critical: ContributingTestsCard renders status chip from this field.
      // Cache must round-trip the value cleanly.
      const processing = hit!.data.uploads.find(u => u.processing_status === 'processing');
      expect(processing).toBeDefined();
      expect(processing!.processing_status).toBe('processing');
    });
  });

  describe('metrics', () => {
    it('cold cache: fetches and writes', async () => {
      await cacheSet(CACHE_KEYS.METRICS, metricsFixture);
      const cached = await cacheGet<typeof metricsFixture>(CACHE_KEYS.METRICS, CACHE_TTL_MS);
      expect(cached!.data).toEqual(metricsFixture);
    });

    it('stale cache: returns data with stale=true', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      await cacheSet(CACHE_KEYS.METRICS, metricsFixture);
      jest.setSystemTime(new Date('2025-01-02T01:00:00Z'));

      const cached = await cacheGet(CACHE_KEYS.METRICS, CACHE_TTL_MS);
      expect(cached!.stale).toBe(true);
      expect(cached!.data).toEqual(metricsFixture);
    });
  });

  describe('pending_suggestions: module + AsyncStorage layering', () => {
    it('write order: AsyncStorage first, then module cache only on success', async () => {
      // Successful write: both layers update
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
      setModulePending(pendingFixture);

      const cached = await cacheGet<typeof pendingFixture>(
        CACHE_KEYS.PENDING_SUGGESTIONS,
        CACHE_TTL_MS,
      );
      expect(cached!.data).toEqual(pendingFixture);
      expect(MODULE_PENDING).toEqual(pendingFixture);
    });

    it('write order: AsyncStorage failure prevents module update', async () => {
      // Pre-existing module state (e.g. from earlier session)
      const earlier = { pending_suggestions: [{ id: 99, status: 'pending' }] };
      setModulePending(earlier);

      // Simulate the layering: try AsyncStorage first, only update module on success
      let asyncSucceeded = false;
      try {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
        // cacheSet swallows errors but the set itself was rejected internally
        // We need to verify by checking actual storage:
        const stored = await AsyncStorage.getItem(CACHE_KEYS.PENDING_SUGGESTIONS);
        if (stored) {
          asyncSucceeded = true;
          setModulePending(pendingFixture);
        }
      } catch {
        // No-op
      }

      // AsyncStorage write was rejected → module should still hold OLD data
      expect(asyncSucceeded).toBe(false);
      expect(MODULE_PENDING).toEqual(earlier);
    });

    it('mount seeds from AsyncStorage when module cache is empty (post-restart)', async () => {
      // Simulate fresh app launch: module empty, AsyncStorage has data from prior session
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
      resetModulePending(); // module fresh after restart

      // Mount logic: read AsyncStorage, populate module
      const hit = await cacheGet<typeof pendingFixture>(
        CACHE_KEYS.PENDING_SUGGESTIONS,
        CACHE_TTL_MS,
      );
      if (hit) setModulePending(hit.data);

      expect(MODULE_PENDING).toEqual(pendingFixture);
    });

    it('reset clears only module cache, not AsyncStorage', async () => {
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
      setModulePending(pendingFixture);

      // Module reset (e.g. mid-session, from MainTabNavigator.onUploaded)
      resetModulePending();

      // AsyncStorage still holds the data
      expect(MODULE_PENDING).toBeNull();
      const stillCached = await cacheGet(CACHE_KEYS.PENDING_SUGGESTIONS, CACHE_TTL_MS);
      expect(stillCached).not.toBeNull();
    });
  });

  describe('lab-upload invalidation flow (MainTabNavigator.onUploaded)', () => {
    it('clears all three Phase 2 lab caches plus module caches', async () => {
      // Pre-populate everything as if user had been browsing
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      await cacheSet(CACHE_KEYS.METRICS, metricsFixture);
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
      setModuleUploads(uploadsFixture);
      setModulePending(pendingFixture);
      // Unrelated cache that should be preserved
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, { sex: 'Male' });

      // Replicate MainTabNavigator.onUploaded
      await cacheInvalidate(
        CACHE_KEYS.LAB_UPLOADS,
        CACHE_KEYS.METRICS,
        CACHE_KEYS.PENDING_SUGGESTIONS,
      );
      resetModuleUploads();
      resetModulePending();

      // All three lab caches cleared (AsyncStorage + module)
      expect(await cacheGet(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.METRICS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.PENDING_SUGGESTIONS, CACHE_TTL_MS)).toBeNull();
      expect(MODULE_UPLOADS).toBeNull();
      expect(MODULE_PENDING).toBeNull();

      // Health profile cache preserved (unrelated to upload)
      expect(await cacheGet(CACHE_KEYS.HEALTH_PROFILE, CACHE_TTL_MS)).not.toBeNull();
    });
  });

  describe('LabReviewScreen.submit invalidation flow', () => {
    it('clears the same three lab caches as upload (review is processing-complete signal + suggestion mutation)', async () => {
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      await cacheSet(CACHE_KEYS.METRICS, metricsFixture);
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);
      setModuleUploads(uploadsFixture);
      setModulePending(pendingFixture);

      // Replicate LabReviewScreen.submit invalidation
      await cacheInvalidate(
        CACHE_KEYS.METRICS,
        CACHE_KEYS.LAB_UPLOADS,
        CACHE_KEYS.PENDING_SUGGESTIONS,
      );
      resetModuleUploads();
      resetModulePending();

      expect(await cacheGet(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.METRICS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.PENDING_SUGGESTIONS, CACHE_TTL_MS)).toBeNull();
      expect(MODULE_UPLOADS).toBeNull();
      expect(MODULE_PENDING).toBeNull();
    });
  });

  describe('multi-key cache isolation', () => {
    it('invalidating LAB_UPLOADS does not affect METRICS or PENDING_SUGGESTIONS', async () => {
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      await cacheSet(CACHE_KEYS.METRICS, metricsFixture);
      await cacheSet(CACHE_KEYS.PENDING_SUGGESTIONS, pendingFixture);

      await cacheInvalidate(CACHE_KEYS.LAB_UPLOADS);

      expect(await cacheGet(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS)).toBeNull();
      expect(await cacheGet(CACHE_KEYS.METRICS, CACHE_TTL_MS)).not.toBeNull();
      expect(await cacheGet(CACHE_KEYS.PENDING_SUGGESTIONS, CACHE_TTL_MS)).not.toBeNull();
    });

    it('lab caches are isolated from system_detail prefix wipes', async () => {
      await cacheSet(CACHE_KEYS.LAB_UPLOADS, uploadsFixture);
      await cacheSet(`${CACHE_KEYS.SYSTEM_DETAIL_PREFIX}1`, { id: 1 });

      // Lab upload also wipes system_detail prefix — verify lab caches survive
      await cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX);

      expect(await cacheGet(CACHE_KEYS.LAB_UPLOADS, CACHE_TTL_MS)).not.toBeNull();
      expect(await cacheGet(`${CACHE_KEYS.SYSTEM_DETAIL_PREFIX}1`, CACHE_TTL_MS)).toBeNull();
    });
  });

  describe('Phase 2 CACHE_KEYS exports', () => {
    it('exports the four new logical keys', () => {
      expect(CACHE_KEYS.HEALTH_PROFILE).toBe('cache:health_profile');
      expect(CACHE_KEYS.LAB_UPLOADS).toBe('cache:lab_uploads');
      expect(CACHE_KEYS.METRICS).toBe('cache:metrics');
      expect(CACHE_KEYS.PENDING_SUGGESTIONS).toBe('cache:pending_suggestions');
    });
  });
});
