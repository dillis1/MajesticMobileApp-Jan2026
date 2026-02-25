# Banner flip diagnostic logging

## What we know

When you tap "Check Again", the app finds health data and Sleep/Readiness tiles move to the top. Then something runs again and the "Health data not available yet" banner comes back and the two tiles move to the end. We know the following from the code:

- **The flip always comes from the health-data hook.** Every refresh path (Check Again, pull-to-refresh, and the initial load) goes through `refetch` → `fetchHealthData` in `useHealthDataConsolidated.ts`. There is no other place that sets sleep/readiness or loading in a way that would show the banner.

- **Several code paths inside that hook can leave the UI in "no data".** (1) A second run of `fetchHealthData` (e.g. the mount effect running again, or the component remounting) can do a cache-first read and merge old empty cache into state, then set loading false. (2) Inside a single run, when Stress finishes the hook merges "basic" metrics that have sleep duration and readiness set to zero; if loading is later set to false before Sleep/Readiness complete (e.g. an error or the "no sleep data" path), the banner will show. (3) The readiness error path and the "no sleep data" path both set readiness to null and loading to false, which is enough to show the banner.

So we know *how* the banner can reappear (which functions and which updates), but we do **not** know *which* of those is actually happening in your case—one run or two, cache merge or error path, and in what order.

## What we don't know

- Whether one or two (or more) runs of `fetchHealthData` happen when the banner reappears.
- Which exact update (cache merge, stress-only merge, readiness catch, no-sleep path, success path, or outer catch) is the one that leaves the screen in "no data" with loading false.
- Whether the mount effect is running again after Check Again (e.g. because `fetchHealthData`'s identity changed) or the component is remounting.

Until we see a trace of runs and updates in order, the diagnosis stays "one of these mechanisms" instead of "this one."

## Why this logging will conclusively prove what's wrong

We will add a small set of logs with a single tag `[BANNER_TRACE]` and always include the current run id. That will give a timeline of:

1. **When each run of fetchHealthData starts** — and whether it was from the mount effect (no forceRefresh) or from refetch (with or without forceRefresh). So we will see if there are two runs and which one is cache-first.

2. **Which update path runs in each run** — every place that can leave the UI in "no data" (or that sets loading false) will log once when it does that update. So we will see the exact sequence: e.g. "run A started with forceRefresh true → success path loading=false → run B started with forceRefresh false → second cache-hit merge loading=false." That tells us which path overwrote the good state.

3. **When the banner actually turns on** — optionally we log when `shouldShowBanner` becomes true and what the inputs were. That ties the visible flip to a specific run and update in the trace.

4. **Banner-input snapshot on every update** — For each update log we also log the minimal state that drives the banner: `loading`, `sleepPresent`, `readinessPresent`, `stressPresent`. That way we don't have to infer: we see exactly which state each path produced. The update that shows `loading=false` and missing sleep or readiness is the one that turned the banner on. No interpretation required; the trace becomes proof.

## What to add

### 1. useHealthDataConsolidated.ts — when fetchHealthData runs

- At the very start of `fetchHealthData` (right after `const runId = ...`):  
  Log `[BANNER_TRACE] fetchHealthData START`, `runId`, `forceRefresh`.
- At the start of the mount effect that calls `fetchHealthData()`:  
  Log `[BANNER_TRACE] mount effect calling fetchHealthData()`.
- Inside `refetch`, before `await fetchHealthData(...)`:  
  Log `[BANNER_TRACE] refetch calling fetchHealthData`, `forceRefresh: options?.forceRefresh`.

### 2. useHealthDataConsolidated.ts — every path that can show the banner

Log once per path when it performs the update. **Include in every update log:** `runId` and the **banner-input snapshot**: `loading`, `sleepPresent`, `readinessPresent`, `stressPresent`. Use one format (the four booleans); avoid repeating e.g. "loading=false" in the message text when you already log `loading`.

**Snapshot definition (must match the banner):** Define the three "Present" booleans so they mirror the checks HealthMetrics uses for the banner. That is: the same conditions as `hasSleepData` / `hasReadinessData` / `hasStressData` (and `isSleepScoreRealData` where sleep/readiness depend on it). Do not log "final score exists" if the banner keys off something else; keep the hook’s snapshot and the UI’s banner logic in sync.

**Derive snapshot from the payload you write, not from React state.** Compute the four booleans from the payload you pass to `updateState(...)` (or from the object you built immediately before that). Do not read from current React state; async setState batching can make a state-based snapshot misleading.

**Paths to instrument:** Keep the first cache-hit merge even though it doesn’t set loading=false; it can explain how empty data was reintroduced before a later update.

- First cache-hit merge:  
  `[BANNER_TRACE] update: first cache-hit merge`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- Stress-complete merge:  
  `[BANNER_TRACE] update: stress-complete merge`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- Second cache-hit merge:  
  `[BANNER_TRACE] update: second cache-hit merge`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- Readiness catch:  
  `[BANNER_TRACE] update: readiness catch`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- No-sleep path:  
  `[BANNER_TRACE] update: no-sleep path`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- Success path:  
  `[BANNER_TRACE] update: success path`, runId, loading, sleepPresent, readinessPresent, stressPresent.
- Outer catch:  
  `[BANNER_TRACE] update: outer catch`, runId, loading, sleepPresent, readinessPresent, stressPresent.

### 3. HealthMetrics.tsx (optional)

- If you need to confirm the UI side: in `shouldShowBanner` useMemo, when the value is true, log `[BANNER_TRACE] shouldShowBanner=true` plus the inputs (e.g. loading, hasSleepData, hasReadinessData, hasStressData). Keep it short. You may omit this if the per-update snapshot in the hook is enough and you don’t suspect the banner formula itself.

## How to use the logs

1. Reproduce: open app (or pull-to-refresh), tap "Check Again" when the banner is shown, wait until data appears and then the banner comes back.
2. Grep the logs for `[BANNER_TRACE]`.
3. Read the sequence: count runs (START lines), see which update is the last one for each run before the next START (if any), and when `shouldShowBanner=true` appears.
4. Conclude: Find the update line where `loading=false` and (`sleepPresent=false` or `readinessPresent=false`). That line is the one that produced the banner; its path name and runId are the culprit.

## Verification

- All logs use the same tag so one grep returns the full story.
- Every run has a unique runId so we can tell which run did which update.
- No behavior change: only logging; no logic or state changes.
