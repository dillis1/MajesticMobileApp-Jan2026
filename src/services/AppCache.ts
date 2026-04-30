/**
 * AppCache — lightweight AsyncStorage wrapper for stale-while-revalidate.
 *
 * cacheGet returns:
 *   null                     → key has never been written (first open)
 *   { data, stale: false }   → TTL not exceeded
 *   { data, stale: true }    → TTL exceeded; caller shows data & refreshes in bg
 *
 * We never return null just because TTL expired — that would cause spinners on
 * every session after the first, defeating the purpose of caching.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

export interface CacheResult<T> {
  data: T;
  stale: boolean;
}

export async function cacheGet<T>(
  key: string,
  ttlMs: number,
): Promise<CacheResult<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const entry: CacheEntry<T> = JSON.parse(raw);
    const stale = Date.now() - entry.cachedAt > ttlMs;
    return { data: entry.data, stale };
  } catch {
    return null;
  }
}

export async function cacheSet<T>(key: string, data: T): Promise<void> {
  try {
    const entry: CacheEntry<T> = { data, cachedAt: Date.now() };
    await AsyncStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Non-fatal — worst case the next mount fetches live
  }
}

export async function cacheInvalidate(...keys: string[]): Promise<void> {
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    // Non-fatal
  }
}

/**
 * Remove every key in storage whose name starts with `prefix`.
 * Used for bulk invalidation of per-id caches (e.g. all system detail
 * caches after a lab upload).
 */
export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
  try {
    const all = await AsyncStorage.getAllKeys();
    const matching = all.filter(k => k.startsWith(prefix));
    if (matching.length > 0) await AsyncStorage.multiRemove(matching);
  } catch {
    // Non-fatal
  }
}

// Cache keys — single source of truth
export const CACHE_KEYS = {
  // Hub-level (one entry each)
  PROFILE_BASICS:      'cache:profile_basics',
  PERSONALIZED_RISKS:  'cache:personalized_risks',
  NEXT_TESTS:          'cache:next_tests',
  DASHBOARD:           'cache:dashboard',
  HEALTH_AREAS:        'cache:health_areas',
  SYMPTOMS:            'cache:symptoms',

  // Phase 2 — Health Profile + Lab Results screens
  HEALTH_PROFILE:      'cache:health_profile',
  LAB_UPLOADS:         'cache:lab_uploads',
  METRICS:             'cache:metrics',
  PENDING_SUGGESTIONS: 'cache:pending_suggestions',

  // Per-id detail caches — these are PREFIXES; append systemId or areaName.
  // Use the helper builders below to construct full keys safely.
  SYSTEM_DETAIL_PREFIX:        'cache:system_detail:',
  SYSTEM_SYMPTOMS_PREFIX:      'cache:system_symptoms:',
  SYSTEM_CONTEXT_PREFIX:       'cache:system_context:',
  SYSTEM_TRENDS_PREFIX:        'cache:system_trends:',
  HEALTH_AREA_DETAIL_PREFIX:   'cache:health_area_detail:',
} as const;

// Key builders — ensure consistent encoding for AsyncStorage safety
export const systemDetailKey       = (id: number) => `${CACHE_KEYS.SYSTEM_DETAIL_PREFIX}${id}`;
export const systemSymptomsKey     = (id: number) => `${CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX}${id}`;
export const systemContextKey      = (id: number) => `${CACHE_KEYS.SYSTEM_CONTEXT_PREFIX}${id}`;
export const systemTrendsKey       = (id: number) => `${CACHE_KEYS.SYSTEM_TRENDS_PREFIX}${id}`;
export const healthAreaDetailKey   = (areaName: string) =>
  `${CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX}${encodeURIComponent(areaName)}`;

// 24-hour TTL. Primary freshness mechanism is mutation-driven invalidation;
// TTL is a backstop for edge cases (reinstall, missed invalidation).
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
