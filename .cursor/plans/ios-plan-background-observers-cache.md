---
name: iOS Plan Background Observers and Cache
overview: Make Plan tile load instantly each day by refreshing the Plan cache (zones + steps) in the background via HKObserverQuery + BGTaskScheduler, with native lock and runId safety, and three critical safeguards to prevent deadlocks and stuck UX.
todos: []
isProject: false
---

# Updated iOS Plan — Background Observers + Background Cache Refresh (with tightening)

## Goal

When the user opens Majestic for the first time each day, the Plan tile loads instantly from the existing Plan cache (PLAN_CACHE_KEY) because BG refresh has already computed today’s { zoneData, stepsData }.

---

## A. Contracts (must match current code)

### A1) Cache contract (unchanged)

Single cache entry under PLAN_CACHE_KEY:

- `{ date: getPlanCacheDayKey(), zoneData, stepsData }`

BG refresh must compute both and write once:

- `zones = aggregatePlanZoneData(chronoAgeYears, ...)`
- `steps = aggregatePlanStepsData()`
- `await savePlanCache(zones, steps)`

### A2) Age for zones (clarified: where key lives)

- PLAN_LAST_KNOWN_AGE_KEY lives in AsyncStorage (JS-owned).
- FG writes it as soon as age is known: `chronologicalAge ?? 35`
- BG JS entrypoint reads it (default 35). No native age read required.

---

## B. Single-flight locking (native) + runId (tightened)

Native API:

- `tryBeginPlanRefresh(source: "bg" | "fg")` → `{ ok: Bool, runId?: String }`
- `endPlanRefresh(success: Bool, runId: String)`

Native state:

- PLAN_REFRESH_INFLIGHT
- PLAN_REFRESH_STARTED_AT
- PLAN_REFRESH_SOURCE
- PLAN_REFRESH_RUN_ID

Required behavior:

1. **Capture runId at start (BG and FG):** When tryBeginPlanRefresh(...) succeeds, native returns/copies runId and the caller stores it in task-scoped state.

2. **Expiration handler must have the correct runId (Safeguard 1 fix):** When BG task starts and lock is acquired, native must attach an expiration handler closure that closes over that same runId and calls:
   - `endPlanRefresh(false, runId)`
   - then completes the BG task

3. **Idempotency requirement (prevents late callback corruption):** endPlanRefresh(success, runId) must no-op if runId != PLAN_REFRESH_RUN_ID (meaning a newer run already started or expiration already cleared it). This ensures:
   - Expiration clears only its own run
   - A late JS completion can’t clear/overwrite state for a different run

4. INFLIGHT_TIMEOUT remains as last-resort recovery if the process is killed.

5. **Define “today” deterministically in native:** The skip rule uses `date(PLAN_LAST_BG_RUN_AT) == today`. In native, “today” means the device’s **local calendar date** (same intent as JS getPlanCacheDayKey()): year-month-day in the device’s local timezone (e.g. NSCalendar currentCalendar + date components for “now”). That keeps “ran today” aligned with “cache for today” and avoids DST/timezone surprises if the user travels.

6. **endPlanRefresh clears all state when it owns the lock:** When runId matches, endPlanRefresh must clear **all** inflight state (PLAN_REFRESH_INFLIGHT, PLAN_REFRESH_STARTED_AT, PLAN_REFRESH_SOURCE, PLAN_REFRESH_RUN_ID) in one atomic-ish update before returning. That prevents partial state after crashes or double-calls.

---

## C. Observers

Register HKObserverQuery for inputs Plan actually uses:

- Workouts
- Heart Rate
- Step Count

(optional: Sleep / Resting HR only if Plan truly reads them)

Observer callback must do only:

- mark dirty
- schedule BG task (debounced)
- return

Debounce rules (native):

- don’t schedule if inflight
- don’t schedule if last schedule < 30–60s

---

## D. Dirty flag + skip/compute (native-owned, clarified “cacheForToday”)

Native owns:

- PLAN_DIRTY
- PLAN_LAST_BG_RUN_AT (only set on successful BG completion)
- PLAN_LAST_SCHEDULE_AT

Important clarification: native should not try to read JS cache/dayKey.

BG handler logic (recommended simplest):

1. If tryBeginPlanRefresh("bg") fails → finish.
2. Skip if all true:
   - PLAN_DIRTY == false
   - MIN_BG_RUN_INTERVAL not elapsed
   - already ran successfully today: PLAN_LAST_BG_RUN_AT is set and date(PLAN_LAST_BG_RUN_AT) == today (see B.5 for “today”; if unset, treat as not ran today)
   - If skip → call endPlanRefresh(true, runId) and finish (must release lock when skipping).
3. Otherwise call JS runPlanAggregationBackground().
4. On success:
   - clear dirty
   - set PLAN_LAST_BG_RUN_AT = now
   - endPlanRefresh(true, runId)
5. On failure or any error path:
   - endPlanRefresh(false, runId) (do not clear dirty; do not advance last-run)

---

## E. JS bridge entrypoint

runPlanAggregationBackground() (JS):

1. `age = await get(PLAN_LAST_KNOWN_AGE_KEY) ?? 35`
2. `zones = await aggregatePlanZoneData(age)` (optional runId/runSeq for logs only)
3. `steps = await aggregatePlanStepsData()`
4. `await savePlanCache(zones, steps)`

---

## F. BGTaskScheduler

- Identifier: `com.majestic.plan.refresh`
- Register at app start.
- Schedule when observer marks dirty (debounced).
- Guardrails: MIN_BG_RUN_INTERVAL, INFLIGHT_TIMEOUT

---

## G. FG behavior

FG heavy compute must be gated:

- If tryBeginPlanRefresh("fg") denied → do not compute; render from cache / show updating and rely on Safeguard 2.
- If granted → run normal FG aggregation; on success write via savePlanCache(...) and endPlanRefresh(true, runId); on failure endPlanRefresh(false, runId).

---

## H. Safeguards (must implement)

### 1) BG expiration always releases lock (tightened with runId)

- BG task stores runId obtained from tryBeginPlanRefresh("bg").
- Expiration handler calls endPlanRefresh(false, runId) and completes task.
- endPlanRefresh no-ops if runId mismatch.

### 2) Cache-miss + lock-denied fallback (FG)

If:

- loadPlanCache() returns null
- and tryBeginPlanRefresh("fg") denied

Then:

- show “Updating…”
- retry loadPlanCache() every 10–15s for 60–90s
- stop when loadPlanCache() returns non-null
- after window: try lock once more; if granted, run FG aggregation; else show “Plan will update shortly” + optional manual refresh

Clarification: “cache appears” means loadPlanCache() returns non-null (it already encodes invalidation logic).

### 3) Re-read cache on Plan focus + app foreground (caller shouldn’t re-check “today”)

On Plan focus and on AppState → active:

- call loadPlanCache()
- if non-null, update UI from it
- if null, leave state unchanged

No extra “is today?” check is required; loadPlanCache() enforces that.

---

## I. Scope

Plan-only:

- only Plan cache keys and Plan aggregation path touched
- other tiles unaffected

---

## J. Rollout order

1. BG capability + register handler
2. JS BG entrypoint (zones + steps + savePlanCache)
3. Native lock + runId + idempotent endPlanRefresh
4. Gate FG aggregation behind lock
5. Observers: dirty + schedule only
6. Implement safeguards 1–3
7. Make Plan tile cache-first
8. Monitor + rollback by disabling observers/BG scheduling

---

## Optional simplification

If you want this even simpler still: drop native “ran today” skip entirely (keep only MIN_BG_RUN_INTERVAL + !DIRTY). The “ran today” check via PLAN_LAST_BG_RUN_AT is low-risk and reduces redundant work without any JS/native cache coupling.
