# Diagnosis: Plan Tile Slow First Load (2+ Minutes)

## Summary

On **first load with no cache**, the Plan tile waits for `Promise.all([aggregatePlanZoneData(age), aggregatePlanStepsData()])` in [usePlan.ts](src/hooks/usePlan.ts) (lines 283–286). Both run in parallel; the slower of the two determines how long the tile stays in "Loading...". The likely causes are **zone aggregation** (many HR fetches + one very large HR fetch), and possibly **steps** (one 30-day HealthKit call).

---

## 1. Plan data flow (first load, no cache)

- **usePlan** `refetch()` runs on mount (and again when `readinessScore`, `vo2MaxValue`, or `fitnessLoadComplete` change).
- If `loadPlanCache()` returns null, the code does:
  - `const [zones, steps] = await Promise.all([aggregatePlanZoneData(age), aggregatePlanStepsData()]);`
- The Plan tile shows loading until this `Promise.all` resolves and `setZoneData` / `setLoading(false)` run.
- So total first-load time ≈ **max(aggregatePlanZoneData time, aggregatePlanStepsData time)**.

---

## 2. What’s slow in `aggregatePlanZoneData` ([HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts))

Rough order of work:

| Step | What it does | Likely cost |
|------|----------------|-------------|
| 1 | `getWorkoutSamples(4 weeks)` | 1 HealthKit call, usually fast. |
| 2 | `getHRmaxForZones(age)` | AsyncStorage + in-memory; fast. |
| 3 | `buildRHRByDateMap(4 weeks)` | 1 call: `getRestingHeartRateSamples(4 weeks)`. Moderate. |
| 4 | `loadZoneCache()` | AsyncStorage; fast. |
| 5 | **For each workout** (e.g. 10–30 in 4 weeks): `await calculateWorkoutZones(workout, ...)` | **Per workout:** `getHeartRateSamplesInRange(workout.startDate, workout.endDate)` (line 646). So **N workouts ⇒ N sequential HR fetches**. Can be very slow if N is large or HR queries are slow. |
| 6 | **After the loop:** `getHeartRateMetadataInRange(hrWindowStart, hrWindowEnd)` with **180-day window** (lines 1336–1343) | **Critical:** In [HealthKitBridge.ts](src/services/HealthKitBridge.ts) (872–876), this is implemented as **getHeartRateSamplesInRange(180 days)** and then counting samples and finding the latest. So it pulls **all HR samples for 6 months** only to compute count and latest timestamp. This is the **strongest candidate for a 1–2+ minute delay**. |

So the two main cost centers in zone aggregation are:

1. **Many sequential HR fetches** – one per workout in the 4-week window.
2. **Single huge HR fetch** – 180 days of HR samples at the end, only used for cache invalidation metadata.

Steps were added to the Plan by also calling `aggregatePlanStepsData()` in the same `Promise.all`. That doesn’t change how zone aggregation works, but it does mean the Plan tile waits for **both** zones and steps. If steps were added and the 180-day HR metadata was added around the same time, the perceived “slowdown when steps were added” could actually be dominated by the new zone/HR logic (especially the 180-day HR fetch).

---

## 3. What’s slow in `aggregatePlanStepsData` ([HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts))

- Calls `getPlanStepsByDateWithBackfillCheck(day30Ago, now)` (line 1136).
- That calls **one** HealthKit API: `HealthKitService.getDailyStepStatistics(startDate, endDate)` for a **30-day range** (lines 399–402).
- So steps are a **single 30-day step query**, not 30 separate day queries. Whether it’s slow depends entirely on the native implementation of `getDailyStepStatistics`. If the native side does 30 separate day queries or a heavy aggregation, it could add seconds; if it’s one efficient range query, it’s likely modest.

So steps *can* contribute to the 2+ minutes, but the **primary suspect** for that magnitude is zone aggregation, especially the 180-day HR metadata call.

---

## 4. Dependency chain (when does Plan start?)

- **usePlan**(readinessScore, vo2MaxValue, { fitnessLoadComplete: !fitnessLoading }) in [HealthMetrics.tsx](src/components/HealthMetrics.tsx).
- `refetch` is in the dependency array of the effect that runs it; `refetch` depends on `[age, readinessScore, vo2MaxValue, fitnessLoadComplete]`.
- So when Fitness finishes loading, `fitnessLoadComplete` flips to true, `refetch` is recreated, and the effect runs again. The **first** run happens on mount (with whatever readiness/vo2/fitness state exists then). So the Plan can start its first load before Fitness is done; it doesn’t block on Fitness. The 2 minutes is therefore the time for the **first** `Promise.all([aggregatePlanZoneData, aggregatePlanStepsData])` that runs (when there’s no cache), not “waiting for Fitness.”

---

## 5. Root causes (in order of likelihood)

1. **180-day HR fetch for metadata**  
   At the end of `aggregatePlanZoneData`, `getHeartRateMetadataInRange(hrWindowStart, hrWindowEnd)` is implemented as “fetch all HR samples for 180 days, then compute count and latest timestamp.” That can easily take 1–2+ minutes with a lot of data. **Fix:** Implement metadata without pulling all samples (e.g. native “count” + “latest sample” only, or a bounded query for “last 1 sample” and a separate count if the platform allows).

2. **Sequential per-workout HR fetches**  
   For every workout in the 4-week window, `calculateWorkoutZones` does `await getHeartRateSamplesInRange(workout.startDate, workout.endDate)`. With 20 workouts that’s 20 sequential HealthKit calls. **Fix:** Batch or parallelize (e.g. fetch HR for the whole 4-week range once and slice by workout in JS), or at least run workout zone calculations in parallel (with a cap) so HR fetches overlap.

3. **Steps 30-day call**  
   Single `getDailyStepStatistics(30 days)` call. If the native implementation is slow, it adds to total time. **Fix:** Profile the native implementation; if it’s doing many per-day queries, replace with one range query or a more efficient API.

4. **RHR 4-week call**  
   `buildRHRByDateMap` does one `getRestingHeartRateSamples(4 weeks)`. Usually smaller than 180 days of HR, but worth measuring if you add timing.

---

## 6. Recommended next steps

1. **Add timing logs** (e.g. in `usePlan` and inside `aggregatePlanZoneData` / `aggregatePlanStepsData`) to confirm:
   - Time for `aggregatePlanZoneData` vs `aggregatePlanStepsData`.
   - Inside `aggregatePlanZoneData`: time before the workout loop, time for the loop (per-workout HR), and time for `getHeartRateMetadataInRange`.
2. **Change or replace the 180-day HR metadata call** so it does not fetch all HR samples (e.g. native “count” + “latest” only, or a small bounded query). This alone could remove most of the 2-minute delay.
3. **Reduce or parallelize per-workout HR work** (one range fetch for 4 weeks and slice in JS, or parallel workout processing with a concurrency limit).
4. **Optionally** show the Plan tile from **zone data only** on first load (e.g. show zones, “Steps loading…” or placeholder) and merge steps in when `aggregatePlanStepsData()` completes, so perceived first load is faster even if steps are slow.

---

## 7. Files to change (for fixes)

| Goal | File(s) |
|------|---------|
| Stop 180-day full HR fetch for metadata | [HealthKitBridge.ts](src/services/HealthKitBridge.ts) `getHeartRateMetadataInRange`; and/or [HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts) (call site and invalidation logic). |
| Parallelize or batch per-workout HR | [HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts) `aggregatePlanZoneData` and `calculateWorkoutZones`. |
| Show Plan from zones first, steps later | [usePlan.ts](src/hooks/usePlan.ts) (e.g. set zoneData from zones only, then merge steps when steps resolve). |
| Add timing | [usePlan.ts](src/hooks/usePlan.ts), [HealthspanAggregator.ts](src/services/healthspanV1_2/HealthspanAggregator.ts). |
