# Health Profile — post-launch fixes

Six issues from the first real test of the Health Profile screen. **Revised after pass 1 audit.** Correctness-critical changes marked ⚠️.

---

## 1. Console error: "Each child in a list should have a unique key prop" (ConditionsSection)

### Root cause

The server's `GET /api/profile` response strips `id` from `chronicConditions`, `allergies`, and `medications` ([routes/profile.js:396-410](../../majestic-web-app-claude-apr2026/routes/profile.js)):

```js
chronicConditions: chronicConditionsResult.rows.map(c => ({
    conditionName: c.condition_name,
    status: c.status       // ← no id!
})),
allergies:  ...            // ← no id
medications: ...           // ← no id
```

Our mobile types assume `id: number` is always present, and we render `key={c.id}`. Every row from the initial GET has `id === undefined`, so any user with 2+ conditions hits the duplicate-key warning. Same latent bug for medications and allergies lists, but conditions fired first because that's what was on screen.

**This also silently breaks delete.** `DELETE /api/profile/chronic-conditions/:id` requires the numeric id, but after a GET the client has none. Deleting a pre-existing (GET-sourced) condition will hit `/api/profile/chronic-conditions/undefined` → 400. Same for medications. Allergies are bulk-PUT'd so they're not affected by the delete path, but they still hit the key warning if we ever rendered them with `key={a.id}` (we currently render by `allergenName`, so allergies are fine today — just fragile).

### Fix options

**(A) Server-side: include `id` in GET response.** One-line change in `routes/profile.js` lines 396-410 in the web repo. Correct and unblocks mobile delete permanently. **Confirmed safe for web:** the web frontend at `app.js` deletes by id using the id captured from the POST response (it does NOT re-read ids from the GET — it just caches them after create), so the GET shape has been redundantly stripping id for no reason. Adding `id` back is purely additive; web continues to work, mobile starts working. **Recommended.**

**(B) Mobile-only fallback: key by index + refresh-after-POST.** `key={`${c.conditionName}-${i}`}`, and after POST re-fetch the whole profile so the new row gets its id. But this doesn't fix delete for GET-sourced rows — we still have no id to DELETE by. Only works if we also add name-based delete on the server, which is a bigger change than (A).

**(C) Hybrid:** do (A) on the server for the durable fix, and add an index-fallback key in the mobile list so the warning is silent even during the deploy gap.

### Plan

1. Edit [routes/profile.js:396-410](../../majestic-web-app-claude-apr2026/routes/profile.js) to include `id` in all three mapped arrays (`chronicConditions`, `allergies`, `medications`).
2. In mobile [ConditionsSection.tsx:62](../src/components/healthProfile/ConditionsSection.tsx), [MedicationsSection.tsx:93](../src/components/healthProfile/MedicationsSection.tsx), keep `key={c.id}` but fall back to `key={`${c.id ?? c.conditionName}-${i}`}` so pre-deploy clients don't warn.
3. Verify: create 2 conditions, reload screen, no console warning; delete a GET-sourced condition, server returns 200.

---

## 2. Date of birth field — use a picker

### Current

Text input with YYYY-MM-DD regex validation. Pragmatic fallback because no datepicker dep was installed at build time. Poor UX (keyboard math, typos, no affordance for users who don't know the format).

### Plan

Install `@react-native-community/datetimepicker` (community-standard, compatible with RN 0.81, autolinked, no custom Podfile edits). A second option is `react-native-modal-datetime-picker`, which wraps the community picker and normalizes the iOS/Android API difference into one declarative component — **preferred** for this reason (see ⚠️ below).

1. `yarn add @react-native-community/datetimepicker react-native-modal-datetime-picker` then `cd ios && pod install`.
2. Replace the DOB `LabeledInput` in [DemographicsSection.tsx:89-101](../src/components/healthProfile/DemographicsSection.tsx) with a tappable row that shows the formatted date ("June 15, 1990 · Age 35") and opens the modal picker on tap.
3. Constraints: `maximumDate = new Date()`, `minimumDate = new Date(1900, 0, 1)`. Compute once per render (cheap).
4. Delete `parseDobInput` and the text-input fallback.
5. `computeAge` can stay — it's used for the header label.

**⚠️ Android API:** bare `@react-native-community/datetimepicker` on Android is imperative (call `DateTimePickerAndroid.open({...})` or manage an `<RNDateTimePicker>` with conditional render + dismissal handling). Rendering it as `<DateTimePicker/>` inline only works on iOS. Using `react-native-modal-datetime-picker` instead gives us one `<DateTimePickerModal isVisible onConfirm onCancel/>` API that works the same on both platforms — **use this wrapper to avoid the iOS/Android split-code path the original plan implied.**

**⚠️ Timezone bug in the original plan.** `toISOString().slice(0,10)` is broken: a user in PST selecting "June 15, 1990" at local midnight → `new Date(1990,5,15)` → `toISOString()` yields `"1990-06-14T07:00:00Z"` → `.slice(0,10)` → `"1990-06-14"` — off by one day. **Fix:** format from local fields directly:

```ts
const pad = (n: number) => String(n).padStart(2, '0');
const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
```

This also matches what the server stores (a bare YYYY-MM-DD date string with no timezone).

**Fallback:** if the user prefers no new native dep, we'd need a scroll-wheel picker from `@react-native-picker/picker` (also not installed — still adds a dep). No pure-JS alternative that doesn't compromise UX. Proceed with the modal wrapper unless the user objects.

**Commit hygiene:** native install (`yarn add` + `pod install` + rebuild) must land in its own commit/build — don't bundle JS-only edits (§3 sex, §4 ethnicity, §6 allergies) with it, because those won't run until a fresh native build completes. Order of operations: install + rebuild + verify → then JS-only changes.

**Follow-up:** `ReproductiveSection.tsx` has `pregnancyStartDate` as a YYYY-MM-DD text input. For consistency, use the same modal picker when `pregnant === true`. Not a blocker — include as a small task in the same PR as §2 to get both date fields onto the picker at once (same import, same iso formatter helper).

---

## 3. Sex options — drop "Prefer not to say", keep Male / Female / Other

One-line change in [types/healthProfile.ts:57-62](../src/types/healthProfile.ts):

```ts
export type Sex = 'Male' | 'Female' | 'Other';
export const SEX_OPTIONS = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Other', label: 'Other' },
];
```

**Data concern:** any existing user whose stored `sex === 'Prefer not to say'` will now render with no selection (RadioList won't match). On first save they'd overwrite with whatever they pick, which is fine. No migration needed if we're OK with that. If not, a one-shot server UPDATE maps `'Prefer not to say' → null`.

---

## 4. Ethnicity — add "South Asian"; review the rest

### Current list (web-mirrored)

White · Black or African American · Hispanic or Latino · Asian · Native American or Alaska Native · Native Hawaiian or Pacific Islander · Two or more · Other · Prefer not to say.

### Proposed additions

- **South Asian** (requested).
- **East Asian** — separating this from the generic "Asian" label makes "South Asian" meaningful; otherwise the two overlap ambiguously. If we add South Asian we should split Asian.
- **Southeast Asian** — same logic; common in US Census-derived schemes.
- **Middle Eastern or North African (MENA)** — not in the current list, not in US Census historically, but added in the 2024 revision and frequently requested.

### Proposed list

1. White
2. Black or African American
3. Hispanic or Latino
4. East Asian
5. Southeast Asian
6. South Asian
7. Middle Eastern or North African
8. Native American or Alaska Native
9. Native Hawaiian or Pacific Islander
10. Two or more
11. Other
12. Prefer not to say

### Plan

1. Edit `ETHNICITY_OPTIONS` in [types/healthProfile.ts:64-74](../src/types/healthProfile.ts).
2. Server has no enum validation on ethnicity (plain `varchar(100)`, no server-side whitelist in `routes/profile.js`) — new values will be accepted without a backend change.
3. Same backward-compat note as sex: existing `ethnicity: 'Asian'` rows will still render fine (the value is preserved in state and the PUT keeps it), but the radio won't highlight because the value no longer matches. On first resave it becomes one of the new options. Decide: do we keep a legacy "Asian" row for backward compat? Recommend **no** — forcing a refined pick on next edit is a feature, not a bug. No migration.
4. **Consider relabeling "Two or more" → "Multiple ethnicities"** to avoid ambiguity once Asian is split (otherwise unclear whether East + South Asian counts as "two or more").

### ⚠️ Web divergence

Mobile will diverge from web, which still uses 9 options (White, Black/African American, Hispanic/Latino, Asian, MENA, Native American/Alaska Native, Pacific Islander, Mixed/Other, Prefer not to say). Web already has MENA; mobile does not. If we want consistency across clients, update web's Profile page to match. If divergence is intentional (mobile progressive), document it. **Flag for user.**

### Open question for user

Confirm the 4 additions above (South Asian requested; East/Southeast Asian + MENA proposed). If you only want South Asian added without splitting "Asian", we have an overlap — flag and default to the full split unless you say otherwise. Also: update web to match, or accept divergence?

---

## 5. Slow load (2–10 s)

### Likely contributors, ranked by suspected cost

1. **⚠️ Missing DB indexes on `user_id`.** The schema at `majestic-web-app-claude-apr2026/shared/schema.js` lines 179-206 defines foreign keys on `user_chronic_conditions`, `user_allergies`, `user_medications` pointing at `users.id` but does **not** create indexes on `user_id`. Postgres foreign keys don't auto-index the referring column. Each of the three SELECT-by-user_id queries in GET /api/profile is a sequential scan. At current scale (single-digit rows) this is milliseconds, but **if the tables have grown this is likely the biggest contributor**. Added schema `index()` calls + a one-time migration would fix it permanently.

2. **Redundant country-list fetch.** [HealthProfileScreen.tsx:59-79](../src/components/HealthProfileScreen.tsx) effect calls `fetchCountries()` to resolve a code → display name. Correction from v1 of this plan: the effect is gated by `draft.countryOfResidence` being non-null, so a user with no country set doesn't pay the cost. But: once a country is set, every screen entry refetches because `fetchCountries` has no module-level cache ([HealthProfileService.ts:62-67](../src/services/HealthProfileService.ts)); the modal's cache ([CountryPickerModal.tsx:24](../src/components/healthProfile/CountryPickerModal.tsx)) is private and unshared. ~250-country payload (~25 KB) over a cold connection.

3. **GET /api/profile cold-start / server latency.** Free-tier or sleeping backends commonly take 3–8 s on first hit. The user mentions 2–10 s, which fits. Hard to fix on client alone.

4. **No stale-while-revalidate.** Every screen entry blocks on the GET before rendering anything. There's no cached last-known profile to paint immediately. `MainTabNavigator` unmounts `<HealthProfileScreen/>` when `healthStack !== 'healthProfile'`, so component state is lost on every back-and-forth — confirmed by reading the navigator. In-memory service-level cache is the right place for this.

5. **Serial, not parallel.** Country list is fetched only after the profile effect runs; they could be started in parallel at mount. Also the server does 4 sequential SQL queries in GET /api/profile (users → chronicConditions → allergies → medications) — `Promise.all()`-able for ~50-200 ms saved, second-order improvement.

### Plan

**Phase 1 — cheap wins (mobile-only, no backend):**

1. **Hoist country cache to the service, with in-flight dedupe.** Move `CACHED_COUNTRIES` out of `CountryPickerModal` into `HealthProfileService.ts`. Cache the **in-flight promise**, not just the resolved array, so if the screen's name-resolution effect and the modal both call `fetchCountries()` simultaneously before the first response lands, they share the same network request:

   ```ts
   let COUNTRIES_PROMISE: Promise<Country[]> | null = null;
   export function fetchCountries(signal?: AbortSignal) {
     if (!COUNTRIES_PROMISE) {
       COUNTRIES_PROMISE = doFetch().catch(e => {
         // Clear cache only on real failures so the next caller retries.
         // Do NOT clear on AbortError — the signal cancellation came from
         // the caller, not the network; another caller may still want the result.
         if (e?.name !== 'AbortError') COUNTRIES_PROMISE = null;
         throw e;
       });
     }
     return COUNTRIES_PROMISE;
   }
   ```

   Note: `signal` can no longer cancel the underlying fetch (shared promise). Each caller should still `if (signal.aborted) return` after `await` to ignore stale results. This is the same pattern we already use in the profile fetch.

   **Cleanup in CountryPickerModal.** After hoisting, delete the module-level `let CACHED_COUNTRIES: Country[] | null = null` at [CountryPickerModal.tsx:24](../src/components/healthProfile/CountryPickerModal.tsx), and drop any internal `setCountries(CACHED_COUNTRIES)` seeding — the service's cached promise handles that. The modal calls `await fetchCountries()` and renders what it gets back. Leaving the old variable in place would create two divergent caches; removing it is not optional.

2. **Keep country fetch gated on `draft.countryOfResidence`, but share the cache.** Earlier draft of this plan proposed eager-parallel fetch at mount, but that wastes a ~25 KB payload for users who never pick a country in-session (and the modal warms the cache anyway when opened). Leave the existing gating logic in [HealthProfileScreen.tsx:59-79](../src/components/HealthProfileScreen.tsx); the win comes entirely from the shared cache, not parallelism. A user with a country set pays once per app session; a user without pays only when they open the picker.

3. **In-memory profile cache for stale-while-revalidate.** Add a module-level `let LAST_PROFILE: UserProfileResponse | null = null` in `HealthProfileService.ts`. On mount, seed state from it so the UI paints instantly; then kick off the real GET and replace. Update after successful save. Cache persists across HealthProfileScreen unmounts (which happen on every tab switch, confirmed by reading MainTabNavigator).

   **⚠️ Logout invalidation (critical).** If user A signs out and user B signs in on the same device, `LAST_PROFILE` would flash A's data on B's first profile open. Wire it:

   - Add `export function clearCaches()` in `HealthProfileService.ts` that resets both `LAST_PROFILE` and `COUNTRIES_PROMISE` to `null`.
   - `WebSyncService.signOut()` currently only clears auth keys; it has no extension hook. Cleanest integration: **call `HealthProfileService.clearCaches()` from `ProfileScreen.handleWebSignOut` immediately after `await WebSync.signOut()`.** No change to `WebSyncService` itself required.
   - Country cache doesn't strictly need clearing (countries don't vary per user) but clear it anyway for simplicity — one `clearCaches` to call from every place that clears user-scoped state.
   - If future features add more per-user caches, consider formalizing a registry pattern inside `WebSyncService.signOut` — out of scope for this plan.

4. **Measure before/after.** Add `console.time`/`console.timeEnd` around `fetchProfile` and `fetchCountries` to confirm which one is the long pole. If profile GET alone is >2 s we know it's the server.

**Phase 2 — server (if Phase 1 measurement shows GET /api/profile is still slow):**

1. **⚠️ Add DB indexes on `user_id`.** In `shared/schema.js` (Drizzle), add `index('user_id_idx').on(t.userId)` to `userChronicConditions`, `userAllergies`, `userMedications`. Generate + apply the migration. This is the most durable fix and benefits every query hitting these tables (not just profile GET).

2. **Parallelize the 4 SELECTs** in [routes/profile.js:266-425](../../majestic-web-app-claude-apr2026/routes/profile.js) via `Promise.all` — ~50-200 ms win, second-order.

3. Cold-start is the remaining culprit. If we're on a sleeping Render/Heroku free tier, the fix is infrastructure (warm-up pings / paid tier), not code.

### Verification

- Cold launch the app, open Health Profile: record time from tap to first content. Target < 1.5 s after Phase 1.
- Re-enter: should paint instantly from cache, refresh in background.
- Open country picker: should not re-fetch (hits service cache).

---

## 6. Allergies — redesign the UI + allow custom allergens

### Current (wrong)

[AllergiesSection.tsx](../src/components/healthProfile/AllergiesSection.tsx) renders all 4 groups (food / medication / environmental / intolerance) as always-visible checkbox lists, ~23 options stacked vertically. No way to add an allergen not in our curated `ALLERGY_OPTIONS` catalog. The section dominates the screen even for users with zero allergies.

Two problems:
- **Space / signal:** a user with one allergy shouldn't scroll through 23 checkboxes to see it.
- **No custom entry:** any allergen outside the 23 options is unreachable — breaks the core promise of a health profile.

### Backend shape (unchanged, already supports custom)

Allergies are stored flat: `{ allergyType, allergenName }`. `allergenName` is free text server-side — the 23 options are just a client-side convenience list. The server already accepts arbitrary strings via the `allergies` array on PUT /api/profile. **No backend change needed.**

### UX options considered

**(1) Chips + "Add allergy" modal picker.** Main section shows current allergies as removable chips grouped by type. A single "+ Add allergy" button opens a modal: pick type (tabs or segmented control) → searchable list of catalog options → "Can't find it? Add custom" row at bottom → free-text field + Add. Matches the Medications and Conditions pattern already in the app (inline/modal add form, list view of existing).

**(2) Inline expandable groups.** Collapsed-by-default accordion per type, with a custom text row at the bottom of each group. Better for users who want to bulk-toggle, worse for users adding one thing.

**(3) Single flat searchable list with type inferred or chosen inline.** Clean but awkward — user has to classify their own allergy as food/med/env/intolerance, and mis-classification matters for display.

**Recommend (1).** Consistent with Medications/Conditions, scales to many allergies without dominating the screen, supports custom without hiding it, and the type-picker is explicit.

### Proposed UI

**AllergiesSection (main screen):**
- Section header: "ALLERGIES & INTOLERANCES".
- If none: muted empty text "No allergies on file."
- If any: grouped by type (only groups with entries), each group labeled with `ALLERGY_GROUP_LABELS[type]`, rows rendered as small removable chips (`allergenName × trash/×`). Or as list rows matching the Conditions style — either works; go with **list rows** to match the rest of the screen visually.
- Single primary action at the bottom: `+ Add allergy` (pill button, same style as the "Add condition" / "Add medication" buttons).

**Add-allergy flow (modal or inline form):**
- Step 1 — **type picker:** there is no segmented-control primitive in the codebase. Options: (a) build a horizontal pill-button row from `TouchableOpacity` (3-5 pills, `Food | Medication | Environmental | Intolerance`) — ~30 LOC in the new modal file; (b) reuse `RadioList` vertically — consistent with the rest of the screen but uses more vertical space. **Recommend (a)** for a compact modal header.
- Step 2 — **choose or type:** once type is picked, show a searchable list of the catalog options for that type (reuse `CountryPickerModal`'s search + FlatList pattern). Filter `ALLERGY_OPTIONS[type]` by `query.toLowerCase().includes`. **Render order when query is non-empty:** always render the custom-add row `Add "<query>" as a custom allergen` at the TOP of the list (above any catalog matches), so the user can always commit what they typed. If there are no catalog matches, only the custom row shows. If there are matches, the custom row appears above them (clear visual separation, e.g., a subtle border or "Custom" label). Tapping either the custom row or a catalog row commits and closes.
- Validation: custom text trimmed, length 2–100, no duplicate within the same `(allergyType, name.toLowerCase())` tuple. Cross-type duplicates are allowed (a user can be allergic to "peanuts" as a food and "peanut oil" as an intolerance; even identical names across types are treated as separate entries, since they're classified differently).
- **The modal must call `patch({ allergies: next })`** on commit so the global dirty flag flips and the sticky Save footer appears. Current CheckboxList toggle does this at `AllergiesSection.tsx:24`; the new code must preserve it.
- **Default type on open:** "Food" (most common). Reset to Food every time modal reopens (don't persist last-used — simpler, no surprising state across sessions).
- **Autofocus the search input** on modal open. Note: `TextInput autoFocus` prop is unreliable inside a `Modal` on Android — use a ref + `useEffect(() => { visible && setTimeout(() => inputRef.current?.focus(), 50); }, [visible])` pattern.
- **Accessibility:** `accessibilityLabel` on the type pills, search input, and each row; `accessibilityRole="button"` on pills and custom-add row.

**Decision — modal vs. inline:**
- Inline (expand the Add form in place, like Medications) keeps the user on-screen but forces the whole section to grow.
- Modal (full-screen or bottom-sheet) is what we already do for Country; mental model is consistent.
- **Recommend modal** for step 2 (the searchable catalog + custom input), with step 1 either inside the modal header as a segmented control or rendered inline before the modal opens. Fewest taps: one tap opens the modal with a default type pre-selected (probably "Food" — most common), user can switch with the segmented control.

### Files to create / modify

- **New:** `src/components/healthProfile/AddAllergyModal.tsx` — full-screen modal with type segmented control + search + catalog list + custom-row fallback. Mirrors `CountryPickerModal` layout.
- **Modify:** `src/components/healthProfile/AllergiesSection.tsx` — replace the 4 always-visible CheckboxLists with the chip/row rendering + "Add allergy" button that opens the modal.
- **No change:** `ALLERGY_OPTIONS` and `ALLERGY_GROUP_LABELS` in `src/content/allergyOptions.ts` stay as-is — they're the catalog the modal searches.
- **No change:** `draft.allergies` shape, toggle logic in `useHealthProfile`, or the PUT payload — still a flat `{allergyType, allergenName}[]` array.

### Edge cases

- **Duplicate detection (same type):** client-side dedupe on `(type, name.toLowerCase())`; show inline error "Already on your list" in the modal, don't add. Same pattern as conditions.
- **Custom-then-catalog dupe (same type):** user adds "peanuts" custom (Food) then picks "Peanuts" from the Food catalog → treated as duplicate, blocked. **Casing rule:** first-committed entry wins (if custom was first, preserves user's lowercase; if catalog was first, preserves canonical "Peanuts"). Don't overwrite on the second attempt — the modal just shows "Already on your list" and doesn't mutate anything.
- **Cross-type same name:** "Peanuts" Food and "Peanuts" Medication are NOT duplicates (different types, different clinical meaning). Both allowed. The `(type, name.toLowerCase())` key handles this correctly.
- **Pre-existing rows with unknown types:** if legacy data has `allergyType` outside `'food' | 'medication' | 'environmental' | 'intolerance'`, `ALLERGY_GROUP_LABELS[type]` is undefined → broken header. Render a fallback header `'Other'` for unknown types, and keep the entry deletable. Belt-and-suspenders — unlikely in practice but cheap.
- **Empty-group hiding:** the UI renders only groups with ≥1 entry. Must be conditional in the render (`TYPES.filter(t => byType[t].length > 0).map(...)`). Straightforward, just call out.
- **Key prop:** since allergies returned by GET lack server ids (see §1), key list rows by `${allergyType}-${allergenName}` — natural unique composite. **After §1's server deploy lands,** switch allergy/condition/medication list keys to `id` (single source of truth, robust to renames). Keep the composite-key fallback on the client for pre-deploy sessions: `key={c.id ?? `${c.allergyType}-${c.allergenName}`}`.

### Verification

- Zero-state: section shows "No allergies on file" + "Add allergy" button only.
- Add from catalog: tap Add → modal → pick Food → tap "Peanuts" → modal closes → row appears under Food group.
- Add custom: tap Add → pick Medication → search "Amox" (no match in 5-item med catalog) → "Add 'Amox' as a custom allergen" row appears → tap → modal closes → row appears under Medication.
- Duplicate: try to add same allergen twice → inline error in modal, no dup row added.
- Delete: trash icon on a row → confirm → row gone, stays on screen.
- Save: tap Save changes → PUT body includes the full allergies array (existing logic), server persists, GET reflects on reload.

---

## Deploy sequencing + testing

- **Mobile ships independently of the server.** §1's server fix (adding `id` to GET response) is a standalone web-repo commit with its own deploy. Until it lands in production, mobile must keep the composite-key fallback (`id ?? compositeKey`) to avoid the React key warning. After it lands, the fallback is dead code but harmless — leave it for a release cycle, then remove. **Do not block mobile ship on the server deploy.**
- **Delete will remain broken for pre-existing (GET-sourced) rows** until §1's server fix is deployed. This is already true today; the fix strictly improves things. Call this out in the release notes if anyone asks why deleting a legacy condition fails.
- **No existing test files** for Health Profile (`src/components/healthProfile/*` has no `.test.tsx`). Adding them is out of scope for this plan but should be a follow-up: prioritize `useHealthProfile` (dirty-flag + save path) and the new `AddAllergyModal` (dedupe, custom row, type switching).

## Suggested execution order

1. **Sex + ethnicity** (two-line edits, no risk) — fastest wins.
2. **Key-prop warning** (server one-liner + mobile fallback) — unblocks delete for pre-existing rows once the server ships.
3. **Country cache hoist + in-flight dedupe + SWR profile cache + logout `clearCaches()` wiring** — biggest perceived-perf improvement. One PR.
4. **DOB picker + pregnancy date picker** (install + two component edits, own commit because native rebuild required). Biggest UX win.
5. **Allergies redesign** (new modal + section rewrite) — medium effort, unblocks custom allergens which are currently impossible.
6. Circle back to server latency (DB indexes on `user_id`, parallel SELECTs) only if Phase 1 measurement still shows GET /api/profile is the long pole.
