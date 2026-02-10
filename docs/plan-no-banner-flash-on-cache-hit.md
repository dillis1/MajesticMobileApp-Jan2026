# Plan: Fix Banner Flash on Cache Hit

## Goal

Prevent the "No Data" banner from flashing when Sleep+Readiness load from cache but Stress hasn't finished. Don't return early on cache hit; hydrate immediately, continue to Stress, and only set `loading: false` when all signals are resolved.

## Flow Change

| Current | New |
|---------|-----|
| Cache hit → hydrate → `loading: false` + return | Cache hit → hydrate → continue to Stress + basic metrics |
| Never fetches Stress | Fetches Stress, then hits "cache hit (after Stress)" block |
| Banner shows (~0.5s) until Stress loads elsewhere | No banner — `loading: false` only when Stress resolved |

## Safety rationale

The plan is safe as long as the stress-block guard (Step 2) is included. Removing the early return simply lets the existing stress/basic-metrics pipeline run; the cache-hit block later in the file already handles merging cached Sleep/Readiness with the newly fetched Stress data and setting `loading: false`. The only real hazard is that the Stress update currently overwrites `metrics` with a zeroed template — gating that assignment when `cachedEntry` is true keeps the cache-hydrated rings intact until the final merge. No other functional regressions showed up in the walk-through.

---

## Implementation

**File:** `src/hooks/useHealthDataConsolidated.ts`

### 1. Immediate cache-hit block (~lines 203–232)

- Remove `loading: false` from `updateState`
- Remove the `return` statement
- Keep hydrate; fall through to Stress + basic metrics

### 2. Stress block (~line 352)

- On cache hit: do not overwrite `metrics` (else Sleep/Readiness rings flash 0/locked)
- Only add `stressData` and `stressScoreComponents`; cache-hit block will merge

```ts
updateState(prev => ({
  ...prev,
  stressData,
  stressScoreComponents,
  ...(cachedEntry ? {} : { metrics: basicHealthData }),
}));
```

### 3. BANNER_DEBUG log

- Update or remove the immediate-hydrate log (no longer sets `loading: false`)

---

## Functional Check (summary)

| Check | Result |
|-------|--------|
| Stress overwrites metrics | **Fix required** — skip metrics update when `cachedEntry` (rings flash otherwise) |
| Variables in scope | OK |
| Bail path | OK — cache-hit block runs before `if (!sleepPromise) return` |
| Stress failure | OK — banner shows as expected |
| Empty cache | OK — banner shows as expected |
