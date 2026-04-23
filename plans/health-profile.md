# Health Profile — Web → Mobile Port Plan (v4, after 3 audit passes)

## Context

The Health Hub's **Health Profile** row ([src/components/HealthHubScreen.tsx:82-89](../src/components/HealthHubScreen.tsx)) currently opens the unlock modal. Wire it to a real screen that mirrors the web app's **Profile** tab ([web index.html:515-1051](../../majestic-web-app-claude-apr2026/public/index.html) + [web routes/profile.js:1-1332](../../majestic-web-app-claude-apr2026/routes/profile.js)).

Pattern follows Body Systems / Functional Health / Symptoms: thin mobile screen over the same Express + JWT endpoints the web uses.

**Disambiguation:** an existing [src/components/ProfileScreen.tsx](../src/components/ProfileScreen.tsx) is a **device-local settings screen** (AsyncStorage via `userProfileService`; age/sex/DOB derived from HealthKit; WebSync login; Apps links). It is **not** the web Profile tab. Keep it as-is and create a new server-backed screen `HealthProfileScreen.tsx`. On demographics save, the new screen **also writes** sex/DOB/age back into `userProfileService` so HealthKit-driven downstream features (risk score, daily plan) see the authoritative values from one source.

## Confirmed scope

**In M0:**
1. Demographics (sex, DOB, height, weight, ethnicity)
2. Lifestyle (smoker, packs/week, alcohol, high BP)
3. Family History (heart, diabetes, cancer, stroke)
4. Chronic Conditions (create + delete; no update)
5. Medications (create + delete; no update)
6. Allergies & Intolerances (four types; full replace on save)
7. Preferences (unit system US/SI, country)
8. Reproductive section (pregnancy, pregnancy start date, cycle phase) — conditional on `sex === 'Female'`
9. Ongoing Symptoms — link tile → existing [SymptomsScreen](../src/components/SymptomsScreen.tsx)

**Out of M0:**
- Custom Reference Ranges (separate router)
- Country picker with flag icons / alphabet scroller — plain searchable FlatList is enough
- Autocomplete for condition / medication names — free text only

## Wire protocol (verified against web code)

### GET `/api/profile` → raw camelCase object (not wrapped)
```ts
interface UserProfileResponse {
  sex: 'Male' | 'Female' | 'Other' | 'Prefer not to say' | null;
  dateOfBirth: string | null;          // YYYY-MM-DD
  heightIn: number | null;             // canonical inches
  weightLb: number | null;             // canonical lb
  preferredUnitSystem: 'US' | 'SI';
  countryOfResidence: string | null;   // ISO-2 (e.g. 'US')
  ethnicity: string | null;
  smoker: boolean | null;
  packsPerWeek: number | null;
  alcoholDrinksPerWeek: number | null;
  pregnant: boolean | null;
  pregnancyStartDate: string | null;
  cyclePhase: string | null;
  familyHeart: boolean | null;
  familyDiabetes: boolean | null;
  familyCancer: boolean | null;
  familyStroke: boolean | null;
  highBloodPressure: 'Yes' | 'No' | 'Not Sure' | null;
  chronicConditions: { id: number; conditionName: string; status: 'Active' | 'In Remission' }[];
  allergies: { id: number; allergyType: 'food'|'medication'|'environmental'|'intolerance'; allergenName: string }[];
  medications: { id: number; medicationName: string; dosageValue: number | null; dosageUnit: string | null; frequency: string | null; frequencyOther: string | null }[];
}
```

**Brand-new user**: GET returns **404** with `{ success: false, message: 'User not found' }` (routes/profile.js:285-306). The hook treats 404 as "empty profile" — initialize all fields to defaults and show the form; subsequent PUT will create the row server-side (the upsert lives in the PUT handler's SQL).

### PUT `/api/profile` — snake_case top-level, partial merge
Server iterates only over keys present in the body; omitted keys are preserved. **Exception:** `allergies` defaults to `[]` when omitted, which deletes all user allergies. Therefore **always include** the full allergies array in every PUT, even if no allergy field changed.
```ts
{
  preferred_unit_system, sex, date_of_birth, height_in, weight_lb,
  ethnicity, country_of_residence,
  smoker, packs_per_week, alcohol_drinks_per_week,
  pregnant, pregnancy_start_date, cycle_phase,
  family_heart, family_diabetes, family_cancer, family_stroke,
  high_blood_pressure,
  allergies: [{ allergyType, allergenName }]   // REQUIRED on every PUT
}
```
Side effect: clears `ai_outputs_log` rows where `output_type = 'system_context'` — so Body Systems context may refetch next view. No other caches touched.

### CRUD endpoints
- `POST /api/profile/chronic-conditions` body `{ condition_name }` → `{ success, condition, id }`. **Server allows duplicates**; client must dedupe case-insensitively before POST and warn user if already present.
- `DELETE /api/profile/chronic-conditions/:id` → `{ success }`
- `POST /api/profile/medications` body `{ medication_name, dosage_value?, dosage_unit?, frequency? }` → `{ success, medication, id }`. **Does not accept `frequency_other`** at create.
- `DELETE /api/profile/medications/:id` → `{ success }`
- `GET /api/profile/countries` → `{ success, countries: [{ code: 'US', name: 'United States' }, ...] }`. Cache in module-level variable for session.

**No update endpoints** — editing a condition or medication = delete + re-add from client.

## Screen structure

Single scrollable screen rendered when `MainTabNavigator.healthStack === 'healthProfile'`. Header matches other intra-tab screens (back chevron, centered title "Health Profile"). All sections stack vertically in one `<ScrollView>`.

### Section ordering
1. Demographics
2. Reproductive (conditional: `sex === 'Female'`)
3. Lifestyle
4. Family History
5. Chronic Conditions
6. Medications
7. Allergies & Intolerances
8. Preferences (unit system + country)
9. Ongoing Symptoms link tile

### Save model (mirror web exactly)
- **PUT-bundled sections** (Demographics, Reproductive, Lifestyle, Family History, Preferences, Allergies): one `isDirty` flag. Sticky "Save changes" footer appears when dirty; tap → single PUT with **full allergies array + all changed top-level fields**. Discard guard on back press.
- **CRUD sections** (Conditions, Medications): save immediately via dedicated endpoints; no dirty tracking. Each row has a trash icon + `Alert.alert` destructive confirm, mirror the SymptomsScreen delete flow verbatim.

### Section details

**1. Demographics**
- Sex — `RadioList` from [src/components/symptoms/RadioList.tsx](../src/components/symptoms/RadioList.tsx)
- DOB — native date picker via `@react-native-community/datetimepicker` (**new dep, add to package.json**). Show computed age below.
- Height — `preferredUnitSystem === 'US'`: two inputs ft + in; `'SI'`: single cm input. Convert to **inches** before PUT (`Math.round(cm / 2.54)`).
- Weight — US lb / SI kg. Convert to **lb** before PUT (`kg * 2.2046`).
- Ethnicity — `RadioList` with web's 9 options.
- **On successful save:** also call `userProfileService.saveProfile({ sex, dateOfBirth, age: computedAge })` to keep the legacy ProfileScreen + HealthKit-derived features consistent.

**2. Reproductive (only if sex === 'Female')**
- Currently pregnant — RadioList Yes/No
- Pregnancy start date — date picker (conditional on pregnant=Yes)
- Cycle phase — RadioList (Follicular / Ovulation / Luteal / Menstrual / Not sure)

**3. Lifestyle**
- Smoker — RadioList Yes/No
- Packs per week (conditional on smoker=Yes) — numeric
- Alcohol drinks per week — numeric
- High blood pressure — RadioList Yes / No / Not Sure

**4. Family History**
- `CheckboxList` (flat) with four items: Heart disease, Diabetes, Cancer, Stroke. Map selected items to the four booleans on save.

**5. Chronic Conditions**
- List rows: `conditionName` + muted inline "Active" / "In Remission" pill (custom; **not** StatusChip — that only supports Good/Attention/No Data) + trash icon.
- "Add a condition" inline: free text input (min 2 chars) + Add button. Before POST, **dedupe case-insensitively** against existing conditions; if duplicate, show toast "Already on your list" and abort.
- Status is always "Active" at create — no selector.
- Delete via Alert.alert → DELETE.

**6. Medications**
- List rows: `medicationName` + dosage display (`${dosageValue} ${dosageUnit} · ${frequency}`) + trash icon.
- "Add a medication" inline: name input, dosage value (numeric), dosage unit (RadioList: mg / mL / IU / g / μg), frequency (RadioList: Once daily / Twice daily / Three times daily / As needed (PRN)). **No "Other" frequency** in M0 — server doesn't accept `frequency_other` at create.
- `dosageValue` sent as number; server returns as number or null.
- Delete via Alert.alert → DELETE.

**7. Allergies & Intolerances**
- Four separate `CheckboxList` instances (one per allergyType; CheckboxList is flat-only). Exact web option lists:
  - **Food**: Milk, Eggs, Peanuts, Tree nuts, Soy, Wheat/Gluten, Fish, Shellfish
  - **Medication**: Penicillin, Sulfa drugs, NSAIDs, Contrast dye, Anesthetics
  - **Environmental**: Pollen, Dust mites, Mold, Animal dander, Insect stings
  - **Intolerance**: Lactose, Yeast, MSG, Dyes, Sulfites
- Port to `src/content/allergyOptions.ts`.
- Derive check state from `profile.allergies`; on save, flatten all selected across all four groups into `{ allergyType, allergenName }[]`. Always send in PUT payload.

**8. Preferences**
- Unit System — segmented RadioList US / SI. Toggling re-renders height/weight inputs in new units; stored value changes only on save.
- Country — row "Country of residence · United States ›" opens `CountryPickerModal`.

**9. CountryPickerModal** (new, no existing searchable picker in codebase)
- Full-screen modal. Header with back chevron + "Country" title. `<TextInput>` search box at top, `<FlatList>` below filtering by name (case-insensitive contains). Tap row → setValue + dismiss. Countries cached in memory after first `fetchCountries()` call.

**10. Symptoms tile**
- Card "Ongoing Symptoms & Trends" → new prop `onOpenSymptoms` passed from `MainTabNavigator` (same nav action already used by HealthHub).

## Files to create

| Path | Purpose |
|---|---|
| `src/types/healthProfile.ts` | `UserProfileResponse`, `ChronicCondition`, `Medication`, `Allergy` types; `SEX_OPTIONS`, `ETHNICITY_OPTIONS`, `HBP_OPTIONS`, `FREQUENCY_OPTIONS`, `DOSAGE_UNITS`, `CYCLE_PHASE_OPTIONS` as `{value,label}` arrays. |
| `src/content/allergyOptions.ts` | `{ food, medication, environmental, intolerance }: string[]` per exact web lists above. |
| `src/services/HealthProfileService.ts` | `fetchProfile(signal)`, `saveProfile(patch, signal)`, `fetchCountries(signal)`, `addCondition(name, signal)`, `deleteCondition(id, signal)`, `addMedication(m, signal)`, `deleteMedication(id, signal)`. Reuses `authedFetch`. Paths begin with `/api/profile`. `fetchProfile` treats **404 as empty profile** (returns null rather than throwing). |
| `src/hooks/useHealthProfile.ts` | `{ profile, loading, error, refresh, save, dirty, patch, addCondition, deleteCondition, addMedication, deleteMedication }`. Per-action AbortController mirroring useSystemDetail. Local draft state layered over server state; `dirty` set on any `patch()` call. |
| `src/components/HealthProfileScreen.tsx` | Container: header, ScrollView, sections, sticky Save footer when dirty, discard guard via `tryClose` pattern. |
| `src/components/healthProfile/SectionCard.tsx` | Shared bordered card wrapper with uppercase tracked label, matches `cardLabel` convention from BodySystems. |
| `src/components/healthProfile/LabeledInput.tsx` | `{ label, value, onChangeText, keyboardType?, suffix? }` using StepCustomName's inline input styling (border 0.5, BORDER_DEFAULT, BG_CARD, BLUE on focus). |
| `src/components/healthProfile/DemographicsSection.tsx` | |
| `src/components/healthProfile/ReproductiveSection.tsx` | Conditionally rendered. |
| `src/components/healthProfile/LifestyleSection.tsx` | |
| `src/components/healthProfile/FamilyHistorySection.tsx` | |
| `src/components/healthProfile/ConditionsSection.tsx` | List + inline add form + dedupe check. |
| `src/components/healthProfile/MedicationsSection.tsx` | List + inline add form. |
| `src/components/healthProfile/AllergiesSection.tsx` | Four CheckboxLists. |
| `src/components/healthProfile/PreferencesSection.tsx` | Unit system + country opener. |
| `src/components/healthProfile/CountryPickerModal.tsx` | Searchable FlatList, self-contained. |
| `src/components/healthProfile/ConditionStatusPill.tsx` | Small muted pill: "Active" / "In Remission" (not StatusChip). |

## Files to modify

| Path | Change |
|---|---|
| [src/components/HealthHubScreen.tsx](../src/components/HealthHubScreen.tsx) | Add `onOpenHealthProfile: () => void` to Props. In `handleRowPress`, add `else if (row.id === 'profile') { onOpenHealthProfile(); return; }` before the modal fallback. Remove `badge: 'Unlock'` from the profile row. |
| [src/components/MainTabNavigator.tsx](../src/components/MainTabNavigator.tsx) | Extend `HealthStack` to include `'healthProfile'`. Render branch `<HealthProfileScreen onBack={() => setHealthStack('hub')} tabBarHeight={tabBarHeight} onOpenSymptoms={() => setHealthStack('symptoms')} />`. Pass `onOpenHealthProfile={() => setHealthStack('healthProfile')}` into HealthHubScreen. |
| `package.json` + `ios/Podfile.lock` | Add `@react-native-community/datetimepicker`; run `pod install`. |

## Reuse (unchanged)

- `authedFetch`, `HttpError`, `parseErrorAndThrow` from [src/services/authedFetch.ts](../src/services/authedFetch.ts). Paths must start with `/` (e.g. `/api/profile`). Base URL resolves via `getWebSyncBaseUrl()`, defaulting to `https://majesticalpha.replit.app`.
- Auth token: `getToken()` → AsyncStorage `'@majestic_web_token'`.
- `RadioList`, `CheckboxList` from [src/components/symptoms/](../src/components/symptoms/) — as-is.
- Design tokens, header pattern, tabBarHeight padding, AbortController-per-action hook pattern (see [src/hooks/useSystemDetail.ts](../src/hooks/useSystemDetail.ts)) — all unchanged.
- Discard guard: mirror SymptomWizardScreen's `isDirty` + `tryClose()` → `Alert.alert('Discard changes?', …, [Cancel, Discard(destructive)])`.
- Delete-confirm: mirror SymptomsScreen's Alert pattern verbatim.

## Error & edge-case handling

- **Brand-new user (GET 404):** `fetchProfile` returns null; hook initializes to an empty profile shell; first PUT creates the row.
- **401 / no token:** standard error banner + Retry; authedFetch proceeds without header, server returns 401 → HttpError with status.
- **PUT partial-merge trap:** always include `allergies` array with the full current selection, even if no allergy changed. Top-level fields can be omitted safely when not changed.
- **Duplicate condition:** client dedupes case-insensitively before POST; show inline "Already on your list" and keep typed text.
- **Medication delete+re-add to edit:** acceptable for M0. If user wants to "edit" a medication, they delete and re-add. Future: add a client-only "Replace" action that batches DELETE+POST.
- **Unit toggle while dirty:** if user switches unit system, convert currently-typed value to the new unit for display but don't mark as dirty until they edit; the `preferredUnitSystem` change itself marks dirty.
- **Sex change to non-Female while reproductive fields populated:** keep the reproductive data on the server (don't null it out client-side); just hide the section. Mirrors web behaviour.
- **Save failure:** inline error banner above the footer; form state preserved; retry button.
- **Concurrent edits with web:** last-write-wins; acceptable for M0.
- **Rounding:** store exact inches/lb from user input; on display in SI, round cm to integer, kg to 1 decimal.
- **Country picker:** if `fetchCountries` fails, fall back to showing the stored `countryOfResidence` code as a read-only row with Retry.

## Verification

Run on iOS simulator, signed in to a test user.

- [ ] Health tab → tap "Health Profile" → screen pushes; no unlock modal.
- [ ] Back chevron returns to Hub.
- [ ] First load shows loading spinner then populates from GET /api/profile.
- [ ] Brand-new user sees empty form (no 404 error banner).
- [ ] Change Sex to Female → Reproductive section appears. Change to Male → section hides.
- [ ] Enter height in US mode (5 ft 10 in), switch to SI → shows ~178 cm; save → server receives `height_in: 70`.
- [ ] Toggle a family-history checkbox → save → persists across refetch.
- [ ] Add chronic condition "Hypertension" → row appears immediately; try to re-add "hypertension" → inline "Already on your list".
- [ ] Delete a condition → destructive confirm → row removed.
- [ ] Add medication "Metformin / 500 / mg / Once daily" → row appears with formatted dosage.
- [ ] Toggle allergies across all four types → save → refetch shows selections preserved.
- [ ] Change unit system to SI → save → reload → still SI; inputs in cm/kg.
- [ ] Country picker: open → search "Unit" → select United States → save → persists.
- [ ] Edit demographics (sex + DOB) → save → confirm `userProfileService.loadProfile()` returns the new values (legacy ProfileScreen stays in sync).
- [ ] Start editing, press back → discard dialog → Discard returns to hub; Cancel keeps form.
- [ ] Symptoms tile → opens existing SymptomsScreen; back returns to Health Profile.
- [ ] Save changes → verify on web Profile tab that the same fields show identical values (shared DB).
- [ ] Kill network mid-save → inline error banner; form state intact; retry succeeds.

## Explicitly NOT in M0

- Custom Reference Ranges
- Autocomplete over a typeahead corpus for condition / medication names
- In-place edit of a condition or medication (delete+re-add is acceptable)
- Country flag icons / alphabet scroller
- Optimistic UI on PUT (show spinner, revalidate)
- Haptic feedback
- "Other" frequency option for medications (server doesn't accept `frequency_other` at create)
