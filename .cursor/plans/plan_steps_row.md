---
name: Plan Steps Row
overview: Add Steps below Strength in Plan Details (PlanScreen) and Edit Plan. In Edit Plan, Steps has the same UI as Strength: steppers, "Typical for this plan", and "Your recent average". Steps appear in Today, This Week, Last Week sections with progress bars.
todos: []
isProject: false
---

# Add Steps Below Strength in Plan Details

## Goal

Add a Steps row below Strength in Plan Details (PlanScreen) and in Edit Plan. In Edit Plan, Steps matches the Strength pattern: stepper with ± buttons, "Typical for this plan: X–Y steps", and "Your recent average: Z steps".

## Scope

- **PlanScreen:** Steps row in Today, This Week, Last Week (bar filled by steps / target)
- **Edit Plan:** Steps section below Strength with same layout as Strength
- **Data:** Extend types, fetch steps, persist steps target
- **Out of scope:** PlanTile (home screen collapsed view) — Steps not added there; revisit if desired
- **Progress Today:** Steps excluded from overall "Progress Today" % (different units; sumMinutes only covers zone/strength minutes)

## Edit Plan UI (match Strength)

Per the Strength screenshot:

- Label: "Steps (weekly)"
- Stepper: "X steps / week" with − and + buttons
- "Typical for this plan: X–Y steps/day" (plan-specific guidance)
- "Your recent average: Z steps" (4-week average)

## Data Model

### Types

**File:** [src/types/plan.ts](src/types/plan.ts)

- Add `stepsPerWeek?: number` to `WeeklyTargets` (optional for backward compat; different units than minutes)
- Add `steps: { min: number; max: number }` to `PlanGuidanceRanges` (daily steps for display)
- Add `steps` to each plan in `PLAN_GUIDANCE`
- Add `stepsPerWeek` to `DEFAULT_WEEKLY_TARGETS` (e.g. 59,500 = midpoint of Feel Better)
- Define `STEPS_TARGET_DEFAULT = 59_500` for fallbacks

### Plan guidance for steps (daily)

| Plan             | Typical steps/day |
|------------------|-------------------|
| Feel Better      | 7,000 – 10,000    |
| Get Stronger     | 6,000 – 9,000     |
| Improve Cardio   | 8,000 – 12,000    |

- **Edit Plan guidance text:** "Typical for this plan: 7,000–10,000 steps/day" (use daily range)
- **Stepper:** weekly target; min/max from guidance × 7 (e.g. Feel Better 49,000–70,000)
- **Stepper step size:** 1,000 or 2,500

## Implementation

### 1. Types and guidance

**File:** [src/types/plan.ts](src/types/plan.ts)

- Add `stepsPerWeek?: number` to `WeeklyTargets` (optional; steps are separate from ZoneCategoryMinutes)
- Add `steps: { min: number; max: number }` to `PlanGuidanceRanges` (daily steps); add to each plan in `PLAN_GUIDANCE`
- Add `stepsPerWeek` to `DEFAULT_WEEKLY_TARGETS` (59,500)
- Add constant `STEPS_TARGET_DEFAULT = 59_500` for fallbacks

### 2. Steps data fetch

- Add `aggregatePlanStepsData()` in HealthspanAggregator (separate from zone aggregation); call from `usePlan` in parallel with `aggregatePlanZoneData`, then merge
- Use `HealthKitService.getStepSamples(startDate, endDate)`
- **Do NOT reuse** [aggregateSteps](src/services/healthspanV1_2/HealthspanAggregator.ts) date logic — it uses `dateStr.split('T')[0]` (UTC day) and would put late-evening steps in wrong day/week for users outside UTC
- **Local time (spec lines 39–50):** Use the same helpers zone data uses: `getLocalDateString`, `getWeekStart` (Mon–Sun in user's local time). For each sample: `dateKey = getLocalDateString(new Date(sample.start || sample.startDate))`; bin by dateKey; for week sums use `getWeekStart(new Date(...))` and `weekKey = getLocalDateString(weekStart)`
- Returns: `stepsToday`, `stepsThisWeek`, `stepsLastWeek`, `stepsFourWeekAverage`, `stepsDataAvailable: boolean`
- When `getStepSamples` returns null/empty (permission denied, offline, etc.): set `stepsDataAvailable: false`, zeros for counts. **Never** surface as "0 / target" — treat as Unavailable; Plan needs tri-state (value, target, availability) to distinguish "no data" from "zero steps"

### 3. Extend PlanDerivedData

**File:** [src/hooks/usePlan.ts](src/hooks/usePlan.ts)

Add:

- `stepsToday: number`
- `stepsThisWeek: number`
- `stepsLastWeek: number`
- `stepsFourWeekAverage: number | null` — avg steps per week over last 4 weeks (same pattern as Strength’s 4-week avg)
- `stepsTargetWeekly: number` — use `plan.weeklyTargets.stepsPerWeek ?? STEPS_TARGET_DEFAULT` (fallback for existing plans)
- `stepsDataAvailable: boolean` — false when HealthKit returns no samples (permission denied, empty); true otherwise

### 4. Edit Plan: add Steps section

**File:** [src/components/EditPlanScreen.tsx](src/components/EditPlanScreen.tsx)

- Add Steps section below Strength (after the `CATEGORY_KEYS` map); use separate stepper logic (not in `CATEGORY_KEYS` loop)
- Same layout as Strength: label "Steps (weekly)", stepper, guidance text, recent average
- Stepper: `stepsPerWeek`, step size 1,000 or 2,500; own increment/decrement/clamp (steps-specific min/max)
- Stepper min/max: clamp to `guidance.steps.min * 7` and `guidance.steps.max * 7` (weekly bounds from daily guidance)
- Guidance text: "Typical for this plan: {guidance.steps.min}–{guidance.steps.max} steps/day"
- "Your recent average: {stepsFourWeekAverage} steps" — avg steps per week over 4 weeks (when available); when `stepsDataAvailable === false`, show "Unavailable —" or omit the line
- Plan change: if user switches plan and current stepsPerWeek falls outside new plan’s range, allow it; stepper clamps on next +/−
- Add prop `stepsFourWeekAverage: number | null`; PlanScreen passes `zoneData.stepsFourWeekAverage`
- Persist `stepsPerWeek` via `onSave` with updated `weeklyTargets`

### 5. PlanScreen: Steps row in Today, This Week, Last Week

**File:** [src/components/PlanScreen.tsx](src/components/PlanScreen.tsx)

- Add Steps row below Strength in all three sections — **do not** add Steps to `CATEGORY_LABELS` or reuse the shared row layout
- **Unit-aware display:** PlanScreen rows hard-code "min" (lines 158, 191, 217). Steps uses counts, not minutes. Implement a dedicated Steps row (or unit-aware row) that shows `formatSteps(completed) / formatSteps(target)` **with no "min" suffix** — e.g. "8,234 / 10,000" (spec: step goals, not minute goals)
- When `stepsTargetWeekly <= 0`: hide Steps row (same pattern as other categories)
- When `stepsDataAvailable === false`: show **"Unavailable —"**; never show "0 / target"; no bar fill when unavailable
- Today: `stepsToday / (stepsTargetWeekly / 7)`, target = daily steps
- This Week / Last Week: `stepsThisWeek / stepsTargetWeekly`, `stepsLastWeek / stepsTargetWeekly`
- Bar fill: `Math.min(100, (completed / target) * 100)%` (only when stepsDataAvailable; no bar or disabled bar when unavailable)
- Add `formatSteps(n: number)` helper for comma formatting

### 6. PlanService / persistence

**File:** [src/services/PlanService.ts](src/services/PlanService.ts)

- `PlanState.weeklyTargets` persists `stepsPerWeek`; save/load as usual
- **Migration:** In `loadPlan()`, after parsing, if `parsed.weeklyTargets.stepsPerWeek == null`, set `parsed.weeklyTargets.stepsPerWeek = STEPS_TARGET_DEFAULT` (59,500) before returning

## Files to modify

1. [src/types/plan.ts](src/types/plan.ts) — add stepsPerWeek to WeeklyTargets, steps to PLAN_GUIDANCE, STEPS_TARGET_DEFAULT
2. [src/hooks/usePlan.ts](src/hooks/usePlan.ts) — fetch steps, add to PlanDerivedData (incl. stepsDataAvailable), pass stepsFourWeekAverage, stepsDataAvailable to EditPlanScreen
3. [src/services/healthspanV1_2/HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts) — add `aggregatePlanStepsData()`; same week boundaries (getWeekStart, getLocalDateString)
4. [src/components/EditPlanScreen.tsx](src/components/EditPlanScreen.tsx) — Steps section below Strength, stepsFourWeekAverage, stepsDataAvailable props
5. [src/components/PlanScreen.tsx](src/components/PlanScreen.tsx) — Steps row, "Unavailable —" when stepsDataAvailable false, formatSteps helper
6. [src/services/PlanService.ts](src/services/PlanService.ts) — migration: default stepsPerWeek for existing plans
