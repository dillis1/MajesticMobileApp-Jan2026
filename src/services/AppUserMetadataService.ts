/**
 * App User Metadata Service
 * Syncs anonymous identity, device info, and session index to Supabase for log readability.
 * See docs/plan-app-user-metadata.md for full spec.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabaseClient } from '../config/supabase';

let _deviceInfo: { getVersion(): string; getBuildNumber(): string; getModel(): string; getSystemVersion(): string } | null | undefined = undefined;
function getDeviceInfo() {
  if (_deviceInfo === undefined) {
    try {
      _deviceInfo = require('react-native-device-info').default;
    } catch {
      _deviceInfo = null;
    }
  }
  return _deviceInfo;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID v4. Uses crypto.randomUUID() when available (e.g. after native rebuild); otherwise pure-JS fallback so app runs without RNGetRandomValues. */
function randomUUID(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = (n: number) => Math.floor(n).toString(16).padStart(2, '0');
  const r = () => (Math.random() * 0x100000000) >>> 0;
  return `${hex(r())}${hex(r())}-${hex(r())}-4${hex((r() >>> 4) & 0x0fff)}-${hex((r() >>> 2) & 0x3fff | 0x8000)}-${hex(r())}${hex(r())}${hex(r())}`;
}

const STORAGE_KEYS = {
  APP_INSTALL_ID: 'app_install_id',
  DEVICE_STATIC_CACHE: 'device_static_cache',
  CURRENT_AUTH_USER_ID: 'current_auth_user_id',
};

function identityKey(authUserId: string): string {
  return `identity:${authUserId}`;
}

const ADJECTIVES = ['Quiet', 'Blue', 'Swift', 'Warm', 'Bright'];
const NOUNS = ['Maple', 'Otter', 'River', 'Pine', 'Cloud'];

function sample<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function generateAnonLabel(): string {
  return `${sample(ADJECTIVES)}${sample(NOUNS)}-${randInt(100, 999)}`;
}

function getAppBuild(): string {
  const di = getDeviceInfo();
  const version = di?.getVersion?.() ?? '0.0.0';
  const build = di?.getBuildNumber?.() ?? '0';
  return `${version} (${build})`;
}

// Per (auth_user_id, process) — each user gets exactly one increment per boot
const authUserIdsIncrementedThisProcess = new Set<string>();

function safeParseIdentity(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function runStep1(): Promise<void> {
  let appInstallId = await AsyncStorage.getItem(STORAGE_KEYS.APP_INSTALL_ID);
  if (!UUID_REGEX.test(appInstallId ?? '')) {
    appInstallId = randomUUID();
    await AsyncStorage.setItem(STORAGE_KEYS.APP_INSTALL_ID, appInstallId);
  }

  const deviceModel = getDeviceInfo()?.getModel?.() ?? 'unknown';
  const installTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const cache = { device_model: deviceModel, install_timezone: installTimezone };
  await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_STATIC_CACHE, JSON.stringify(cache));
}

async function ensureStep1Complete(): Promise<void> {
  await runStep1();
  const cacheRaw = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_STATIC_CACHE);
  const cache = safeParseIdentity(cacheRaw) ?? {};
  if (!cache.device_model) {
    await runStep1();
  }
}

async function runStep2(authUserId: string): Promise<void> {
  const key = identityKey(authUserId);
  let identity = safeParseIdentity(await AsyncStorage.getItem(key));

  if (!identity) {
    const nowIos = getDeviceInfo()?.getSystemVersion?.() ?? '';
    identity = {
      anon_user_id: randomUUID(),
      anon_label: generateAnonLabel(),
      install_at: new Date().toISOString(),
      session_index: 0,
      last_synced_build: null,
      cached_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      cached_ios: nowIos,
    };
  }

  const appBuild = getAppBuild();
  let deviceStaticCache = safeParseIdentity(await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_STATIC_CACHE)) ?? {};
  if (!deviceStaticCache.device_model) {
    await runStep1();
    deviceStaticCache = safeParseIdentity(await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_STATIC_CACHE)) ?? {};
  }

  let appInstallId = await AsyncStorage.getItem(STORAGE_KEYS.APP_INSTALL_ID);
  if (!UUID_REGEX.test(appInstallId ?? '')) {
    appInstallId = randomUUID();
    await AsyncStorage.setItem(STORAGE_KEYS.APP_INSTALL_ID, appInstallId);
  }

  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.from('app_user_metadata').upsert(
    {
      app_install_id: appInstallId,
      auth_user_id: authUserId,
      anon_user_id: identity.anon_user_id,
      anon_label: identity.anon_label,
      install_at: identity.install_at,
      session_index: Number(identity.session_index) ?? 0,
      device_model: deviceStaticCache.device_model ?? '',
      ios_version: getDeviceInfo()?.getSystemVersion?.() ?? '',
      app_build: appBuild,
      timezone: identity.cached_timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      last_active_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'app_install_id,auth_user_id' }
  );

  if (error) {
    console.error('[AppUserMetadata] Step 2 upsert failed:', error);
    return;
  }

  identity.last_synced_build = appBuild;
  await AsyncStorage.setItem(key, JSON.stringify(identity));
  await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_AUTH_USER_ID, authUserId);
}

async function runStep3(authUserId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const key = identityKey(authUserId);
  let identity = safeParseIdentity(await AsyncStorage.getItem(key));

  if (!identity) {
    let appInstallId = await AsyncStorage.getItem(STORAGE_KEYS.APP_INSTALL_ID);
    if (UUID_REGEX.test(appInstallId ?? '')) {
      const { data, error } = await supabase
        .from('app_user_metadata')
        .select('anon_user_id, anon_label, session_index, install_at, timezone, ios_version, app_build')
        .eq('app_install_id', appInstallId)
        .eq('auth_user_id', authUserId)
        .maybeSingle();

      if (data) {
        identity = {
          anon_user_id: data.anon_user_id,
          anon_label: data.anon_label,
          session_index: Number(data.session_index) ?? 0,
          install_at: data.install_at,
          last_synced_build: data.app_build ?? null,
          cached_timezone: data.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
          cached_ios: data.ios_version ?? getDeviceInfo()?.getSystemVersion?.() ?? '',
        };
        await AsyncStorage.setItem(key, JSON.stringify(identity));
      } else if (error) {
        console.error('[AppUserMetadata] Fetch failed, not creating new identity:', error);
        return;
      } else {
        await runStep2(authUserId);
        return;
      }
    } else {
      await runStep2(authUserId);
      return;
    }
  }

  const isColdLaunch = !authUserIdsIncrementedThisProcess.has(authUserId);
  if (isColdLaunch) {
    identity.session_index = (Number(identity.session_index) ?? 0) + 1;
  }

  const nowTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const nowBuild = getAppBuild();
  const nowIos = getDeviceInfo()?.getSystemVersion?.() ?? '';

  const payload: Record<string, unknown> = {
    session_index: identity.session_index,
    last_active_at: new Date().toISOString(),
    install_at: identity.install_at,
    anon_user_id: identity.anon_user_id,
    anon_label: identity.anon_label,
  };
  if (nowTz !== identity.cached_timezone) payload.timezone = nowTz;
  if (nowBuild !== identity.last_synced_build) payload.app_build = nowBuild;
  if (nowIos !== identity.cached_ios) payload.ios_version = nowIos;

  let appInstallId = await AsyncStorage.getItem(STORAGE_KEYS.APP_INSTALL_ID);
  if (!UUID_REGEX.test(appInstallId ?? '')) {
    appInstallId = randomUUID();
    await AsyncStorage.setItem(STORAGE_KEYS.APP_INSTALL_ID, appInstallId);
  }

  const { error } = await supabase.from('app_user_metadata').upsert(
    {
      app_install_id: appInstallId,
      auth_user_id: authUserId,
      ...payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'app_install_id,auth_user_id' }
  );

  if (error) {
    console.error('[AppUserMetadata] Step 3 upsert failed:', error);
    return;
  }

  if (isColdLaunch) authUserIdsIncrementedThisProcess.add(authUserId);
  if (payload.timezone) identity.cached_timezone = nowTz;
  if (payload.app_build) identity.last_synced_build = nowBuild;
  if (payload.ios_version) identity.cached_ios = nowIos;
  await AsyncStorage.setItem(key, JSON.stringify(identity));
}

export const AppUserMetadataService = {
  async runBootstrap(getAuthUserId: () => Promise<string | null>): Promise<void> {
    await ensureStep1Complete();

    const supabase = getSupabaseClient();
    if (!supabase) return;

    const authUserId = await getAuthUserId();
    if (!authUserId) return;

    await runStep3(authUserId);
  },

  getAppInstallId(): Promise<string | null> {
    return AsyncStorage.getItem(STORAGE_KEYS.APP_INSTALL_ID);
  },

  getCurrentAuthUserId(): Promise<string | null> {
    return AsyncStorage.getItem(STORAGE_KEYS.CURRENT_AUTH_USER_ID);
  },
};
