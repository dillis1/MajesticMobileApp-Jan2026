/**
 * HealthTabPreloader — fires on Health Hub mount to warm Category B caches.
 *
 * HealthHubScreen remounts every time the user navigates back to the hub, so
 * we use a module-level cooldown (5 min) to avoid redundant fetches.
 *
 * All fetches run in parallel via Promise.allSettled — one failure doesn't
 * block the others. Errors are silently swallowed; the hook layer handles
 * fetching and error state if the cache is still empty when the user taps.
 */

import { cacheGet, cacheSet, CACHE_KEYS, CACHE_TTL_MS } from './AppCache';
import {
  fetchProfileBasics,
  fetchPersonalizedRisks,
  fetchNextTests,
} from './TopRisksService';
import { fetchDashboard } from './BodySystemsService';
import { fetchHealthAreas } from './FunctionalHealthService';
import { listSymptoms } from './SymptomsService';

const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
let lastRanAt: number | null = null;

export async function preloadHealthTabData(): Promise<void> {
  const now = Date.now();
  if (lastRanAt !== null && now - lastRanAt < COOLDOWN_MS) return;
  lastRanAt = now;

  await Promise.allSettled([
    prefetch(CACHE_KEYS.PROFILE_BASICS, async () => {
      const data = await fetchProfileBasics();
      // Only cache if we got actual profile data
      return data.age || data.sex ? data : null;
    }),
    prefetch(CACHE_KEYS.PERSONALIZED_RISKS, fetchPersonalizedRisks),
    prefetch(CACHE_KEYS.NEXT_TESTS, fetchNextTests),
    prefetch(CACHE_KEYS.DASHBOARD, async () => {
      const res = await fetchDashboard();
      return res.dashboard ?? [];
    }),
    prefetch(CACHE_KEYS.HEALTH_AREAS, async () => {
      const res = await fetchHealthAreas();
      return res.areas ?? [];
    }),
    prefetch(CACHE_KEYS.SYMPTOMS, listSymptoms),
  ]);
}

async function prefetch<T>(
  key: string,
  fetcher: () => Promise<T | null>,
): Promise<void> {
  try {
    // Skip if already fresh (avoid redundant network calls on back-nav within cooldown)
    const cached = await cacheGet<T>(key, CACHE_TTL_MS);
    if (cached && !cached.stale) return;

    const data = await fetcher();
    if (data !== null && data !== undefined) {
      await cacheSet(key, data);
    }
  } catch {
    // Non-fatal — hook layer handles uncached state
  }
}
