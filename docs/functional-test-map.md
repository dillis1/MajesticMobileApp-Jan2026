# Functional Test Map

For each major user-facing feature, the 1-3 functions whose correct behavior is the best proxy for that feature working end-to-end.

---

## 1. App Startup (First Open)

### `fetchHealthData` — `src/hooks/useHealthDataConsolidated.ts` line 182

- **What it does**: First paint of HealthMetrics triggers a full health fetch; requests HealthKit permissions if not yet granted, then orchestrates Sleep/Readiness/Stress/VO2 data loading.
- **Inputs**: `permissionState`, HealthKit availability.
- **Expected output**: All health cards populated, `loading` becomes false, `permissionState` is `'granted'`.
- **Failure**: Permission denied error, empty cards, stuck loading spinner, Alert with error.

### `AnonymousUserService.runBootstrap` — `src/services/AnonymousUserService.ts` line 138

- **What it does**: Creates/loads anonymous user ID, session count, install time; POSTs to Supabase `anonymous_users`; fetches debug flags.
- **Inputs**: AsyncStorage state, device info, network.
- **Expected output**: Identity persisted in AsyncStorage, Supabase row created, `[AnonymousUser] Bootstrap complete` logged.
- **Failure**: `[AnonymousUser] Bootstrap failed:` logged, no Supabase tracking, but app continues (non-blocking).

---

## 2. Subsequent Opens / Foreground Resume

### `reloadFromCacheOnly` — `src/hooks/usePlan.ts` line 251

- **What it does**: On AppState `'active'`, re-reads Plan data from AsyncStorage cache (no HealthKit queries). Updates UI with whatever was last saved.
- **Inputs**: Cached plan data, current `planState`, `readinessScore`.
- **Expected output**: Zone data + steps refresh from cache instantly. No loading spinner.
- **Failure**: No-op if cache is missing or corrupt — UI stays stale from prior session.

### `loadAndCalculate` (stress reload) — `src/components/HealthMetrics.tsx` line 638

- **What it does**: On foreground, reloads stress state from persistence and replays HR/HRV windows after the last sleep boundary.
- **Inputs**: Persisted stress state, HealthKit sleep + HR/HRV samples.
- **Expected output**: Updated stress score reflecting latest data.
- **Failure**: `Error loading/calculating stress:` logged; stress card stays stale.

---

## 3. Plan Data Loading (Cache + Background Refresh)

### `refetch` — `src/hooks/usePlan.ts` line 267

- **What it does**: Orchestrates the entire Plan loading pipeline: loads plan config, checks cache, shows cached data instantly, then kicks off background HealthKit aggregation (once per day).
- **Inputs**: `age`, `readinessScore`, `vo2MaxValue`, `fitnessLoadComplete`.
- **Expected output**: Plan tile renders from cache immediately (`setLoading(false)` at line 332), background refresh updates silently.
- **Failure**: `REFETCH_SKIPPED_ALREADY_COMPUTING`; stuck loading; error `'Plan will update shortly. Pull to refresh.'` when lock denied.

### `startAggregation` — `src/hooks/usePlan.ts` line 300

- **What it does**: Runs `Promise.all([aggregatePlanZoneData, aggregatePlanStepsData])`, updates UI state, saves results to cache.
- **Inputs**: Plan config, user age, HealthKit data.
- **Expected output**: `setZoneData` with fresh data, `savePlanCache(zones, steps)` succeeds, native refresh notified.
- **Failure**: `setError` with exception message; cache not updated; `endPlanRefresh(false, ...)`.

### `loadPlanCache` — `src/services/healthspanV1_2/HealthspanAggregator.ts` line 1107

- **What it does**: Reads plan cache from AsyncStorage; validates date matches today; optionally checks workout-based invalidation.
- **Inputs**: Optional `{ runId, skipInvalidation }`.
- **Expected output**: `{ zoneData, stepsData }` on cache hit; `null` on miss.
- **Failure**: Returns `null` (miss) — triggers slower HealthKit aggregation path. Logs `[PlanZoneDiagnostic:CACHE] MISS`.

---

## 4. Plan Zone and Steps Aggregation

### `aggregatePlanZoneData` — `src/services/healthspanV1_2/HealthspanAggregator.ts` line 1363

- **What it does**: Loads 28 days of workouts from HealthKit, computes per-workout HR zones, rolls up today / this week / last week / 4-week average minutes.
- **Inputs**: `chronoAgeYears`, optional `runId`, `runSeq`.
- **Expected output**: `PlanZoneData` with `todayCompleted`, `thisWeekCompleted`, `lastWeekCompleted`, `fourWeekAverage`, plus workout summaries.
- **Failure**: All zeros if HealthKit returns empty (silent via `promisifySamples`); long runtime (2-5s is normal, longer is a problem).

### `aggregatePlanStepsData` — `src/services/healthspanV1_2/HealthspanAggregator.ts` line 1295

- **What it does**: Fetches 30 days of daily step totals via `getPlanStepsByDateWithBackfillCheck` (with fallback to `getStepSamples`), sums into today / this week / last week.
- **Inputs**: None explicit (uses current date + HealthKit).
- **Expected output**: `PlanStepsData` with `stepsDataAvailable: true` when HealthKit returns data.
- **Failure**: `[PlanSteps] Both primary and fallback returned empty` — all zeros, `stepsDataAvailable: false`, steps section hidden.

---

## 5. Web Sync (Mobile to Web)

### `syncSignals` — `src/services/WebSyncService.ts` line 134

- **What it does**: Gathers all health signals, POSTs to `/api/mobile/signals/sync`, persists `last_synced_at`.
- **Inputs**: Stored auth token, `BASE_URL`, `sinceDate` from last sync.
- **Expected output**: `SyncResult` with `points_written` > 0; `LAST_SYNCED_KEY` updated in AsyncStorage.
- **Failure**: Throws `Not signed in` / `Session expired` (401) / generic sync error; web app never receives data.

### `gatherPlan` — `src/services/WebSyncService.ts` line 340

- **What it does**: Cache-first: reads plan data from `loadPlanCache({ skipInvalidation: true })`, falls back to fresh HealthKit aggregation with zero-guard.
- **Inputs**: `sinceDate`, user age, plan cache state.
- **Expected output**: Array of week objects with zone minutes, steps, and planned targets.
- **Failure**: Returns `[]` (no plan sent) if: no age, no cache + HealthKit zeros, or cache miss + HealthKit failure. `signals.plan` absent from payload.

### `gatherSignals` — `src/services/WebSyncService.ts` line 180

- **What it does**: Runs all 7 signal gatherers in parallel via `Promise.allSettled`; attaches non-empty results to the payload.
- **Inputs**: `sinceDate`.
- **Expected output**: `Record<string, unknown>` with keys for each signal that has data.
- **Failure**: Individual gatherers fail silently (settled); missing keys in payload; web app sees partial data.

---

## 6. Physical Effort Tracking

### `PhysicalEffortService.calculate` — `src/services/PhysicalEffortService.ts` line 362

- **What it does**: Detects effort source (Physical Effort vs Active Energy), fetches today's value, builds 30-day history/baseline, computes `todayPctOfBaseline` and `band`.
- **Inputs**: HealthKit physical effort or active energy samples; stored baseline.
- **Expected output**: `PhysicalEffortData` with percentage, band, status, history.
- **Failure**: 0% with flat history; stuck in `building_baseline`; card empty.

### `physicalEffortPace` (useMemo) — `src/components/HealthMetrics.tsx` line 483

- **What it does**: Computes time-normalized pace (% of expected calories by this time of day) using waking window from sleep data.
- **Inputs**: `physicalEffortData`, `stabilityState.data?.nights30d`.
- **Expected output**: `{ timeNormalizedPct, projectedCal, hoursRemaining, baseline }` or `null` early in day.
- **Failure**: Returns `null` (pace not shown) if baseline <= 0, no waking window, or < 10% through day.

---

## 7. Sleep Score Display

### `SleepScoreHistoryService.getHistoryForRange` — `src/services/SleepScoreHistoryService.ts` line 70

- **What it does**: Returns sleep score entries for the last N days from AsyncStorage.
- **Inputs**: `days` (number).
- **Expected output**: Array of `SleepScoreHistoryEntry` with date, score, optional stage minutes.
- **Failure**: Empty array — charts blank; parse errors logged silently.

### `SleepScoreHistoryService.saveEntry` — `src/services/SleepScoreHistoryService.ts` line 25

- **What it does**: Upserts one night's row by date and trims to 365 days.
- **Inputs**: `SleepScoreHistoryEntry`.
- **Expected output**: Entry persisted; retrievable by `getHistoryForRange`.
- **Failure**: AsyncStorage error logged silently; new scores never appear; charts stale.

---

## 8. Readiness Score Display

### `ReadinessScoreHistoryService.getHistory` — `src/services/ReadinessScoreHistoryService.ts` line 63

- **What it does**: Loads full readiness history from AsyncStorage.
- **Inputs**: None.
- **Expected output**: Sorted array of entries.
- **Failure**: Empty array — readiness card shows no data.

### `ReadinessScoreHistoryService.saveEntry` — `src/services/ReadinessScoreHistoryService.ts` line 35

- **What it does**: Upserts by local date, trims to 365 days, sorts for charts.
- **Inputs**: `ReadinessScoreHistoryEntry`.
- **Expected output**: Entry persisted and retrievable.
- **Failure**: Errors logged; data not updated; card stays stale.

---

## 9. Stress Tracking

### `StressTimeSeriesHistoryService.getWindowsForDate` — `src/services/StressTimeSeriesHistoryService.ts` line 119

- **What it does**: Returns all 15-minute stress windows for a given date for the day chart.
- **Inputs**: Local `dateStr` (YYYY-MM-DD).
- **Expected output**: Array of `StressV1_4Window` with scores and timestamps.
- **Failure**: Empty array — stress chart blank for that day.

### `StressTimeSeriesHistoryService.saveWindow` — `src/services/StressTimeSeriesHistoryService.ts` line 37

- **What it does**: Persists a 15-minute stress window under a per-day AsyncStorage key; upserts by `windowStart`.
- **Inputs**: `StressV1_4Window` with `windowStart` timestamp.
- **Expected output**: Window persisted and retrievable by `getWindowsForDate`.
- **Failure**: Storage errors logged; stress chart missing windows.

---

## 10. Majestic Age / Healthspan

### `aggregateHealthspanInputs` — `src/services/healthspanV1_2/HealthspanAggregator.ts` line 1857

- **What it does**: Parallel aggregation from HealthKit (sleep, steps, zones, VO2, RHR, body comp) into `HealthspanInputs` with quality flags.
- **Inputs**: `chronoAgeYears`, `sex`.
- **Expected output**: `HealthspanInputs` with `basedOnDays`, `qualityFlags`, `estimatedZones`.
- **Failure**: Many contributors `included: false`; sparse inputs produce unreliable age.

### `computeMajesticAge` — `src/services/healthspanV1_2/HealthspanServiceV1_2.ts` line 260

- **What it does**: Runs hazard curves for 9 contributors, SEM adjustment, exercise cap; returns biological age and contributor breakdown.
- **Inputs**: `HealthspanInputs`, `chronoAgeYears`, `sex`, `DataWindow`.
- **Expected output**: `HealthspanAgeResult` with `ageYears` and per-contributor scores.
- **Failure**: Missing inputs reduce confidence; SEM skipped if not all 9 contributors included.

---

## 11. Signal Interpretation (Text Generation)

### `getPhysicalEffortInterpretation` — `src/services/SignalInterpretationService.ts` line 1803

- **What it does**: Generates headline ("Very high effort"), body text, driver ("significantly above your usual level"), and trend for the Physical Effort screen.
- **Inputs**: `todayPctOfBaseline`, `band`, `status`, `source`, optional `rawData`.
- **Expected output**: `SignalInterpretation` with consistent headline/driver matching the band.
- **Failure**: Stale text if called with wrong band; mismatched headline vs metric.

### `getReadinessInterpretation` — `src/services/SignalInterpretationService.ts` line 358

- **What it does**: Builds readiness interpretation from score, components, trend, and baseline comparison.
- **Inputs**: `ReadinessInterpretationInput` with score and component breakdown.
- **Expected output**: `SignalInterpretation` with driver derived from weakest component.
- **Failure**: Falls back to generic driver text; catch block returns degraded interpretation.

---

## 12. Notification System

### `ActivityNotificationService.evaluateAndSchedule` — `src/services/ActivityNotificationService.ts` line 200

- **What it does**: If inside a time window (morning 8-10, midday 12-14, evening 17-20), preferences enabled, cooldown passed, and pace < 90%, computes minutes needed and schedules a local notification via Notifee.
- **Inputs**: `pace`, `todayCalories`, `remainingPlanMin`.
- **Expected output**: Scheduled trigger notification with personalized text; send record updated in AsyncStorage.
- **Failure**: Silent early returns (no window, master off, cooldown, not authorized, pace >= 90%, calories < 50). Notification never fires. No error thrown.

---

## 13. Daily Plan Generation (Target Recommendations)

### `getSystemSuggestedTargets` — `src/services/PlanVo2Lookup.ts` line 105

- **What it does**: Maps VO2 max into a bucket and looks up weekly zone minutes, strength minutes, and steps from a static lookup table, with a `no_vo2max` fallback when VO2 is null.
- **Inputs**: `vo2Max: number | null`, `planId` (`improve_cardio` | `get_stronger` | `feel_better`).
- **Expected output**: `WeeklyTargets` (always defined, never null — fallback row covers missing VO2).
- **Failure**: Cannot throw. Worst case: wrong bucket selected, resulting in inappropriate targets for the user's fitness level.

### `deriveDailyTargets` — `src/hooks/usePlan.ts` line 82

- **What it does**: Splits remaining weekly minutes by days left in the week, applies readiness scaling when score < 40, caps zones 4-5 per day.
- **Inputs**: `weeklyTargets`, `thisWeekCompleted`, `readinessScore`, `planId`.
- **Expected output**: Rounded `DailyTargets` with zone1, zones2to3, zones4to5, strength. Returns zeros if all weekly targets already met.
- **Failure**: Pure function, no async — cannot throw. Incorrect output means wrong daily recommendation shown in Plan tile.

### `refetch` (auto-update path) — `src/hooks/usePlan.ts` lines 284-296

- **What it does**: On each Plan load, checks if `userHasOverridden` is false and current targets differ from system suggestion. If so, auto-persists the new suggestion. This is how targets silently update when VO2 max changes.
- **Inputs**: `vo2MaxValue`, `fitnessLoadComplete`, current `planState`.
- **Expected output**: Plan targets match system suggestion for the user's current VO2 max, unless user manually overrode.
- **Failure**: If `fitnessLoadComplete` is false, VO2 is treated as unknown and the `no_vo2max` row is used — targets may be generic until fitness data loads.

---

## 14. Symptom Radar

### `SymptomRadarService.calculate` — `src/services/SymptomRadarService.ts` line 329

- **What it does**: Loads history, fetches today's signals (HR, HRV, sleep, temp, respiration) + stability baselines, computes confidence, IDI (Integrated Deviation Index), sigmoid-smoothed `radarScore`, drivers, and saves today's entry.
- **Inputs**: Optional `prefetchedStabilityData`; HealthKit signals via internal fetchers.
- **Expected output**: `SymptomRadarData` with score, level (`no_signs` / `minor_signs` / `major_signs`), confidence, signal details.
- **Failure**: Any error returns `createFallbackResult()` (logged, not thrown). Partial signal failures handled with timeouts internally.

---

## 15. VO2 Max / Fitness Display

### `calculateFitnessScore` (inside `useFitnessData`) — `src/hooks/useFitnessData.ts` line 42

- **What it does**: Fetches VO2 max samples from HealthKit (90 days), filters outliers (15-80 range), computes ACSM percentile, fitness score/band, status, and projections.
- **Inputs**: HealthKit VO2 max samples, user age/sex.
- **Expected output**: `FitnessData` with `vo2MaxSmoothed`, fitness score, band, trend.
- **Failure**: Throws user-facing messages for auth denied / no data / not initialized. Returns default components if no valid 30-day samples.

---

## 16. Lab Data Ingestion

### `handleUpload` — `src/components/UploadTestResults.tsx` line 46

- **What it does**: Validates form fields (type, date, file), shows success Alert. **Note: this is a placeholder — no actual upload, parsing, or backend integration occurs** (comment at line 52-53).
- **Inputs**: Selected image, test type, date.
- **Expected output**: Alert "Upload Successful", form cleared.
- **Failure**: "Missing Information" alert if incomplete. No backend integration exists yet.
