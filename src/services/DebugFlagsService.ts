/**
 * Debug Flags Service
 *
 * Fetches per-user feature flags from anonymous_users.debug_flags at boot.
 * Provides synchronous flag access from anywhere in the app via a module-level
 * cache — no React state, no prop-drilling, zero cost on the hot path when flags
 * are false.
 *
 * Intentionally has NO dependency on AnalyticsService to avoid circular imports.
 * The debug_flags_snapshot event is emitted by AnonymousUserService.runBootstrap()
 * after calling fetchAndCache().
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// Same credentials as AnalyticsService — direct fetch, no env-var dependency.
const SUPABASE_URL = 'https://mbsymgpfrxrwajnoguve.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ic3ltZ3Bmcnhyd2Fqbm9ndXZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3MDgyOTYsImV4cCI6MjA4NTI4NDI5Nn0.YuWYzu0f0Aa14i2zqoPGBJTjuKWQ4fRXW5F_luyJj0w';

const FLAGS_STORAGE_KEY = '@majestic_debug_flags';
const FLAGS_REFRESHED_AT_KEY = '@majestic_debug_flags_refreshed_at';

// Module-level cache — populated by fetchAndCache(), readable synchronously thereafter.
let cachedFlags: Record<string, boolean> = {};

/**
 * Strict flag parser — only accepts literal `true` boolean values.
 * Rejects "true", 1, truthy strings, etc. to prevent accidental flag activation.
 */
function parseFlags(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) result[k] = true;
  }
  return result;
}

export const DebugFlagsService = {
  /**
   * Fetch debug_flags from Supabase for this user, populate the in-memory cache,
   * and persist to AsyncStorage for the cache fallback path.
   *
   * Returns { source }:
   *   'network' — live fetch succeeded; flags are current
   *   'cache'   — fetch failed; flags loaded from AsyncStorage (may be stale)
   *   'empty'   — both failed; cachedFlags reset to {}
   *
   * Never throws — all errors are caught.
   */
  async fetchAndCache(userId: string): Promise<{ source: 'network' | 'cache' | 'empty' }> {
    try {
      const url = `${SUPABASE_URL}/rest/v1/anonymous_users?id=eq.${userId}&select=debug_flags`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        },
      });

      if (res.ok) {
        const data: unknown = await res.json();
        const row = Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : null;
        const parsed = parseFlags(row?.debug_flags);
        cachedFlags = parsed;

        const flagsJson = JSON.stringify(parsed);
        await AsyncStorage.setItem(FLAGS_STORAGE_KEY, flagsJson).catch(() => {});
        await AsyncStorage.setItem(FLAGS_REFRESHED_AT_KEY, new Date().toISOString()).catch(() => {});

        return { source: 'network' };
      }
    } catch {
      // fall through to cache path
    }

    // Cache fallback
    try {
      const stored = await AsyncStorage.getItem(FLAGS_STORAGE_KEY);
      if (stored) {
        cachedFlags = parseFlags(JSON.parse(stored));
        return { source: 'cache' };
      }
    } catch {
      // fall through
    }

    cachedFlags = {};
    return { source: 'empty' };
  },

  /**
   * Synchronous flag check.
   * Returns true only if the flag was explicitly set to literal `true` in Supabase.
   * Zero cost when the flag is absent or false.
   */
  getFlag(name: string): boolean {
    return cachedFlags[name] === true;
  },

  /** Returns a shallow copy of all currently cached flags. */
  getAllFlags(): Record<string, boolean> {
    return { ...cachedFlags };
  },
};
