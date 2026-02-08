# Hostile Review: Incremental Metrics Per Run Plan

**Reviewer stance:** Assume nothing is intentional unless explicitly stated. Current implementation is source of truth. Identify functional regressions and risk only.

---

## 1. State overwrite bugs

### 1.1 Readiness handler must preserve `...prev`

**Execution order:** Readiness block runs last and calls `updateState`.

**Risk:** The plan says "merge readiness into prev.metrics" but does not explicitly say the Readiness handler must return `{ ...prev, metrics: finalMetrics, readinessComponents, readinessData, loading: false }`. If the implementation returns only `{ metrics, readinessComponents, readinessData, loading: false }` (as in current code), the merge is correct because `updateState` does `setState(prev => ({ ...prev, ...updatesObj }))`, so other keys are preserved. So no overwrite of sibling state **if** the hook’s `updateState` keeps merging at the top level. The plan does not state that the Readiness **return value** must include `...prev`; it only says "merge readiness ... into prev.metrics". So the risk is low but the plan leaves room for an implementation that replaces the whole state object instead of merging.

**Verdict:** Low risk; recommend plan explicitly requiring that the handler return an updates object that is merged with `prev` by the hook (current behavior), not a full replacement of state.

### 1.2 Functional updater and batching

**Execution order:** Sleep and Stress `.then()` callbacks run asynchronously; order relative to each other and to the synchronous base-metrics update is non-deterministic.

**Risk:** If the implementation uses the planned pattern `updateState(prev => ({ ...prev, metrics: prev.metrics ? { ...prev.metrics, ...partialFields } : { ...default, ...partialFields } }))`, each update reads the latest `prev` at the time React runs the updater. So no overwrite of one async path by another, as long as every writer uses this merge pattern. The plan does require merge-only semantics.

**Verdict:** No overwrite bug identified if implementation follows the merge semantics.

---

## 2. Promise race ordering

### 2.1 Sleep or Stress rejection at `await Promise.all([sleepPromise, stressPromise])`

**Execution order:**  
1. sleepPromise and stressPromise are created; `.then()` handlers attached.  
2. Basic metrics awaited and merged.  
3. `await Promise.all([sleepPromise, stressPromise])` — if either promise rejects, this throws.

**Current behavior:** Sleep is awaited in its own try/catch (lines 415–541). On Sleep failure we set `sleepScoreComponents: null`, `detailedSleepData: undefined`, assign default `detailedSleepData` and `totalSleepHours`, and continue to Readiness. Stress has its own try/catch (339–412); on failure we clear stress state and continue. So today, Sleep or Stress failure does **not** abort the run; we still run Readiness with defaults.

**Under the plan:** The main flow does `const [sleepResult, stressData] = await Promise.all([sleepPromise, stressPromise]);` with no try/catch specified around this await. If `sleepPromise` or `stressPromise` rejects, the rejection propagates, the main try exits, and the outer catch runs. We then set error and `loading: false` and never run the Readiness block. Readiness is never computed and never written.

**User sees:** Error message, no Readiness card update, loading stops. Today they would see Readiness (with defaulted sleep/stress) and loading stops.

**Verdict:** **Regression.** Plan must require a try/catch around `await Promise.all([sleepPromise, stressPromise])`, and in the catch set `detailedSleepData` / `totalSleepHours` / `sleepScoreComponents` (and stress state) to defaults and then proceed to the Readiness block, matching current behavior.

---

## 3. Snapshot integrity

### 3.1 Dashboard blanks for 1–2s after permissions/isAvailable

**Execution order:**  
1. User has a full dashboard from a previous run.  
2. Refetch starts: `loading: true`, `error: null`.  
3. Permissions and `isAvailable()` succeed.  
4. Plan: `updateState(prev => ({ ...prev, metrics: null }))`.  
5. No `.then()` or base merge has run yet.  
6. For ~1–2s (until Sleep or Stress `.then()` or base merge), `metrics` stays `null`.

**Current behavior:** We never set `metrics: null` during a run. So during refetch the user keeps seeing the previous run’s metrics until the first write (Stress’s full `basicHealthData`).

**Under the plan:** We intentionally clear metrics after permissions/isAvailable. So the user goes from "previous run’s data" to "metrics = null" for 1–2s, then to partial then full data.

**User sees:** All metric-dependent UI (steps, sleep, readiness, etc.) disappears for 1–2s and is replaced by loading/empty states, then comes back incrementally.

**Verdict:** **Regression.** Current behavior keeps the last-known snapshot visible until new data is written. Plan trades that for "clear then refill"; the plan does not state this UX change explicitly.

### 3.2 Partial snapshot: sleep visible, steps/HRV not yet merged

**Execution order:** Sleep `.then()` runs first (~1–2s); base metrics merge later (~3–5s).

**Risk:** For a short window we have `metrics` with sleep fields but no (or zero) steps, calories, heartRateVariability, restingHeartRate, etc. `HealthMetrics.tsx` line 223: `if (!metrics) return false`. Line 229: `metrics.sleepDuration > 0` (no optional chaining). Line 235: `metrics.heartRateVariability > 0`. So when metrics is sleep-only, `heartRateVariability` may be undefined (if not in default) and `undefined > 0` is false. So `hasUsableData` can be false until base merges. The plan says "UI already handles partial metrics (undefined ≠ stale)" but does not cite where each consumer is proven to tolerate missing/undefined base fields. One place (hasUsableData) is tolerant (no crash); behavior may change (e.g. "available" vs "missing" until base merges).

**User sees:** Sleep card can show real data while "watch-quality" / data status still shows missing until base (and later Readiness) merge.

**Verdict:** **Risk, not proven.** Plan assumes UI tolerates partial metrics; reviewer does not assume. Recommend verifying every `metrics` consumer (HealthMetrics, SleepScoreDetailsScreen, HealthAppScreen, etc.) for a metrics object that has only sleep (or only stress) fields and that required HealthMetrics keys are either present or safely handled (optional chaining / fallbacks). No crash found in sampled code; behavioral differences (e.g. hasUsableData) are possible.

### 3.3 defaultMetricsForSleepOnly / defaultMetricsMinimal completeness

**Risk:** The plan says "only required fields for HealthMetrics" but does not list them. If a default is missing a required key, TypeScript or runtime access (e.g. `metrics.someRequiredField`) can break. Current Sleep fallback (lines 468–489) explicitly lists every field. Plan leaves default shape to implementation.

**Verdict:** **Implementation risk.** Plan should either list required HealthMetrics keys for both defaults or reference the existing Sleep fallback as the canonical shape for "full default when prev.metrics is null".

---

## 4. Failure-mode regressions

### 4.1 Throw after `metrics: null` but before any merge

**Execution order:**  
1. Permissions and isAvailable succeed.  
2. Plan: `updateState(prev => ({ ...prev, metrics: null }))`.  
3. sleepPromise and stressPromise started; base metrics Promise.all started.  
4. Before any `.then()` or base merge runs, something throws (e.g. `Promise.all` for basic metrics rejects, or an unhandled rejection in the main try).  
5. Outer catch runs: `updateState(prev => ({ ...prev, error: errorMessage, loading: false }))`.  
6. We do **not** restore `metrics`.

**Current behavior:** We never set `metrics: null`. So on any throw we only set error and loading; previous run’s metrics remain.

**Under the plan:** We have already set `metrics: null`. After the throw we leave `metrics` null. So the user ends up with error + loading false + **metrics null**.

**User sees:** Dashboard is blank (no numbers), error message, no loading spinner. Today they would still see the previous run’s data plus error.

**Verdict:** **Regression.** Plan avoids clearing on permission/availability failure but does not address "clear then throw before first write". To preserve current behavior we must either (a) not set `metrics: null` until the first successful merge, or (b) in the outer catch, restore metrics from the previous state (e.g. do not set `metrics: null` in the update on error), or (c) explicitly document that "one bad fetch after clear blanks the dashboard".

### 4.2 Mid-run refetch: run 2 clears and blanks run 1’s data

**Execution order:**  
1. Run 1 in progress; user already has run 1 Sleep + base on screen.  
2. User triggers refetch (run 2). runId becomes run 2.  
3. Run 2: loading true, then permissions + isAvailable, then `metrics: null`.  
4. Run 1’s metrics are replaced by null.  
5. Run 2’s Sleep `.then()` has not run yet.  
6. For 1–2s the user sees null (or loading) instead of run 1’s data.

**Current behavior:** We do not clear metrics on refetch start. Run 1’s data stays visible until run 2 writes.

**Under the plan:** We clear metrics at the start of run 2 (after permissions/isAvailable). So run 1’s data disappears as soon as run 2 passes those checks.

**User sees:** Valid data from run 1 disappears and is replaced by loading/empty for 1–2s until run 2’s first write.

**Verdict:** **Regression.** Invariant "previous run’s data remains visible until the new run writes" is broken. Plan does not state this trade-off.

---

## 5. Run-to-run invariants

### 5.1 "Last-known data on error" invariant

**Current behavior:** On permission denied, HealthKit unavailable, or any throw, we never clear metrics. So the user always keeps the last successful snapshot when an error occurs.

**Under the plan:** We preserve that only for permission/availability failure. For any throw **after** we have set `metrics: null`, we leave metrics null (see 4.1).

**Verdict:** **Regression** (same as 4.1).

### 5.2 loading and metrics consistency

**Current behavior:** We set `loading: true` at start. First metrics write is Stress’s full object (after await basic metrics and await Stress). So we never show `loading: true` with `metrics: null` after a previous successful load; we only show it when there was no prior data or we’re in the very first load.

**Under the plan:** After permissions/isAvailable we set `metrics: null`. So we can have `loading: true` and `metrics: null` even when the user had data from a previous run. So "loading" can mean "we had data and we just cleared it".

**Verdict:** **Behavioral change.** The combination (loading: true, metrics: null) can now occur on every refetch after permissions, not only on first load or when there was no data. Plan does not call this out.

---

## Summary table

| #   | Issue | Execution order / condition | User sees (regression) | Regression? |
|-----|-------|-----------------------------|-------------------------|------------|
| 2.1 | Sleep/Stress rejection aborts run | await Promise.all([sleep, stress]) with no try/catch | Error, no Readiness; today: Readiness with defaults | **Yes** |
| 3.1 | Clear metrics after permissions | Every refetch after permissions + isAvailable | Dashboard blanks 1–2s then refills | **Yes** |
| 3.2 | Partial metrics (sleep-only) | Sleep .then() before base merge | Sleep real, hasUsableData/etc. may differ until base merges | **Risk** (not proven safe everywhere) |
| 3.3 | Incomplete default metrics | When prev.metrics is null in Sleep/Stress handlers | Possible crash or wrong types if a required key is missing | **Risk** |
| 4.1 | Throw after clear, before first write | Any throw after metrics: null, before any merge | Blank dashboard + error; today: previous data + error | **Yes** |
| 4.2 | Refetch clears previous run | Run 2 starts, passes permissions, sets metrics: null | Run 1 data disappears for 1–2s | **Yes** |
| 5.1 | Same as 4.1 | — | — | **Yes** |
| 5.2 | loading + metrics: null on refetch | Every refetch after permissions | Loading with no numbers where before there were numbers | **Behavioral change** |

---

## Recommendations (breakage/risk only)

1. **Promise.all rejection:** Add an explicit step: wrap `await Promise.all([sleepPromise, stressPromise])` in try/catch; on catch set `detailedSleepData`, `totalSleepHours`, and stress/sleep state to defaults and still run the Readiness block so Sleep/Stress failure does not abort the run.
2. **Blank after clear on throw:** Either (a) set `metrics: null` only when the first successful partial write is about to run (e.g. right before the first updateState that sets metrics), or (b) in the outer catch, avoid overwriting metrics when setting error (e.g. do not include metrics in the error update so previous metrics remain), or (c) document that clearing can blank the dashboard on any subsequent failure.
3. **Mid-run refetch blank:** Document that refetch intentionally clears the previous run’s snapshot after permissions so the UI can show loading/empty for 1–2s; or change design so we do not clear until the first write of the new run.
4. **Partial metrics:** Add a verification step: for a metrics object that has only sleep fields (or only stress fields), confirm every consumer (HealthMetrics, SleepScoreDetailsScreen, HealthAppScreen, healthState, etc.) handles missing/undefined base fields without crash and document any intentional behavior change (e.g. hasUsableData).
5. **Default metrics shape:** Require that `defaultMetricsForSleepOnly()` and `defaultMetricsMinimal()` include every required key of `HealthMetrics` (list them or reference the current Sleep fallback object at lines 468–489).

No style or improvement suggestions; only breakage and risk as requested.
