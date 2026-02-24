# Add Plan Mini Ring

## Goal

Add a mini ring for **Plan** in the signal ring row. Plan is currently only a card tile. The ring shows today’s plan completion as a score out of 100 with a star icon.

## Ring behavior

- **Icon:** Star (e.g. `star.fill`).
- **Score (0–100):** Based on **today’s minutes** only:
  - **Numerator:** Sum of today’s completed minutes across zone1, zones2to3, zones4to5, strength.
  - **Denominator:** Sum of today’s **recommended/planned** minutes for those same categories (from `zoneData.todayPlanned`).
  - **Formula:** `score = min(100, round((totalCompleted / totalPlanned) * 100))`.
  - If `totalPlanned <= 0` (no plan for today): treat as no data → ring in same no-data state as other rings (e.g. display `--`, fill 0).
- **Label:** e.g. "Plan".
- **Tap:** Opens Plan (same as Plan tile, e.g. Plan details/screen).

## Data source

- **HealthMetrics** already has `zoneData` from `usePlan()`:
  - `zoneData.todayPlanned` — `{ zone1, zones2to3, zones4to5, strength }` (minutes).
  - `zoneData.todayCompleted` — same keys (minutes).
- If `todayPlanned` or `todayCompleted` are **missing** (undefined), treat as no data (same no-data state as other rings). If the objects exist but a field is missing, the sum helper should tolerate it (see below).

**Single source of truth for minute summation:** HealthMetrics must **not** reimplement minute summation. Move/export a shared helper so it’s importable and **resilient to partial data**.
- **Option A (preferred):** Create `src/services/healthspanV1_2/planUtils.ts` (or similar) and export:
  - `sumMinutes(x?: Partial<{ zone1: number; zones2to3: number; zones4to5: number; strength: number }>): number` — default each key to 0 so missing/undefined fields don’t crash. Required for resilience to cache shape changes.
- **Option B:** Export `sumMinutes` from `usePlan.ts` with the same signature (less ideal: couples UI hook with shared math).

Then: **HealthMetrics** imports `sumMinutes`. Guard: if either `zoneData.todayPlanned` or `zoneData.todayCompleted` is missing, pass plan in no-data state; otherwise `totalPlanned = sumMinutes(zoneData.todayPlanned)`, `totalCompleted = sumMinutes(zoneData.todayCompleted)` — math is safe even if a field is missing.

## Order arrays (source of truth)

`DEFAULT_TILE_ORDER` and `NO_SLEEP_TILE_ORDER` are typed as `(keyof SignalRingRowProps)[]`. Include `'plan'` **exactly once** in each array so the ring participates in reordering and never duplicates or disappears.

- **DEFAULT_TILE_ORDER:** `sleep`, `readiness`, `plan`, `stress`, `physicalEffort`, `trainingLoad`, `aging`, `symptomRadar`, `fitness`
- **NO_SLEEP_TILE_ORDER:** `plan`, `stress`, `physicalEffort`, `trainingLoad`, `aging`, `symptomRadar`, `fitness`, `sleep`, `readiness`  
  (Plan early so it’s “actionable first” when banner is visible.)

## Implementation

1. **SignalRingRow** ([SignalRingRow.tsx](src/components/SignalRingRow.tsx))
   - Add **plan** as another field in **SignalRingRowProps**. Plan must use the **same prop type** as the other rings (reuse that TS type or copy it verbatim from e.g. `sleep`/`readiness`/`stress`); do not spell out a new shape so the plan doesn’t drift from the codebase (e.g. value vs score, isLocked vs locked).
   - Update the SignalRingRow props **destructuring** to include `plan` (same as `sleep`, `readiness`, etc.), and wire it into **buildConfigs** — otherwise the ring won’t render.
   - Update the **TileKey** union inside the component to include `'plan'`.
   - In **buildConfigs**, add a `plan` case. **Recommended:** Implement Plan by **cloning the Sleep (or Readiness) ring config block** and swapping only: id/key, icon, label, and value/fill inputs. That makes it nearly impossible to accidentally use the wrong no-data semantics. **No-data:** Define it in terms of the existing ring prop type: copy the no-data config logic from Sleep/Readiness (whatever fields/values they set for the swirl/faded state) and only swap icon and label for Plan. **With data:** Same pattern as sleep/readiness for displayValue/fillPercent from the plan prop. Do not invent new fields or assume field names (e.g. score vs value, locked vs isLocked); use the same TS shape as the other rings.

2. **SFIcon** ([ui/SFIcon.tsx](src/components/ui/SFIcon.tsx))
   - Implement the star icon using the **same mechanism SFIcon uses today** (e.g. add a name to SFIconName and map it in ICON_COMPONENTS — whether that maps to a Lucide component or native SF Symbol). Do not introduce a new icon system.

3. **HealthMetrics** ([HealthMetrics.tsx](src/components/HealthMetrics.tsx))
   - **Guards:** If `zoneData` is missing, or plan is still loading, or **either** `zoneData.todayPlanned` or `zoneData.todayCompleted` is missing, pass `plan` in the **same no-data state** as Sleep/Readiness (use the existing ring prop fields only — same shape and field names as the other rings).
   - **Score (only when both objects exist and totalPlanned > 0):** `totalPlanned = sumMinutes(zoneData.todayPlanned)`, `totalCompleted = sumMinutes(zoneData.todayCompleted)` (import `sumMinutes` from planUtils or exported hook — see Data source). Then compute the 0–100 value and pass `plan` using the **existing ring prop fields** (same as sleep/readiness when they have data).
   - **totalPlanned <= 0:** Pass `plan` in the same no-data state as other rings (use existing ring prop fields). Treat as **unavailable**, not “0% complete,” so users don’t interpret it as failure when there’s simply no plan for the day.
   - **Handler reuse:** Point the ring’s press handler at the same handler the Plan tile uses (e.g. `reloadFromCacheOnly(); setShowPlanDetails(true)`). Tapping the ring should mirror the tile.
   - **Always pass `plan` (hard requirement):** Pass `plan` on every render (no-data state when unavailable). **Do not implement no-data as `plan: undefined`** — SignalRingRow drops any tile with `configs[k] == null`, so you must always pass `plan` and **buildConfigs must always return a config for plan** even in no-data (same as Sleep/Readiness when they have no data). If `plan` is omitted or buildConfigs returns no config for plan, the slot disappears and order arrays become wrong. Ensure the row does not filter out rings by value (e.g. treating 0 or `--` as “missing”); the no-data state must still occupy the slot.
   - **Tap when no data:** Match other rings: when in no-data state, use the same pattern (e.g. omit or set the press handler so tap is disabled).

## Edge cases

- No `zoneData`, plan loading, or missing `todayPlanned`/`todayCompleted`: pass `plan` in the **same no-data state** as Sleep/Readiness (use existing ring prop fields only) so the ring shows the swirl/faded style and tap is disabled.
- `totalPlanned <= 0`: pass `plan` in the same no-data state as other rings; treat as unavailable, not “0% complete.”
- `totalCompleted > totalPlanned`: cap at 100.

## Verification

- Plan ring appears in the row in both DEFAULT and NO_SLEEP orders (exactly one instance).
- When `totalPlanned > 0`: star icon, correct score and fill, tap opens Plan.
- When no data or `totalPlanned <= 0`: ring matches other “no data” rings (faded + same swirl/no-data icon + `--`); tap disabled.

---

## Functional review (no errors; implementation notes)

**1. Destructure `plan` in SignalRingRow**  
Update the SignalRingRow props destructuring to include `plan`, and wire it into buildConfigs; otherwise the ring won’t render. (Already required in Implementation step 1.)

**2. Sum of minutes (single source of truth)**  
HealthMetrics must not reimplement summation. Export `sumMinutes` from planUtils (Option A) or usePlan (Option B); `sumMinutes` must accept partial input and default each key to 0 so guards can be “if either object missing → no-data state” and math is safe — see Data source section.

**3. No-data semantics**  
Use the **same flag** that Sleep/Readiness use for the swirl/faded no-data state — **whatever that flag is in this codebase**. Don’t assume it’s named `locked` (some codebases use `locked` for permission and a different flag for “no data yet”); otherwise Plan can show the wrong icon/state.

**4. Order filter**  
Rendering uses `order = (tileOrder || DEFAULT_TILE_ORDER).filter(..., configs[k] != null)`. So if `plan` is not passed or buildConfigs returns null/undefined for plan, `configs.plan` is missing and the slot disappears. Implementing no-data as `plan: undefined` violates this. That’s why the plan requires always passing `plan` (in no-data state when unavailable). Ensure the row does not filter out rings by value (e.g. score != null); the no-data ring must still get a config so the slot is stable.
