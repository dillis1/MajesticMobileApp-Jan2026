/**
 * Anonymous User Service
 *
 * Establishes stable anonymous identity on first launch and syncs install
 * metadata + session activity to the anonymous_users Supabase table.
 * Runs without authentication — no login required.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import AnalyticsService from './AnalyticsService';
import { DebugFlagsService } from './DebugFlagsService';

// Same credentials as AnalyticsService — direct fetch, no env-var dependency.
// getSupabaseClient() returns null in this app because process.env is not populated.
const SUPABASE_URL = 'https://mbsymgpfrxrwajnoguve.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ic3ltZ3Bmcnhyd2Fqbm9ndXZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3MDgyOTYsImV4cCI6MjA4NTI4NDI5Nn0.YuWYzu0f0Aa14i2zqoPGBJTjuKWQ4fRXW5F_luyJj0w';
const ANON_USERS_URL = `${SUPABASE_URL}/rest/v1/anonymous_users`;

const SUPABASE_HEADERS = {
  'Content-Type': 'application/json',
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
};

const APP_VERSION: string = require('../../package.json').version;

// ============================================================================
// AsyncStorage keys
// ============================================================================

const KEYS = {
  USER_ID:           '@majestic_user_id',
  USERNAME:          '@majestic_username',
  INSTALL_TIMESTAMP: '@majestic_install_timestamp',
  SESSION_COUNT:     '@majestic_session_count',
};

// ============================================================================
// UUID helpers
// ============================================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function randomUUID(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = (n: number) => Math.floor(n).toString(16).padStart(2, '0');
  const r = () => (Math.random() * 0x100000000) >>> 0;
  return `${hex(r())}${hex(r())}-${hex(r())}-4${hex((r() >>> 4) & 0x0fff)}-${hex((r() >>> 2) & 0x3fff | 0x8000)}-${hex(r())}${hex(r())}${hex(r())}`;
}

// ============================================================================
// Username generation  (<adjective>-<animal>-<number>)
// ============================================================================

const ADJECTIVES = [
  'calm', 'silver', 'quiet', 'swift', 'bright', 'clear', 'cold', 'dark',
  'deep', 'fast', 'firm', 'flat', 'free', 'full', 'gray', 'green',
  'hard', 'keen', 'kind', 'light', 'long', 'low', 'mild', 'neat',
  'new', 'old', 'pure', 'rare', 'slim', 'soft',
];

const ANIMALS = [
  'otter', 'falcon', 'panda', 'crane', 'elk', 'owl', 'lynx', 'seal',
  'wolf', 'wren', 'hawk', 'dove', 'bear', 'fawn', 'frog', 'lark',
  'mole', 'kite', 'gull', 'heron', 'ibis', 'mink', 'newt', 'pike',
  'rook', 'teal', 'vole', 'yak', 'bison', 'carp',
];

function generateUsername(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const num = Math.floor(Math.random() * 900) + 100; // 100–999
  return `${adj}-${animal}-${num}`;
}

// ============================================================================
// DeviceInfo — react-native-device-info is now linked after pod install.
// Safe wrappers in case the module is unavailable in future environments.
// ============================================================================

function safeGetModel(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('react-native-device-info').getModel() ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function safeGetSystemVersion(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('react-native-device-info').getSystemVersion() ?? '';
  } catch {
    return '';
  }
}

// ============================================================================
// Identity helpers
// ============================================================================

/**
 * Returns the stable anonymous UUID.
 * Delegates to AnalyticsService.getUserId() which owns the migration logic
 * from the legacy anon_<uuid> format to a clean UUID.
 */
async function getOrCreateUserId(): Promise<string> {
  return AnalyticsService.getUserId();
}

async function getOrCreateUsername(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(KEYS.USERNAME);
    if (stored) return stored;
    const username = generateUsername();
    await AsyncStorage.setItem(KEYS.USERNAME, username);
    return username;
  } catch {
    return generateUsername(); // non-persistent fallback; acceptable
  }
}

async function getOrCreateInstallTimestamp(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(KEYS.INSTALL_TIMESTAMP);
    if (stored) return stored;
    const now = new Date().toISOString();
    await AsyncStorage.setItem(KEYS.INSTALL_TIMESTAMP, now);
    return now;
  } catch {
    return new Date().toISOString();
  }
}

async function incrementSessionCount(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SESSION_COUNT);
    const count = (parseInt(raw ?? '0', 10) || 0) + 1;
    await AsyncStorage.setItem(KEYS.SESSION_COUNT, String(count));
    return count;
  } catch {
    return 1;
  }
}

// ============================================================================
// Bootstrap
// ============================================================================

async function runBootstrap(): Promise<void> {
  try {
    console.log('[AnonymousUser] Bootstrap starting...');

    const [userId, username, installTimestamp, sessionCount] = await Promise.all([
      getOrCreateUserId(),
      getOrCreateUsername(),
      getOrCreateInstallTimestamp(),
      incrementSessionCount(),
    ]);

    console.log('[AnonymousUser] Identity ready:', { userId, username, sessionCount });

    const now = new Date().toISOString();
    const iphoneModel = safeGetModel();
    const iosVersion = safeGetSystemVersion();
    const timezoneAtInstall = Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Step 1: Insert on first launch only (ON CONFLICT DO NOTHING via resolution=ignore-duplicates).
    const insertRes = await fetch(ANON_USERS_URL, {
      method: 'POST',
      headers: {
        ...SUPABASE_HEADERS,
        'Prefer': 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: userId,
        username,
        iphone_model: iphoneModel,
        ios_version: iosVersion,
        timezone_atinstall: timezoneAtInstall,
        app_version: APP_VERSION,
        session_count: 1,
        install_timestamp: installTimestamp,
        last_seen_at: now,
      }),
    });
    if (!insertRes.ok && insertRes.status !== 409) {
      const body = await insertRes.text();
      console.warn('[AnonymousUser] Insert failed:', insertRes.status, body);
    }

    // Step 2: Update mutable fields on every launch via PATCH.
    const updateRes = await fetch(`${ANON_USERS_URL}?id=eq.${userId}`, {
      method: 'PATCH',
      headers: {
        ...SUPABASE_HEADERS,
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        session_count: sessionCount,
        last_seen_at: now,
        app_version: APP_VERSION,
        ios_version: iosVersion,
        iphone_model: iphoneModel,
      }),
    });
    if (!updateRes.ok) {
      const body = await updateRes.text();
      console.warn('[AnonymousUser] Update failed:', updateRes.status, body);
    }

    console.log('[AnonymousUser] Bootstrap complete');

    // Fetch per-user debug flags — best-effort, never crashes bootstrap.
    // source === 'network' means flags are current; emit a snapshot event only
    // when flags changed (including when they become empty, confirming a disable).
    const { source } = await DebugFlagsService.fetchAndCache(userId);
    if (source === 'network') {
      const flags = DebugFlagsService.getAllFlags();
      const flagsJson = JSON.stringify(flags);
      const lastSent = await AsyncStorage.getItem('@majestic_debug_flags_last_sent').catch(() => null);
      if (flagsJson !== lastSent) {
        AnalyticsService.trackDebugFlagsSnapshot(flags).catch(() => {});
        await AsyncStorage.setItem('@majestic_debug_flags_last_sent', flagsJson).catch(() => {});
      }
    }
  } catch (error) {
    console.warn('[AnonymousUser] Bootstrap failed:', error);
  }
}

// ============================================================================
// Exports
// ============================================================================

export const AnonymousUserService = {
  runBootstrap,
  getOrCreateUserId,
  getOrCreateUsername,
};
