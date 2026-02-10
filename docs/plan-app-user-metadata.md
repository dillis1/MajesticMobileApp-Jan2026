# Plan: App User Metadata (Supabase Logging Identity)

## Goal

Improve ability to mentally identify users in Supabase logs without adding permissions or complexity.

We will add: Timezone, Session index, iPhone model, iOS version, App build number, Anonymous human-readable label.

---

## Dependencies

- `@supabase/supabase-js`
- `react-native-device-info` — use `DeviceInfo.getModel()`, `DeviceInfo.getSystemVersion()`, `DeviceInfo.getVersion()`, `DeviceInfo.getBuildNumber()` (verify `getModel()` vs `getDeviceId()` for human-readable "iPhone 14 Pro" style)
- `react-native-get-random-values` — polyfill for `crypto.randomUUID()` (Hermes/RN does not provide it)
- `@react-native-async-storage/async-storage` (already present)

Import `react-native-get-random-values` at app entry (before any UUID usage).

---

## Data model (Supabase)

Create `app_user_metadata` keyed by both the Supabase user and the physical install so multi-device and multi-account flows stay isolated.

```
app_install_id: uuid       // per install, primary key component
auth_user_id: uuid         // references auth.users.id, primary key component
anon_user_id: string       // UUID, unique (for join before auth)
anon_label: string         // e.g. "QuietMaple-284"
timezone: string           // e.g. "America/Los_Angeles"
device_model: string       // e.g. "iPhone 14 Pro"
ios_version: string        // e.g. "17.3.1"
app_build: string          // e.g. "3.1 (45)" — version (build)
install_at: string         // ISO timestamp (first login for that user on this install)
session_index: number      // increments per cold launch per user per install; 1 = first return
last_active_at: string     // ISO timestamp
last_synced_build: string  // cache to skip redundant writes (local only)
```

RLS: allow insert/update where `auth.uid() = auth_user_id`. Add unique index on `anon_user_id`.

---

## Local storage keys (AsyncStorage)

All storage calls are async; use `await storage.getItem()` / `storage.setItem()`.

```
app_install_id              // shared per device install
device_static_cache         // { device_model, install_timezone }
identity:<auth_user_id>     // { anon_user_id, anon_label, install_at, session_index, last_synced_build, cached_timezone, cached_ios }
current_auth_user_id        // last signed-in user for quick lookup
```

---

## Bootstrap entry point

1. **Ensure install identity and device cache exist** — Run Step 1. If `app_install_id` exists but `device_static_cache` is missing (selective wipe, migration), rebuild the cache before any Step 2/3 logic.
2. **Await Step 1** — Do not run Step 2/3 until Step 1 has completed.
3. **Load dependencies** — Read `app_install_id` and `device_static_cache` from storage before Step 2/3.
4. **Run sync pipeline** — On auth ready, always run Step 3. Do **not** run Step 2 directly when identity is missing — that would bypass the fetch-before-create logic. Step 3 handles both cases: identity exists (normal path) or identity missing (fetch from Supabase, hydrate if found, else run Step 2).

---

## Cold launch gate (Step 3)

`onAuthStateChange` fires on every sign-in event — including token refresh and sign-out/sign-in without killing the process. Step 3 must run only on **true cold launches** so `session_index` increments per process restart, not per auth event.

The gate must be **per (auth_user_id, process)**. A single global boolean would skip Account B's first cold launch when Account A signed in first in the same process (sign out, sign in as B without force-closing). Multi-account users would undercount sessions.

**Option A (recommended):** Module-level `Set<string> authUserIdsIncrementedThisProcess = new Set()`. When Step 3 runs, if `!authUserIdsIncrementedThisProcess.has(auth_user_id)`, increment `session_index` and add `auth_user_id` to the set. Each user gets exactly one increment per process boot.

**Option B:** Persist `last_boot_at` when the app starts. Store it in each identity (or a separate key). Only increment when `last_boot_at` is newer than the value stored in identity for this user.

---

## app_install_id validation

AsyncStorage returns strings; Supabase expects a valid UUID. Corrupt storage (blank, `"undefined"`, legacy format) causes RLS failures and silent loops. Before any `upsertMetadata` call, validate `app_install_id` with a UUID regex (e.g. `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). If invalid, regenerate with `crypto.randomUUID()`, persist, and use the new value. Add this guard to Step 2 and Step 3 before the upsert.

---

## Step 1 — On first app launch (run once)

Generate + persist install identity (async). **Also used to rebuild `device_static_cache` when it's missing but `app_install_id` exists.**

- If `app_install_id` missing, create UUID and store
- Capture static hardware info using `react-native-device-info`:
  - `device_model` = `DeviceInfo.getModel()` (verify; may need `getDeviceId()` for human-readable name)
  - `install_timezone` = `Intl.DateTimeFormat().resolvedOptions().timeZone`
- Persist `device_static_cache = { device_model, install_timezone }`

Before auth, log events using `{ app_install_id }` so pre-auth logs can later be tied back.

---

## Step 2 — On first login per Supabase user (per device)

**Prerequisites:** `app_install_id` and `device_static_cache` must exist. Bootstrap ensures this (Step 1 complete; cache rebuilt if missing).

Wait for `supabase.auth.getSession()`.

```ts
const key = `identity:${auth_user_id}`;
let identity = JSON.parse(await storage.getItem(key) ?? 'null');

if (!identity) {
  const nowIos = DeviceInfo.getSystemVersion();
  const nowBuild = `${DeviceInfo.getVersion()} (${DeviceInfo.getBuildNumber()})`;  // e.g. "3.1 (45)"

  identity = {
    anon_user_id: crypto.randomUUID(),
    anon_label: `${sample(adjectives)}${sample(nouns)}-${randInt(100, 999)}`,
    install_at: new Date().toISOString(),
    session_index: 0,  // Step 3 produces 1 on first cold launch
    last_synced_build: null,
    cached_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    cached_ios: nowIos,
  };
  // Do NOT persist identity until upsert succeeds (so failed upsert can retry on next run)
}
```

Compose payload — **explicit fields only** (no spread of cache fields):

```ts
const appBuild = `${DeviceInfo.getVersion()} (${DeviceInfo.getBuildNumber()})`;
let device_static_cache = JSON.parse(await storage.getItem('device_static_cache') ?? '{}');
if (!device_static_cache?.device_model) {
  await runStep1();  // Rebuild cache
  device_static_cache = JSON.parse(await storage.getItem('device_static_cache') ?? '{}');
}
let app_install_id = await storage.getItem('app_install_id');
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(app_install_id ?? '')) {
  app_install_id = crypto.randomUUID();
  await storage.setItem('app_install_id', app_install_id);
}

await upsertMetadata({
  app_install_id,
  auth_user_id,
  anon_user_id: identity.anon_user_id,
  anon_label: identity.anon_label,
  install_at: identity.install_at,
  session_index: identity.session_index,
  device_model: device_static_cache.device_model,
  ios_version: DeviceInfo.getSystemVersion(),
  app_build: appBuild,
  timezone: identity.cached_timezone,
  last_active_at: new Date().toISOString(),
});

identity.last_synced_build = appBuild;
await storage.setItem(key, JSON.stringify(identity));
await storage.setItem('current_auth_user_id', auth_user_id);
```

`runStep2(auth_user_id)` must also set `current_auth_user_id` and have access to storage, upsertMetadata, app_install_id, device_static_cache.

---

## Step 3 — On every cold app launch (after auth ready)

**Cold launch gate:** Only increment `session_index` and update caches when this is a true cold launch (see Cold launch gate section). Otherwise, optionally run a lightweight sync (last_active_at only) without incrementing.

```ts
auth_user_id = session?.user?.id;
if (!auth_user_id) {
  // Queue pending update; retry when onAuthStateChange fires with a session
  return;
}

const key = `identity:${auth_user_id}`;
let identity = JSON.parse(await storage.getItem(key) ?? 'null');

// Fallback: identity missing — fetch from Supabase first, else run Step 2
if (!identity) {
  const app_install_id = await storage.getItem('app_install_id');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(app_install_id ?? '')) {
    const { data, error } = await supabase
      .from('app_user_metadata')
      .select('anon_user_id, anon_label, session_index, install_at, timezone, ios_version, app_build')
      .eq('app_install_id', app_install_id)
      .eq('auth_user_id', auth_user_id)
      .maybeSingle();
    if (data) {
      identity = {
        anon_user_id: data.anon_user_id,
        anon_label: data.anon_label,
        session_index: data.session_index,
        install_at: data.install_at,
        last_synced_build: data.app_build ?? null,
        cached_timezone: data.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
        cached_ios: data.ios_version ?? DeviceInfo.getSystemVersion(),
      };
      await storage.setItem(key, JSON.stringify(identity));
      // Fall through to Step 3 (don't return)
    } else if (error) {
      console.error('[metadata] Fetch failed, not creating new identity:', error);
      return;
    } else {
      await runStep2(auth_user_id);
      return;
    }
  } else {
    await runStep2(auth_user_id);
    return;
  }
}

// Only increment on cold launch — per (auth_user_id, process)
const isColdLaunch = !authUserIdsIncrementedThisProcess.has(auth_user_id);
if (isColdLaunch) {
  identity.session_index += 1;
}

const nowTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const nowBuild = `${DeviceInfo.getVersion()} (${DeviceInfo.getBuildNumber()})`;
const nowIos = DeviceInfo.getSystemVersion();

const payload = {
  session_index: identity.session_index,
  last_active_at: new Date().toISOString(),
  install_at: identity.install_at,
  anon_user_id: identity.anon_user_id,
  anon_label: identity.anon_label,
};

if (nowTz !== identity.cached_timezone) payload.timezone = nowTz;
if (nowBuild !== identity.last_synced_build) payload.app_build = nowBuild;
if (nowIos !== identity.cached_ios) payload.ios_version = nowIos;

let app_install_id = await storage.getItem('app_install_id');
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(app_install_id ?? '')) {
  app_install_id = crypto.randomUUID();
  await storage.setItem('app_install_id', app_install_id);
}
await upsertMetadata({ app_install_id, auth_user_id, ...payload });

// Only now "consume" the cold-launch increment (so failed upsert can retry)
if (isColdLaunch) authUserIdsIncrementedThisProcess.add(auth_user_id);

// Persist increment and cache updates ONLY after upsert succeeds
if (payload.timezone) identity.cached_timezone = nowTz;
if (payload.app_build) identity.last_synced_build = nowBuild;
if (payload.ios_version) identity.cached_ios = nowIos;
await storage.setItem(key, JSON.stringify(identity));
```

**Failure handling:** If `upsertMetadata` throws, do not persist the increment or cache updates. On next launch, retry. Optionally set a `metadata_sync_pending` flag in storage so the next auth event retries the upsert.

---

## Step 4 — Anonymous label generator

```ts
const adjectives = ["Quiet", "Blue", "Swift", "Warm", "Bright"];
const nouns = ["Maple", "Otter", "River", "Pine", "Cloud"];

label = `${sample(adjectives)}${sample(nouns)}-${randInt(100, 999)}`;
```

Generated once per `(auth_user_id, app_install_id)` pair. Never reused across users; deleting an identity key forces regeneration for that specific user only.

---

## Step 5 — Placement & logging

- `useAppBootstrap()` hook kicks off on app load.
- It initializes `app_install_id` (and rebuilds `device_static_cache` if missing), listens to `supabase.auth.onAuthStateChange`, and runs the sync pipeline whenever a session becomes available.
- Logging layer always includes `{ app_install_id, anon_label? }` so even pre-auth events are readable once the user signs in (join on `app_install_id`).

---

## Queue pending update (pre-auth)

When `!auth_user_id` on cold launch: store a "pending sync" flag or minimal payload in memory or AsyncStorage. When `onAuthStateChange` fires with a session, run the sync pipeline. Ensures metadata is written as soon as auth is available.

---

## Storage wipe fallback — fetch before create

When `identity:<auth_user_id>` is missing but `app_install_id` exists (selective storage wipe, per-user cache clear), **do not** blindly call `runStep2`. That would regenerate `anon_user_id`, `anon_label`, reset `session_index` to 0, and overwrite the Supabase row — breaking historical joins and corrupting analytics.

**Rule:** Attempt to fetch the existing metadata row from Supabase first.

```ts
const { data, error } = await supabase
  .from('app_user_metadata')
  .select('anon_user_id, anon_label, session_index, install_at, timezone, ios_version, app_build')
  .eq('app_install_id', app_install_id)
  .eq('auth_user_id', auth_user_id)
  .maybeSingle();
```

- **data** → Hydrate local identity from server values. Set `cached_timezone = data.timezone`, `cached_ios = data.ios_version`, `last_synced_build = data.app_build` so the local caches mirror server state. Otherwise Step 3 would compare "now" against freshly seeded caches, see no change, and never re-send — Supabase would keep stale timezone/build/OS and analytics would drift.
- **data null** → No row exists. Run Step 2 to create a new identity.
- **error** → Log and fail safely. Do not create a new identity blindly (could indicate multiple rows or a data bug).

**Must select** `timezone`, `ios_version`, `app_build` and set the local caches from those values so the next cold launch can detect real differences and re-sync when device state changes.

---

## Explicit non-goals

- ❌ Location permission
- ❌ IP geo
- ❌ Advertising ID
- ❌ Cross-app fingerprinting

---

## Functional fixes applied

| Issue | Fix |
|-------|-----|
| Step 2: identity not parsed when already present | Parse: `JSON.parse(await storage.getItem(key) ?? 'null')` |
| device_static_cache and app_install_id not loaded | Load in Step 2; bootstrap ensures Step 1 runs first and rebuilds cache if missing |
| Step 1 vs auth pipeline ordering | Bootstrap awaits Step 1; rebuilds cache when missing even if app_install_id exists |
| getModel() may not return "iPhone 14 Pro" | Note to verify getModel() vs getDeviceId() |
| runStep2 dependencies | Step 2 spec shows loading from storage; runStep2 needs same deps |
| Step 3: key undefined | Already fixed |
| Step 2 spread sends cache to Supabase | Use explicit payload |
| device_static_cache wiped independently | Bootstrap detects missing cache and rebuilds before Step 2 |
| Step 3 mutates before upsert succeeds | Persist increment/cache updates only after upsert resolves; document failure/retry |
| Step 3 fires on every sign-in not cold launch | Cold launch gate: Set of auth_user_ids incremented this process (per-user, not global) |
| Step 3: app_install_id undefined | Load `app_install_id` from storage before upsertMetadata |
| Step 2: identity persisted before upsert | Persist identity only after upsert succeeds (allows retry on failure) |
| Step 2: empty device_static_cache | Guard: if missing, call runStep1 to rebuild before upsert |
| Bootstrap Step 3 wording | Clarify: Step 3 always runs when identity exists; gate is internal |
| Add to Set before upsert | Move add to Set to after upsert succeeds (so failed upsert can retry) |
| app_install_id not validated | Validate with UUID regex; regenerate and persist if invalid before any upsert |
| Storage wipe corrupts analytics | Fetch from Supabase before Step 2; hydrate if found, else create; use maybeSingle() |
| Bootstrap bypasses fetch logic | Always run Step 3; never run Step 2 directly when identity missing |
| Hydration caches drift | Select timezone, ios_version, app_build; set cached_* from server values so Step 3 can detect real changes |
