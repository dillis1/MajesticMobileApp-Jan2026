# Plan: Sleep & Readiness Cache Integration (Aligned with Approved Plan)

## Goal

Implement Phase 1 Sleep & Readiness from the Progressive Loading All Tiles plan: cache-first via FinalizationService, episode selection via SleepConsistencyService, `finalizeAt = episodeEnd + 3h` (or noon fallback), and `{ hasData: false }` for no-episode days.

---

## Approved Plan Requirements (Phase 1)

| Requirement | Implementation |
|-------------|----------------|
| Episode selection | Merge segments ≤90 min, longest episode ending on D (SleepConsistencyService) |
| `finalizeAt` | episodeEnd + 3h when episode exists; noon local when no episode |
| `{ hasData: false }` | Stored when no episode ends on D; UI renders "no data" |
| FinalizationService | Shared store: `{ date, episodeEnd, finalizeAt, sleepSummary, readinessResults }` |
| Cache-first | Load from FinalizationService at start; show immediately when available |
| Readiness | Same finalizeAt as Sleep; uses Sleep D; shares store |

---

## Architecture

```
useHealthDataConsolidated
    │
    ├─► Cache-first: getFinalizationEntry(todayStr)
    │       │
    │       ├─► Entry exists && has data? → hydrate state, loading=false, return
    │       └─► Entry exists && hasData: false? → hydrate "no data" UI, return
    │
    └─► Cache miss: compute Sleep + Readiness
            │
            ├─► SleepFinalizationService.computeForDate(dateStr)
            │       ├─► getSleepPeriodsForDate → raw samples
            │       ├─► selectMainSleepForDay(samples, dateStr)
            │       ├─► No episode? → { hasData: false, finalizeAt: noon }
            │       └─► Episode? → filter samples, ingest+parse → DetailedSleepStats
            │                     → SleepScoreComponents, finalizeAt = episodeEnd + 3h
            │
            ├─► Compute Readiness (uses Sleep D from above)
            │
            └─► setFinalizationEntry({ date, episodeEnd, finalizeAt, sleepSummary, readinessResults })
```

---

## Implementation Steps

### 1. Add noon fallback helper to FinalizationService

**File:** `src/services/FinalizationService.ts`

- Add `getNoonFinalizeAt(dateStr: string): string` — returns noon local for date D as ISO string. Used when no episode ends on D.

### 2. Add `getSleepAnalysisFromSamples` to HealthKitBridge

**File:** `src/services/HealthKitBridge.ts`

- Add public method `getSleepAnalysisFromSamples(samples: HealthKitSample[]): Promise<SleepAnalysisResult>` that:
  - Runs `ingestSleepSamplesWithRepair(samples)`
  - Calls existing `parseSleepStages` logic on ingested samples (may need to extract or make accessible)
  - Returns the same shape as `getDetailedSleepData`

Note: `parseSleepStages` is private. Options: (a) extract to a static/standalone function used by both paths, or (b) add a new public method that delegates to the internal logic.

### 3. Create SleepFinalizationService

**File:** `src/services/SleepFinalizationService.ts` (new)

Responsibilities:
- `computeSleepForDate(dateStr: string): Promise<SleepFinalizationResult>`
  - Fetch samples via `HealthKitService.getSleepPeriodsForDate(new Date(dateStr + 'T12:00:00'))`
  - Convert to `{ startDate, endDate }[]` for SleepConsistencyService
  - Call `selectMainSleepForDay(records, dateStr)`
  - **If null:** return `{ hasData: false, episodeEnd: null, finalizeAt: getNoonFinalizeAt(dateStr), sleepSummary: NO_DATA_SENTINEL }`
  - **If episode found:**
    - Filter raw samples to those overlapping `[episode.startMs, episode.endMs]`
    - Call `HealthKitService.getSleepAnalysisFromSamples(filteredSamples)`
    - Map to SleepScoreData via HealthKitDataMapper, compute SleepScoreComponents
    - Return `{ hasData: true, episodeEnd: episode.endDate.toISOString(), finalizeAt: getFinalizeAt(episode.endMs, 3), sleepSummary: { sleepScoreComponents, detailedSleepData } }`

### 4. Extend FinalizationService schema for UI shapes

**File:** `src/services/FinalizationService.ts`

- `sleepSummary` and `readinessResults` are `Record<string, unknown> | NO_DATA_SENTINEL`
- Store full UI shapes: `sleepSummary = { sleepScoreComponents, detailedSleepData }` (or NO_DATA_SENTINEL)
- `readinessResults = { readinessComponents, readinessData }` (or NO_DATA_SENTINEL)

No schema change required; the existing type allows this.

### 5. Integrate into useHealthDataConsolidated

**File:** `src/hooks/useHealthDataConsolidated.ts`

**At start of refetch (before sleepPromise):**
1. `todayStr = getLocalDateString(new Date())`
2. `entry = await getFinalizationEntry(todayStr)`
3. If `entry` exists:
   - If `entry.sleepSummary === NO_DATA_SENTINEL`: set state with empty sleep/readiness components, `loading: false`, return
   - Else: hydrate state from `entry.sleepSummary` and `entry.readinessResults`, update metrics, `loading: false`, return (cache-first hit)

**Compute path (when no entry or first load):**
1. Replace `calculateSleepScore` usage with `SleepFinalizationService.computeSleepForDate(todayStr)`
2. If `sleepResult.hasData === false`: set empty components, compute Readiness with empty sleep (or skip), create entry with NO_DATA_SENTINEL for both, save
3. If `sleepResult.hasData === true`: use sleepSummary for Sleep; compute Readiness (unchanged logic, uses detailedSleepData); create entry with both payloads; save via `setFinalizationEntry`

**Provisional vs finalized:** The plan says "derive isFinalized at read time: now > finalizeAt". For cache-first we use the entry whenever it exists. We don't block on isFinalized for display—we show cached data. The finalizeAt is metadata for when data is considered "frozen" (e.g. for analytics or future invalidation rules).

### 6. Handle Readiness when Sleep has no data

When `sleepSummary === NO_DATA_SENTINEL`, Readiness for day D also stores `{ hasData: false }`. The readiness calculation typically needs sleep duration; use 0 or defaults when no sleep, and store NO_DATA_SENTINEL for readinessResults.

---

## Files to Create / Modify

| File | Action |
|------|--------|
| `src/services/FinalizationService.ts` | Add `getNoonFinalizeAt` |
| `src/services/HealthKitBridge.ts` | Add `getSleepAnalysisFromSamples` (or extract parse logic) |
| `src/services/SleepFinalizationService.ts` | **Create** — episode selection, compute sleep for date |
| `src/hooks/useHealthDataConsolidated.ts` | Cache-first from FinalizationService; replace calculateSleepScore with SleepFinalizationService |

---

## Testing

1. **First launch, has sleep:** Full fetch, episode selected, Sleep+Readiness computed, entry saved with finalizeAt.
2. **Force close, reopen:** Load from FinalizationService in <1s.
3. **New day:** New date = new key, cache miss, full fetch.
4. **No episode (e.g. stayed up past midnight):** Noon fallback, `{ hasData: false }` stored, UI shows "no data".
5. **Shift worker / fragmented sleep:** Merge ≤90 min, longest episode ending on D selected.

---

## Deviations from Approved Plan

None. This plan implements Phase 1 as specified.

---

## Out of Scope (other phases)

- Phase 4: Stress cache (`stress_{date}`)
- Phase 4: Training Load cache
- HR backfill invalidation (intentionally removed earlier due to 20–30s delay)
