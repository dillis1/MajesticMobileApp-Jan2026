# Micro-Actions Library Selection System — Implementation Plan v1.0

> Status: Implementation-ready. Verified clean across three functional error-check rounds.

---

## Plain English — BEFORE and AFTER

### BEFORE (current system)

When the user taps into the Daily Plan screen, the app asks the server to generate a plan. The server calls GPT and asks it to invent three micro-action tiles from scratch: it writes the label, the action text, and the "why" explanation on the spot, every single time. GPT has no memory of what it showed yesterday, no awareness of what the user completed or skipped, and no constraint on word count or format. If GPT writes a confusing recommendation, uses inconsistent phrasing, or gives advice that contradicts a user's condition, that content goes straight to the user's screen unchanged.

There is no content library. There is no tracking. Each generation is independent. Regenerating the plan produces entirely different tiles with no continuity. The UI (MicroActionsSection) just renders whatever text GPT produced.

### AFTER (new system)

The AI still runs once — when the user generates or regenerates the plan. But its job changes. Instead of writing tile content, it now outputs structured **tags** alongside the health drivers, today items, and weekly items it already generates: which tile types are relevant, which subcategories to prioritise, how many times per week, and at what starting intensity. These tags are a strategy signal, not content.

The actual tile content is selected entirely **on-device**, from the pre-built, medically-reviewed 553-action library. Here's what happens step by step:

1. **Plan loads** (same API call as today). The response now includes `micro_action_tags` on each health plan item.
2. **Strategy is built** from those tags: tile weights, subcategory weights, frequency targets, starting intensity. Falls back gracefully through keyword matching and defaults if tags are missing or malformed.
3. **Scoring context is loaded** from AsyncStorage in 2 async reads: the seen-action index, then a multiGet for all relevant history records. Everything after that is synchronous.
4. **Nine actions are selected** — three per tile — by scoring every candidate in the library against: subcategory match, recency (prefer not shown recently), completion history, difficulty fit, profile safety filters (avoid_if tags derived from the user's conditions, medications, allergies, and pregnancy status). The highest-scored action per tile is the **primary** (shown immediately); the next two are **alternatives** (shown when the user taps "+2 options"). A diversity rule ensures alternatives come from different subcategories than the primary where possible.
5. **The selected actions** are rendered by the same MicroActionsSection component, which hasn't changed visually at all. Users see reviewed, consistently formatted action text.
6. **When the user checks or skips** an action, it's recorded in AsyncStorage: shown date, completed level, skipped flag. One-time actions retire permanently. Recurring actions respect cooldown windows. Weekly tile counts accumulate so the selection next day naturally shifts to underrepresented tiles.
7. **Tomorrow**, the same process runs with updated history — yesterday's completions and skips influence today's scoring without any AI call.

From the user's perspective: the Daily Plan loads, shows three personalised actions, remembers what they've done, and never shows them the same thing two days in a row. From the engineering perspective: no new AI call, no latency added beyond one AsyncStorage multiGet, and all content is human-authored and reviewed.

---

## System Overview

Replace the AI-generated `micro_actions.tiles` content in the server's daily-plan response with a **deterministic, on-device library-selection system**. The AI is retained as a **strategy layer** — its existing plan output (health drivers, today items, weekly items) is parsed for structured tags that drive tile and subcategory weighting. All actual tile content is sourced from the 553-action content library.

### Goals
- No new AI call for daily tile selection
- No visible change to the MicroActionsSection UI
- Profile safety filtering (avoid_if) from existing UserProfileResponse
- History-aware selection: recency, completion rate, skip penalty, cooldown, retirement
- Graceful fallback when tags are absent or malformed
- Idempotent: re-renders and same-day refreshes never re-select or double-write

---

## Phase 0 — Server Prompt Change

**File:** `majestic-web-app-claude-apr2026/services/openai.js`  
**Location:** The `generateDailyPlan` function, after line 618 (before the `Return JSON` instruction), plus additions to the JSON schema examples.

### Change 1 — Insert MICRO-ACTION TAGS RULES section

Insert after the closing `---` of the existing HEALTH PLAN RULES block:

```
---

MICRO-ACTION TAGS RULES
Add a "micro_action_tags" object to every item in health_drivers, daily_plan, and weekly_plan. This is a strategy signal for on-device action selection — do not invent tile content.

Allowed tile_ids (use only these exact strings):
  breathing, hydration, sleep, mindfulness, exercise, recovery, stress, nutrition, lifestyle

Allowed subcategory_ids (choose the most relevant 1–4):
  [full 147-item list from content-library/output/micro_actions_library.json]

Rules:
- tile_ids: list the 1–3 tile types most relevant to this plan item
- subcategory_ids: list the 1–4 subcategories that best match the specific recommendation
- weekly_frequency: integer 1–7, how many days per week this type of action is appropriate
- starting_intensity: 0 (easy/beginner), 1 (moderate), or 2 (challenging) — infer from the user's health state and the urgency of this item

If uncertain, omit the field rather than guess. The system falls back gracefully.

Examples:
  "Prioritise consistent sleep schedule" →
    { tile_ids: ["sleep"], subcategory_ids: ["sleep_schedule_consistency", "wind_down_routine"], weekly_frequency: 7, starting_intensity: 0 }

  "Reduce cardiovascular disease risk through aerobic exercise" →
    { tile_ids: ["exercise", "recovery"], subcategory_ids: ["zone2_cardio", "hrv_recovery", "active_recovery"], weekly_frequency: 4, starting_intensity: 1 }

  "Manage chronic stress to lower cortisol" →
    { tile_ids: ["stress", "breathing", "mindfulness"], subcategory_ids: ["box_breathing", "progressive_relaxation", "cognitive_reframe"], weekly_frequency: 5, starting_intensity: 0 }
```

### Change 2 — Add micro_action_tags to JSON schema examples

In the `health_drivers`, `daily_plan`, and `weekly_plan` schema blocks, add:

```json
"micro_action_tags": {
  "tile_ids": ["sleep", "stress"],
  "subcategory_ids": ["sleep_schedule_consistency", "wind_down_routine"],
  "weekly_frequency": 7,
  "starting_intensity": 0
}
```

This is additive — all existing fields remain unchanged.

---

## Phase 1 — Type Additions

**File:** `src/types/dailyPlan.ts` (additions only, all fields optional for backward compatibility)

```typescript
export interface MicroActionTags {
  tile_ids: string[];
  subcategory_ids: string[];
  weekly_frequency?: number;
  starting_intensity?: 0 | 1 | 2;
}
```

Add `micro_action_tags?: MicroActionTags` to `HealthDriver`, `DailyPlanItem`, and `WeeklyPlanItem`.

**Modified:** `src/types/dailyPlan.ts` — extend existing action types to carry library metadata

The selector builds `MicroActions` for rendering, which means `GenericAction`, `NutritionOption`, and `Exercise` must carry `actionId`, `cadence`, and `level` so `buildUITiles()` inside `MicroActionsSection` can populate `UIOption` correctly for all 3 slots per tile (primary + 2 alternatives). All new fields are optional — backward compatible with any existing AI-generated content that may still be in the response.

```typescript
// GenericAction — used by all non-exercise, non-nutrition tiles.
// Each entry in actions[] is a DISTINCT library action (not a difficulty variant).
export interface GenericAction {
  action_text: string;
  fallback: string;
  short_why: string;
  actionId?: string;         // ADD — library action ID (unique per slot)
  cadence?: LibraryCadence;  // ADD — own cadence per slot
  level?: 0 | 1 | 2;        // ADD — independently selected level per slot
  subcategoryId?: string;    // ADD — needed by onSkip callback; read by buildUITiles()
}

// NutritionOption — each option in options[] is a distinct library action
export interface NutritionOption {
  id: string;
  title: string;
  short_why: string;
  examples: string[];
  health_driver: string;
  highlighted: boolean;
  actionId?: string;         // ADD
  cadence?: LibraryCadence;  // ADD
  level?: 0 | 1 | 2;        // ADD
  subcategoryId?: string;    // ADD
}

// Exercise — each entry in exercises[] is a distinct library action shown at one level.
// The exercises[] array has 3 entries (primary, alt1, alt2), each a different exercise action.
// ExerciseLevel[] within each Exercise still holds all 3 intensity descriptions for that action
// (so the intensity selector can switch levels for that slot).
export interface Exercise {
  name: string;
  priority: number;
  health_driver: string;
  why_intro: string;
  why_bullet_state: string;
  why_bullet_why: string;
  why_bullet_impact: string;
  levels: ExerciseLevel[];
  actionId?: string;         // ADD — unique per slot
  cadence?: LibraryCadence;  // ADD
  levelShown?: 0 | 1 | 2;   // ADD — initial level selected for this slot (independently adjustable)
  subcategoryId?: string;    // ADD
}
```

**New file:** `src/types/libraryCommon.ts`

Extracted here to break the circular import between `dailyPlan.ts` (which needs `LibraryCadence` on its action types) and `libraryAction.ts` (which needs `MicroActions` from `dailyPlan.ts` for `BuildResult`). Zero dependencies.

```typescript
export type LibraryCadence = 'daily' | 'recurring' | 'occasional' | 'one_time';
```

`dailyPlan.ts` imports `LibraryCadence` from `libraryCommon.ts` (not `libraryAction.ts`).  
`libraryAction.ts` also imports `LibraryCadence` from `libraryCommon.ts` and re-exports it for convenience.

**New file:** `src/types/libraryAction.ts`

```typescript
import type { LibraryCadence } from './libraryCommon';
import type { MicroActions } from './dailyPlan';
export type { LibraryCadence }; // re-export for convenience

export type StrategySource =
  | 'structured_tags'
  | 'health_driver_fallback'
  | 'keyword_fallback'
  | 'default';

export interface LibraryActionLevel {
  level: 0 | 1 | 2;
  action_text: string;
  fallback: string;
}

export interface LibraryActionWhy {
  short: string;
  detail: string;
}

export interface LibraryAction {
  id: string;
  tile: string;
  subcategory_id: string;
  cadence: LibraryCadence;
  cooldown_days: number;
  difficulty: 0 | 1 | 2;
  contraindications: string[];
  good_if: string[];
  avoid_if: string[];
  levels: LibraryActionLevel[];
  why: LibraryActionWhy;
  copy_variants: string[];
}

export interface MicroActionStrategy {
  source_plan_id: string;           // plan.plan_date
  parsed_at: string;                // ISO timestamp
  strategy_source: StrategySource;
  today_is_fresh: boolean;
  tile_weights: Record<string, number>;
  subcategory_weights: Record<string, number>;
  weekly_frequency_targets: Record<string, number>;
  starting_intensity: Record<string, 0 | 1 | 2>;
}
// Note: excluded_subcategories removed — per-action avoid_if ∩ avoidIfTags gate in Phase 5
// already handles profile-based exclusions at action level. Subcategory-level exclusion
// would be redundant and harder to maintain.

export interface SelectedActionMeta {
  actionId: string;
  tile: string;
  subcategoryId: string;
  cadence: LibraryCadence;
  levelShown: 0 | 1 | 2;
  variantIndex: number;
  slot: 'primary' | 'alt1' | 'alt2'; // ADD — position within tile
}

// BuildResult contains 9 SelectedActionMeta entries in the normal case:
// 3 tiles × 3 slots (primary, alt1, alt2).
// Each of the 9 entries is a DISTINCT library action with its own actionId,
// subcategoryId, cadence, and level — not difficulty variants of the same action.
// Fewer than 3 per tile only if the fallback chain exhausted all valid candidates.
export interface BuildResult {
  microActions: MicroActions;
  selectedMeta: SelectedActionMeta[]; // length 9 in the normal case
}
```

---

## Phase 2 — Profile Safety Filters

**New file:** `src/utils/profileToAvoidIfTags.ts`

Maps `UserProfileResponse` to `Set<string>` of `avoid_if` tags. Conservative by design — only add a tag when the profile field explicitly confirms the condition.

```typescript
export function profileToAvoidIfTags(profile: UserProfileResponse): Set<string> {
  const tags = new Set<string>();

  if (profile.pregnant === 'Yes') tags.add('pregnancy');

  // Derive from explicit chronic condition names (lowercase match)
  const conditions = profile.chronicConditions.map(c => c.conditionName.toLowerCase());
  if (conditions.some(c => c.includes('type 1 diabetes') || c.includes('type i diabetes')))
    tags.add('type_1_diabetes');
  if (conditions.some(c => c.includes('raynaud')))
    tags.add('raynaud_disease');
  if (conditions.some(c =>
    c.includes('copd') || c.includes('severe asthma') || c.includes('pulmonary fibrosis')
  )) tags.add('respiratory_condition_severe');
  if (conditions.some(c =>
    c.includes('anorexia') || c.includes('bulimia') || c.includes('eating disorder')
  )) tags.add('eating_disorder_history');
  if (conditions.some(c =>
    c.includes('heart failure') || c.includes('unstable angina') || c.includes('cardiomyopathy')
  )) tags.add('cardiovascular_instability');
  if (conditions.some(c =>
    c.includes('uncontrolled hypertension') || c.includes('malignant hypertension')
  )) tags.add('uncontrolled_hypertension');

  // Derive from medication names
  const meds = profile.medications.map(m => m.medicationName.toLowerCase());
  if (meds.some(m =>
    m.includes('warfarin') || m.includes('heparin') || m.includes('apixaban') ||
    m.includes('rivaroxaban') || m.includes('dabigatran')
  )) tags.add('on_anticoagulants');

  // Derive from allergies
  const allergies = profile.allergies.map(a => a.allergenName.toLowerCase());
  if (allergies.some(a => a.includes('fluoride')))
    tags.add('fluoride_sensitivity');

  // Specific condition flags
  if (conditions.some(c => c.includes('shoulder')))
    tags.add('shoulder_injury');
  if (conditions.some(c => c.includes('wrist') || c.includes('carpal tunnel')))
    tags.add('wrist_injury');
  if (conditions.some(c =>
    c.includes('kidney disease') || c.includes('renal failure') || c.includes('dialysis')
  )) tags.add('hydration_restriction_medical');

  return tags;
}
```

**Key decisions:**
- `uncontrolled_hypertension` only from explicit condition text, NOT from `highBloodPressure === 'Yes'` (self-reported HBP ≠ uncontrolled)
- `uses_cannabis` removed entirely — not derivable from current profile schema
- When in doubt, omit — do not over-restrict

**New file:** `src/utils/profileToGoodIfTags.ts`

Maps profile to profile-based `good_if` tags (secondary scoring signal only, not used for filtering).

```typescript
export function profileToGoodIfTags(profile: UserProfileResponse): Set<string> {
  const tags = new Set<string>();
  if (profile.dateOfBirth) {
    const age = /* calculate from dateOfBirth */;
    if (age >= 60) tags.add('age_60_plus');
    else if (age >= 40) tags.add('age_40_59');
    else tags.add('age_under_40');
  }
  if (profile.sex === 'Female') tags.add('sex_female');
  if (profile.sex === 'Male') tags.add('sex_male');
  if (profile.highBloodPressure === 'Yes') tags.add('blood_pressure_high');
  if ((profile.alcoholDrinksPerWeek ?? 0) > 7) tags.add('alcohol_elevated');
  // chronic conditions as good_if tags for relevant actions
  const conditions = profile.chronicConditions.map(c => c.conditionName.toLowerCase());
  if (conditions.some(c => c.includes('diabetes'))) tags.add('has_diabetes');
  if (conditions.some(c => c.includes('arthritis'))) tags.add('has_arthritis');
  return tags;
}
```

---

## Phase 3 — Storage Layer

**New file:** `src/utils/MicroActionStorage.ts`

### AsyncStorage Key Schema

```
micro:seen_actions                              → string[]  (append-only action ID index)
micro:history:{YYYY-MM-DD}:{action_id}         → ActionRecord
micro:summary:{action_id}:{YYYY-MM-DD}         → DailySummary
micro:last_shown:{action_id}                   → YYYY-MM-DD  (date of last appearance, any slot)
micro:weekly:{monday-date}:{tile}              → number    (weekly tile appearance count, primary-only)
micro:weekly_skips:{monday-date}:{subcatId}    → number    (weekly skip count per subcategory)
micro:variant:{action_id}                      → number    (last variant index shown)
micro:retired                                  → string[]  (permanently retired action IDs)
```

`micro:last_shown` enables correct recency scoring and cooldown enforcement across days — without it, `getDaysSinceLastShown` returns `Infinity` for any action not shown today.  
`micro:weekly_skips` enables correct skip-penalty scoring across the current ISO week — without it, skip penalties never fire after day 1.  
`micro:weekly` counts primary-slot appearances only (see Error 4 fix below).

**Phase 1 cooldown policy — all 9 recorded as shown:**  
All 9 actions (primary + 2 alternatives per tile) are recorded as shown, and all 9 contribute to cooldown timers. This is simpler but reduces future variety faster — alternatives the user never seriously considered still start their cooldown clocks. A more nuanced Phase 2 model could distinguish:
- **shown** (primary) — full cooldown applies
- **exposed** (alt1, alt2) — lighter cooldown or no cooldown  

Phase 1 accepts the simpler rule: all 9 recorded as shown. Library depth (553 actions across 147 subcategories) is sufficient to avoid meaningful variety loss.

### Types

```typescript
interface ActionRecord {
  action_id: string;
  tile: string;
  subcategory_id: string;
  cadence: LibraryCadence;
  level_shown: 0 | 1 | 2;        // intensity selected at show time
  completed_level: 0 | 1 | 2 | null;  // intensity the user actually completed
  variant_index: number;
  shown_at: string;               // YYYY-MM-DD (local)
  completed_at: string | null;    // ISO timestamp
  skipped_at: string | null;      // ISO timestamp
}

interface DailySummary {
  shown: number;
  completed: number;
  skipped: number;
}
```

### ScoringContext (batch preload — 2 async ops total)

```typescript
interface ScoringContext {
  seenActionIds: string[];                           // from micro:seen_actions
  todayRecords: Record<string, ActionRecord>;        // micro:history:{today}:{id}
  todaySummaries: Record<string, DailySummary>;      // micro:summary:{id}:{today}
  lastShownDates: Record<string, string>;            // micro:last_shown:{id} → YYYY-MM-DD
  weeklyTileCounts: Record<string, number>;          // micro:weekly:{weekKey}:{tile}
  weeklySubcategorySkips: Record<string, number>;    // micro:weekly_skips:{weekKey}:{subcatId}
  lastVariantIndex: Record<string, number>;          // micro:variant:{id}
  retiredIds: string[];                              // micro:retired
  loadedAt: string;                                  // getLocalDateString()
}

// subcategoryIds is passed by the caller (MicroActionSelector) to avoid
// MicroActionStorage importing from the library or selector (circular dep).
// TILE_IDS is a static constant defined in MicroActionStorage.ts (not library-derived).
const TILE_IDS = ['breathing','hydration','sleep','mindfulness','exercise','recovery','stress','nutrition','lifestyle'];

async function loadScoringContext(subcategoryIds: string[]): Promise<ScoringContext> {
  // Op 1: get seen_actions index
  const seenRaw = await AsyncStorage.getItem('micro:seen_actions');
  const seenIds: string[] = seenRaw ? JSON.parse(seenRaw) : [];

  // Op 2: multiGet all relevant keys in one call
  const today = getLocalDateString();
  const weekKey = getWeekKey();
  const keys = [
    'micro:retired',
    ...seenIds.map(id => `micro:history:${today}:${id}`),
    ...seenIds.map(id => `micro:summary:${id}:${today}`),
    ...seenIds.map(id => `micro:last_shown:${id}`),          // recency + cooldown
    ...seenIds.map(id => `micro:variant:${id}`),
    ...TILE_IDS.map(tile => `micro:weekly:${weekKey}:${tile}`),
    ...subcategoryIds.map(s => `micro:weekly_skips:${weekKey}:${s}`), // skip penalty
  ];
  const pairs = await AsyncStorage.multiGet(keys);
  // parse into context fields...
}
```

Total Op 2 key count at library saturation: ≈553×4 + 9 + 147 ≈ 2368 keys — within AsyncStorage multiGet capacity.

### Write Functions

```typescript
// Called once after buildMicroActions resolves, guarded by shownKeyRef.
// Never rejects — all internal AsyncStorage failures are caught and logged.
// Failure mode: tiles still render; history is incomplete for this session only.
// meta contains all 9 actions (3 tiles × 3 slots). All 9 are recorded as
// shown — the user has access to all alternatives via "+2 options", so
// all 9 start their cooldown timers and influence next-day scoring.
//
// recordShownCore is idempotent: before writing, it reads the existing
// ActionRecord and skips if ActionRecord.shown_at is already set for today.
// This prevents double-writing when a profile change triggers a second build
// that includes some of the same actions as the first build.
async function recordShownBatch(meta: SelectedActionMeta[]): Promise<void> {
  try {
  // Parallel writes per action (each calls recordShownCore) — up to 9 concurrent.
  // recordShownCore writes: ActionRecord, DailySummary, micro:last_shown, micro:variant.
  // It does NOT write micro:weekly (tile count) — handled below to avoid triple-counting.
  await Promise.all(meta.map(m => recordShownCore(m)));

  // Weekly tile count: increment once per tile, using primary slot only.
  // (All 3 slots share the same tile; counting all 3 would triple the count,
  // causing the repetition_penalty to fire 3× too soon.)
  const weekKey = getWeekKey();
  const primaryMeta = meta.filter(m => m.slot === 'primary');
  await Promise.all(
    primaryMeta.map(m => incrementCounter(`micro:weekly:${weekKey}:${m.tile}`))
  );

    // Sequential: append new IDs to seen_actions (prevents lost-write race).
    // Deduplicate within batch and against existing seen list — the same action
    // may re-appear after its cooldown expires and must not be added twice.
    const uniqueIds = [...new Set(meta.map(m => m.actionId))];
    await appendToSeenActions(uniqueIds); // internally filters against existing seenIds
  } catch (e) {
    console.warn('[MicroActionStorage] recordShownBatch failed:', e);
    // Non-fatal: tiles still render; history incomplete for this session.
  }
}

// appendToSeenActions reads current list, filters to truly new IDs only, then writes.
async function appendToSeenActions(newIds: string[]): Promise<void> {
  const raw = await AsyncStorage.getItem('micro:seen_actions');
  const existing: string[] = raw ? JSON.parse(raw) : [];
  const existingSet = new Set(existing);
  const toAdd = newIds.filter(id => !existingSet.has(id));
  if (toAdd.length === 0) return;
  await AsyncStorage.setItem('micro:seen_actions', JSON.stringify([...existing, ...toAdd]));
}

// Idempotent: only increments completed once per actionId:date
async function recordCompleted(
  actionId: string,
  tile: string,
  cadence: LibraryCadence,
  level: 0 | 1 | 2
): Promise<void> {
  const today = getLocalDateString();
  const summaryKey = `micro:summary:${actionId}:${today}`;
  const summary = await readSummary(summaryKey);
  if (summary.completed > 0) return; // already recorded today
  summary.completed += 1;
  await AsyncStorage.setItem(summaryKey, JSON.stringify(summary));
  // Update ActionRecord.completed_level and completed_at
  const histKey = `micro:history:${today}:${actionId}`;
  const record = await readRecord(histKey);
  record.completed_level = level;
  record.completed_at = new Date().toISOString();
  await AsyncStorage.setItem(histKey, JSON.stringify(record));
  // Auto-retire one_time actions
  if (cadence === 'one_time') await addToRetired(actionId);
}

// subcategoryId is passed directly from the UIOption via onSkip callback —
// no need to read it from the stored ActionRecord.
async function recordSkipped(actionId: string, tile: string, subcategoryId: string): Promise<void> {
  const today = getLocalDateString();
  const summaryKey = `micro:summary:${actionId}:${today}`;
  const summary = await readSummary(summaryKey);
  summary.skipped += 1;
  await AsyncStorage.setItem(summaryKey, JSON.stringify(summary));
  const histKey = `micro:history:${today}:${actionId}`;
  const record = await readRecord(histKey);
  record.skipped_at = new Date().toISOString();
  await AsyncStorage.setItem(histKey, JSON.stringify(record));
  // Increment weekly subcategory skip counter so getSkipsThisWeek() works across days.
  // Uses the passed subcategoryId — not record.subcategory_id — avoiding any stored-record dependency.
  const weekKey = getWeekKey();
  await incrementCounter(`micro:weekly_skips:${weekKey}:${subcategoryId}`);
}
```

### Synchronous Read Functions (operate on ScoringContext)

```typescript
// Returns Infinity if action never shown; otherwise computes diff between
// ctx.lastShownDates[actionId] and ctx.loadedAt (both YYYY-MM-DD local).
// Used for recency_bonus and cooldown gate: getDaysSinceLastShown(id, ctx) >= cooldown_days.
// IMPORTANT: parse date strings as local midnight using new Date(y, m-1, d) — not
// new Date("YYYY-MM-DD") which is UTC midnight and causes off-by-one errors in UTC+ zones.
function getDaysSinceLastShown(actionId: string, ctx: ScoringContext): number {
  const lastShown = ctx.lastShownDates[actionId];
  if (!lastShown) return Infinity;
  const parseLocal = (s: string) => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d).getTime(); };
  return Math.floor((parseLocal(ctx.loadedAt) - parseLocal(lastShown)) / 86_400_000);
}

// Reads ctx.weeklySubcategorySkips[subcategoryId] ?? 0.
// Populated from micro:weekly_skips:{weekKey}:{subcatId} — correct across all days this week.
function getSkipsThisWeek(subcategoryId: string, ctx: ScoringContext): number

// Reads ctx.weeklyTileCounts[tile] ?? 0.
// Populated from micro:weekly:{weekKey}:{tile} — primary-slot appearances only.
function getAppearancesThisWeek(tile: string, ctx: ScoringContext): number

// Returns -1 if never shown (caller rotates: (lastIdx + 1) % copy_variants.length)
function getLastVariantIndex(actionId: string, ctx: ScoringContext): number

function isRetired(actionId: string, ctx: ScoringContext): boolean

// Phase 2 only — not used in v1 selector. Scaffolded for difficulty adaptation.
// Would require loading multi-day DailySummary records (not in v1 ScoringContext).
function getCompletionRate(actionId: string, days: 7 | 14, ctx: ScoringContext): number
```

### Helper Date Functions

```typescript
// Returns YYYY-MM-DD in local time (not UTC)
function getLocalDateString(): string {
  return new Date().toLocaleDateString('en-CA');
}

// Parses YYYY-MM-DD as local midnight, adds days
function offsetDate(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return dt.toLocaleDateString('en-CA');
}

// Returns Monday of the current ISO week as YYYY-MM-DD (local time)
function getWeekKey(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun,1=Mon,...
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  return monday.toLocaleDateString('en-CA');
}

// Mon=7, Tue=6, ..., Sun=1
function remainingDaysInISOWeek(): number {
  const day = new Date().getDay();
  return day === 0 ? 1 : 8 - day;
}
```

---

## Phase 4 — Strategy Normalizer

**New file:** `src/services/MicroActionNormalizer.ts`

Parses `DailyPlan` into a `MicroActionStrategy` via 4-level fallback:

1. **structured_tags** — `micro_action_tags` present on ≥1 plan item; aggregate across all items
2. **health_driver_fallback** — no tags; parse health driver text against `DRIVER_KEYWORD_MAP`
3. **keyword_fallback** — parse daily/weekly plan item text against `PLAN_TEXT_PATTERNS`
4. **default** — equal weights across all 9 tiles, starting_intensity = 0

### Key Rules

- **`today_is_fresh`** = `plan.plan_date === getLocalDateString()`
- **Weight combination**: `Math.max()` not addition (prevents double-counting the same tag from multiple items)
- **Section weighting**: weekly_plan × 1.0, health_drivers × 1.0, daily_plan × 1.0 if `today_is_fresh` else 0.0
- **subcategory_weights**: each mention adds 1.0; normalised to [0, 1] range after aggregation
- **Input**: `plan: DailyPlan` only — no profile. Profile-based filtering is Phase 5's responsibility (`avoidIfTags`).
- **Missing-tile defaults**: all `Record<string, number>` lookups in the strategy output must default to 0 if a tile isn't mentioned; `starting_intensity` defaults to 0.

---

## Phase 5 — Selector

**New file:** `src/services/MicroActionSelector.ts`

### Library Loading

The 553-action library is bundled as a static JSON asset and loaded at module initialisation time — no runtime fetch, works offline:

```typescript
import type { LibraryAction } from '../types/libraryAction';
const LIBRARY: LibraryAction[] = require('../../content-library/output/micro_actions_library.json');
```

Metro bundles this JSON automatically. Two constants are derived from the library at module load:
```typescript
const SUBCATEGORY_IDS: string[] = [...new Set(LIBRARY.map(a => a.subcategory_id))]; // 147 entries
```
`SUBCATEGORY_IDS` is passed to `loadScoringContext(SUBCATEGORY_IDS)` — it must not be imported into `MicroActionStorage.ts` directly (would couple storage to the library and risk a circular import).

### Entry Point

```typescript
export async function buildMicroActions(
  plan: DailyPlan,
  profile: UserProfileResponse | null
): Promise<BuildResult>
```

### Algorithm

1. Parse strategy from plan via `MicroActionNormalizer`
2. Load `ScoringContext` (2 async ops)
3. Build `avoidIfTags` and `goodIfTags` from profile (or empty sets if null)
4. Pick top-3 tiles by tile score (these become the 3 visible tile cards):

   **Tile scoring:**
   ```
   tileScore = (strategy.tile_weights[tile] ?? 0)
             + overdue_bonus(remainingDaysInISOWeek(), strategy.weekly_frequency_targets[tile] ?? 1, ctx)
             - repetition_penalty(getAppearancesThisWeek(tile, ctx))
   ```
   All `strategy.*[tile]` lookups must use explicit defaults — a tile absent from the strategy record returns `undefined`, not 0, producing NaN scores that corrupt the entire sort. `weekly_frequency_targets` defaults to 1 (not 0) because `overdue_bonus` divides by it.

5. Initialise `globallySelectedIds = new Set<string>()` before the tile loop. For each of the 3 selected tiles, select **3 actions** (primary + alt1 + alt2):

   **Candidate filtering** (hard gates, applied before scoring):
   - Not retired
   - Not in cooldown: `getDaysSinceLastShown(id, ctx) >= action.cooldown_days`
   - No avoid_if intersection: `action.avoid_if` ∩ `avoidIfTags` = ∅
   - **Not already selected in a previous tile**: `!globallySelectedIds.has(action.id)`
     *(prevents the same action appearing in two tiles, which would corrupt ActionRecord writes)*

   **Action scoring** (higher = better):
   ```
   actionScore = subcategory_weight(action.subcategory_id, strategy)
               + good_if_bonus(action.good_if ∩ goodIfTags)
               + recency_bonus(getDaysSinceLastShown(action.id, ctx))
               - difficulty_penalty(|action.difficulty - (strategy.starting_intensity[tile] ?? 0)|)
               - repetition_penalty(getSkipsThisWeek(action.subcategory_id, ctx))
   ```
   `strategy.starting_intensity[tile]` defaults to 0 — without the guard, `|action.difficulty - undefined|` is NaN, making every difficulty_penalty term NaN and corrupting all action scores.

   **3-per-tile selection with intra-tile diversity rule** (two-pass):
   ```
   Pass 1 — diversity pass:
     Sort all valid candidates by actionScore descending.
     Track usedSubcategories (per-tile Set, reset each tile).
     Iterate: pick candidate if its subcategory_id is not already in usedSubcategories.
     Stop when 3 selected or all candidates exhausted.

   Pass 2 — fill pass (only if Pass 1 yielded < 3):
     Iterate remaining valid candidates (any subcategory) until 3 total selected.
   ```
   After selection: add all 3 selected action IDs to `globallySelectedIds`.
   Result: `[primary, alt1, alt2]` — up to 3, minimum 1 if fallback exhausted.

6. **Level selection per action**: Each of the 3 actions per tile starts at `strategy.starting_intensity[tile] ?? 0`. This is a per-action independent initial level — not a shared constraint. Each action's level is stored separately in `GenericAction.level` / `Exercise.levelShown` and can be adjusted individually. All other strategy lookups use `?? 0` fallback: `tile_weights[tile] ?? 0`, `weekly_frequency_targets[tile] ?? 1`.
7. **Variant selection per action**: `const variantCount = Math.max(1, action.copy_variants.length); variantIndex = (getLastVariantIndex(id, ctx) + 1) % variantCount` — guards against empty `copy_variants` arrays (would produce NaN via `n % 0` otherwise). When `copy_variants` is empty, `variantIndex` is always 0 and the base `action_text` is used.
8. Build tile objects (`GenericTile`, `NutritionTile`, `ExerciseTile`) populating `actions[0..2]` (or `options[0..2]` / `exercises[0..2]`). Each entry carries its own `actionId`, `cadence`, `subcategoryId`, and `level` — the 3 slots within a tile are 3 distinct library actions, not difficulty variants of the same action.
9. Build `selectedMeta` — 9 entries (3 tiles × 3 slots), each tagged with `slot: 'primary'|'alt1'|'alt2'`.
10. Return `BuildResult { microActions, selectedMeta }`

### Fallback chain if fewer than 3 candidates pass hard gates for a tile
- Relax cooldown first → then relax difficulty match → then relax subcategory filter → finally use any action for tile
- If only 1 or 2 valid candidates exist after full fallback: return what's available. `MicroActionsSection` renders "+1 option" or no alternatives link based on `actions.length`.

---

## Phase 6 — MicroActionsSection Minimal Changes

**File:** `src/components/dailyPlan/MicroActionsSection.tsx`

Three targeted additions only. No visual changes — the "+2 options" row already exists.

### 1. Extend `UIOption` interface

```typescript
interface UIOption {
  label: string;
  rationale: string;
  actionId: string;         // ADD — each of the 3 slots has a distinct actionId
  cadence: LibraryCadence;  // ADD — each slot has its own cadence
  level: 0 | 1 | 2;        // ADD — each slot has its own independently selected level
  subcategoryId: string;    // ADD — needed to pass to recordSkipped without reading stored record
}
```

`buildUITiles()` already maps `GenericTile.actions[]`, `NutritionTile.options[]`, and `ExerciseTile.exercises[]` into `UIOption[]`. With the library fields now on each entry, `buildUITiles()` reads `action.actionId`, `action.cadence`, `action.level`, `action.subcategoryId` (or `exercise.levelShown` for Exercise tiles) to populate `UIOption`. The first entry (`UIOption[0]`) is the primary; `UIOption[1]` and `UIOption[2]` are the alternatives.

**Important**: the 3 slots within a tile are 3 distinct library actions — not difficulty variants of the same action. Each `UIOption` in the array has different `actionId`, `cadence`, `subcategoryId`, and independently selected `level`.

### 2. Extend `Props` interface

```typescript
interface Props {
  microActions: MicroActions;
  onComplete?: (actionId: string, tile: string, cadence: LibraryCadence, level: 0 | 1 | 2) => void;  // ADD
  onSkip?: (actionId: string, tile: string, subcategoryId: string) => void;  // ADD — subcategoryId passed directly to avoid reading stored record
}
```

Both callbacks fire for **whichever slot the user interacts with** — primary or either alternative. Each slot has its own distinct `actionId`, `cadence`, and `subcategoryId`.

### 3. Wire callbacks to existing check/skip handlers

In the existing handler for the check button (per UIOption):
```typescript
onComplete?.(option.actionId, tile.type, option.cadence, option.level);
```
In the existing handler for the skip button (per UIOption):
```typescript
onSkip?.(option.actionId, tile.type, option.subcategoryId);
```

`subcategoryId` is passed through the callback rather than read from the stored `ActionRecord` — this is cleaner and removes the dependency on `recordShownCore` having completed before `recordSkipped` reads from storage (even though the race is already fixed by awaiting `recordShownBatch` before render).

---

## Phase 7 — DailyPlanScreen Orchestration

**File:** `src/components/DailyPlanScreen.tsx`

### New imports

```typescript
import { buildMicroActions } from '../services/MicroActionSelector';
import { recordShownBatch, recordCompleted, recordSkipped } from '../utils/MicroActionStorage';
import { useHealthProfile } from '../hooks/useHealthProfile';
import type { BuildResult } from '../types/libraryAction';
```

### New state and refs

```typescript
const { profile, loading: profileLoading } = useHealthProfile();
const [buildResult, setBuildResult] = useState<BuildResult | null>(null);
const [microActionsLoading, setMicroActionsLoading] = useState(false);
const lastBuildKeyRef = useRef<string | null>(null);
const shownKeyRef = useRef<string | null>(null);
```

### Profile filter key (content-based, stable across re-renders)

```typescript
// 'unloaded' only while profile fetch is in-flight (profileLoading === true).
// If profile fetch settles with null (network error), profileLoading becomes false
// and profileFilterKey becomes 'null' — build proceeds with empty avoidIfTags.
// Using 'null' (not 'unloaded') ensures the build fires even when profile is unavailable.
const profileFilterKey = profileLoading
  ? 'unloaded'
  : profile
    ? JSON.stringify({
        pregnant:   profile.pregnant,
        conditions: profile.chronicConditions.map(c => c.conditionName.toLowerCase()).sort(),
        allergies:  profile.allergies.map(a => a.allergenName.toLowerCase()).sort(),
        meds:       profile.medications.map(m => m.medicationName.toLowerCase()).sort(),
        sex:        profile.sex,
        dob:        profile.dateOfBirth,
        alcohol:    profile.alcoholDrinksPerWeek ?? null,
        hbp:        profile.highBloodPressure ?? null,
      })
    : 'null'; // profile fetch settled but returned null (error/new user)
```

All nullable fields use `?? null` so `JSON.stringify` never silently drops them.

### Build effect

```typescript
useEffect(() => {
  if (!plan) return;
  // Hold only while profile is actively loading — prevents transient display of
  // actions contraindicated for the user's conditions. Once settled (profile loaded
  // OR fetch failed), proceed. Profile is served from getCachedProfile() cache so
  // this delay is typically <100ms. If fetch fails, profile = null and avoidIfTags = ∅.
  if (profileFilterKey === 'unloaded') return;

  const buildKey = `${plan.plan_date}_${planRev}_${profileFilterKey}`;
  if (lastBuildKeyRef.current === buildKey && buildResult) return; // idempotent
  lastBuildKeyRef.current = buildKey;

  let cancelled = false;
  setMicroActionsLoading(true);

  buildMicroActions(plan, profile ?? null)
    .then(async result => {
      if (cancelled) return;

      // Record shown BEFORE rendering — must complete before UI is visible so
      // that recordSkipped/recordCompleted never read from unwritten ActionRecords.
      // Parallel writes (~9 concurrent) typically complete in <100ms.
      //
      // shownKey includes profileFilterKey (via buildKey) because a profile change
      // (e.g. user adds a condition) causes a new build with different actions —
      // those new actions must be recorded or their cooldowns never start.
      // recordShownCore is idempotent (skips if ActionRecord.shown_at already set
      // for today) so overlapping actions between the two builds are not double-written.
      const shownKey = buildKey; // includes plan_date + planRev + profileFilterKey
      if (shownKeyRef.current !== shownKey) {
        shownKeyRef.current = shownKey;
        await recordShownBatch(result.selectedMeta); // awaited, not fire-and-forget
      }

      if (cancelled) return; // re-check after await
      setBuildResult(result);
      setMicroActionsLoading(false);
    })
    .catch(e => {
      // buildMicroActions rejected (AsyncStorage error, JSON parse failure, etc.).
      // Do not leave the loading spinner running — clear it so the screen is usable.
      if (!cancelled) setMicroActionsLoading(false);
      console.warn('[DailyPlanScreen] buildMicroActions failed:', e);
    });

  return () => { cancelled = true; };
}, [plan?.plan_date, planRev, profileFilterKey]);
```

### MicroActionsSection render

**Remove** the existing `{plan.micro_actions && <MicroActionsSection key={planRev} microActions={plan.micro_actions} />}` block entirely. Replace it with:

```typescript
{buildResult && (
  <MicroActionsSection
    key={plan.plan_date + '_' + planRev}   // re-mounts on regen
    microActions={buildResult.microActions}
    onComplete={(actionId, tile, cadence, level) =>
      recordCompleted(actionId, tile, cadence, level)
    }
    onSkip={(actionId, tile, subcategoryId) => recordSkipped(actionId, tile, subcategoryId)}
  />
)}
```

The server response's `plan.micro_actions` is no longer passed to `MicroActionsSection` — only `buildResult.microActions` (from the library selector) is used. Two `MicroActionsSection` instances would render duplicate tiles.

### Staleness warning (plans > 30 days old)

```typescript
const planAgeInDays = plan
  ? Math.floor((Date.now() - new Date(plan.plan_date).getTime()) / 86_400_000)
  : 0;

{planAgeInDays > 30 && (
  <Text style={styles.stalenessWarning}>
    Plan generated {planAgeInDays} days ago — consider regenerating.
  </Text>
)}
```

---

## Key Decisions and Assumptions

| Decision | Rationale |
|----------|-----------|
| 3 actions per tile (primary + 2 alternatives) | Matches existing "+2 options" UI; each slot is a **distinct** library action, not a difficulty variant of the same action |
| Each slot has its own `actionId`, `cadence`, `subcategoryId`, `level` | Not shared — each of the 9 options is independently selectable, completable, and skippable |
| All 9 actions recorded as shown (Phase 1) | Simpler; Phase 2 can introduce lighter "exposed" cooldown for alternatives the user didn't engage with |
| Diversity rule: prefer different subcategories for alternatives | Alternatives feel meaningfully different from the primary and from each other |
| Fallback fills to minimum 1 per tile | Component renders 0 alternatives link gracefully; never crashes on thin library coverage |
| Library selected on-device, no new API call | Latency goal; privacy; works offline after first load |
| AI tags are optional / additive | Backward compatible; old plan responses without tags still work via fallback |
| `today_is_fresh` gates daily_plan weight | Day-old plans shouldn't push today-specific actions |
| `Math.max()` not addition for weight combination | Prevents the same subcategory appearing on 3 items from tripling its weight |
| `JSON.stringify` with sorted arrays for profileFilterKey | Stable across array-order variations; `?? null` prevents silent drops |
| `uncontrolled_hypertension` only from condition text | Self-reported HBP ≠ uncontrolled; over-restricting is worse than under |
| `uses_cannabis` removed | Not derivable from current profile schema |
| Strategy Record lookups default to `?? 0` (intensity `?? 0`) | Missing-tile lookups return `undefined` not 0 → `NaN` level, `NaN` scores |
| `recordShownBatch` never rejects (internal try/catch) | Rejection propagates to unhandled `.then()` chain → tiles never render |
| `recordShownCore` is idempotent (skip if `ActionRecord.shown_at` set for today) | Profile changes trigger a second `recordShownBatch` call with a different `shownKey`; actions shared between the two builds must not be double-written |
| Phase 4 normalizer takes only `plan`, not `profile` | Profile filtering is Phase 5; normalizer had dead `excluded_subcategories` logic |
| `getDaysSinceLastShown` parses dates as local midnight | `new Date("YYYY-MM-DD")` is UTC midnight → off-by-one in UTC+ zones → broken cooldown |
| `recordShownBatch` awaited before `setBuildResult` | Eliminates races: `recordSkipped` and `recordCompleted` can never read unwritten ActionRecords |
| `appendToSeenActions` deduplicates against existing list | Prevents bloat when an action is re-selected after its cooldown expires |
| `excluded_subcategories` removed from `MicroActionStrategy` | Dead code — per-action `avoid_if` filter already handles profile-based exclusions |
| `loadScoringContext(subcategoryIds)` — subcategories as parameter | Decouples `MicroActionStorage` from the library JSON; avoids circular import |
| Old `plan.micro_actions` render block explicitly removed | Two `MicroActionsSection` instances would render duplicate tiles |
| `globallySelectedIds` Set across tile loop | Prevents same action appearing in two tiles — would corrupt ActionRecord and bloat seen_actions |
| `micro:last_shown:{id}` dedicated key | `getDaysSinceLastShown` needs cross-day recency; loading 7–14 days of history records is prohibitively expensive |
| `micro:weekly_skips:{weekKey}:{subcatId}` counter | `getSkipsThisWeek` needs this-week data across days; ScoringContext only has today's records |
| `micro:weekly` counts primary slot only | Without this, weekly tile count triples (3 actions per tile × 3 tiles); repetition_penalty fires 3× too soon |
| `LibraryCadence` extracted to `libraryCommon.ts` | Breaks circular import: `dailyPlan.ts` ↔ `libraryAction.ts` — both need each other |
| Wait for `profileFilterKey !== 'unloaded'` before building | Prevents transient display of actions contraindicated for user's conditions while profile loads |
| Library bundled via `require()` at module init | Works offline; no async fetch latency on every plan load |
| `micro:seen_actions` written sequentially after parallel recordShownCore | Prevents lost-write race when up to 9 actions write in parallel |
| `micro:history` keyed by action_id not tile | Survives plan regeneration (different tile selections same day) |
| `getWeekKey()` is ISO-week Monday date | Avoids YYYY-WW year-boundary bugs |
| `getSkipsThisWeek` uses `>= getWeekKey()` | True week-boundary semantics, not rolling 7 days |
| `recordCompleted` idempotent per actionId:date | Tap-twice protection |
| `completed_level` separate from `levelShown` | User may complete at a different intensity than what was shown |
| Difficulty adaptation deferred to Phase 2 | `getCompletionRateByLevel` needed but not in v1 |
| `key={plan.plan_date + '_' + planRev}` | `plan.plan_date` alone breaks same-day regeneration |
| `shownKeyRef` uses `buildKey` (includes `profileFilterKey`) | Profile changes (e.g. new condition added) trigger a new build with different actions; those actions must be recorded so their cooldowns start. `recordShownCore` idempotency prevents double-writing for actions that appear in both builds. |
| ScoringContext: 2 async ops, rest synchronous | O(30×N) AsyncStorage reads per scoring eliminated |

---

## Files Changed

| File | Change Type |
|------|-------------|
| `majestic-web-app-claude-apr2026/services/openai.js` | Modified (prompt additions, additive) |
| `src/types/dailyPlan.ts` | Modified (additive only: `MicroActionTags`, optional fields on `GenericAction`/`NutritionOption`/`Exercise`) |
| `src/types/libraryCommon.ts` | New (shared `LibraryCadence` type; breaks circular import) |
| `src/types/libraryAction.ts` | New |
| `src/utils/profileToAvoidIfTags.ts` | New |
| `src/utils/profileToGoodIfTags.ts` | New |
| `src/utils/MicroActionStorage.ts` | New |
| `src/services/MicroActionNormalizer.ts` | New |
| `src/services/MicroActionSelector.ts` | New |
| `src/components/dailyPlan/MicroActionsSection.tsx` | Modified (minimal: `UIOption` +`subcategoryId`, updated `onSkip` signature, callback wires) |
| `src/components/DailyPlanScreen.tsx` | Modified (orchestration: build effect, state, render) |

**Existing files not touched:** `useDailyPlan`, `HealthProfileService`, `AppCache`, `FullHealthPlan`, all navigation, all tab files.
