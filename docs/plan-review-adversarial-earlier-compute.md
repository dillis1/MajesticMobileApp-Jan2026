# Adversarial Review: Earlier Sleep/Stress Compute Plan (Revised)

**Scope of review:** The revised plan that only starts Sleep/Stress promises earlier and keeps all other behavior unchanged. Assume the reviewer is trying to find gaps, ambiguities, and implementation risks.

---

## 1. Plan may require no code change

**Finding:** The current implementation ([useHealthDataConsolidated.ts](src/hooks/useHealthDataConsolidated.ts) lines 267–276) already creates `sleepPromise` and `stressPromise` immediately after `HealthKitService.isAvailable()` succeeds and before the basic metrics `Promise.all` (lines 296–308). The await order is already: basic metrics → Stress (line 341) → Sleep (line 418).

**Risk:** The plan says "Add (or keep) a single behavioral requirement." If the implementer reads "Add" and does not check the file, they might:
- Introduce a **second** creation of Sleep/Stress promises (e.g. earlier in the function or in a different branch), leading to duplicate work or confusion about which promises are awaited.
- "Refactor" the existing block and accidentally move it (e.g. after the basic metrics await), which would be a **regression** (Sleep/Stress would no longer run in parallel with basic metrics).

**Recommendation:** Make the plan explicitly say: "Verify that Sleep and Stress promises are created exactly once, immediately after permissions and isAvailable() succeed and before the basic metrics Promise.all. If this is already true, do not add duplicate creation. If not, move or add creation to that single point."

---

## 2. "Immediately after" is underspecified

**Finding:** The plan says start the promises "immediately after permissions are verified and HealthKitService.isAvailable() has succeeded."

**Ambiguity:** There are two control paths:
- Permissions already granted: we skip `requestPermissions()`, then call `isAvailable()`.
- Permissions not granted: we `await requestPermissions()`, then (if true) continue; then we call `isAvailable()`.

"Immediately after" could be read as (a) right after `isAvailable()` returns true, or (b) right after the whole block that includes the permission check and `isAvailable()`. In the current code there is only one place that fits (right after `isAvailable()` succeeds, before basic metrics). So behavior is clear in practice, but the plan does not say "on the path that proceeds to fetch, and not on the path that returns after permission denied."

**Risk:** A future refactor could add an early return (e.g. after permissions but before `isAvailable()`). Someone could then place "start Sleep/Stress" between that return and `isAvailable()`, so we would start work on a path that might still throw or return. The plan does not say "create the promises only after both permissions and availability are known to be OK and the function will proceed to the basic metrics fetch."

**Recommendation:** Add one sentence: "Promise creation must happen only on the code path that has already passed the permission check and isAvailable() and will proceed to the basic metrics fetch (i.e. not before isAvailable() and not after starting Promise.all)."

---

## 3. Promise variable scope and single creation point

**Finding:** The plan says to "store the result in a promise (e.g. sleepPromise)" and that "the rest of the function does not change," including the existing awaits of those promises.

**Risk:** If an implementer "adds" promise creation in a nested block (e.g. inside an `if` or a helper), the variables might not be in scope at the existing `await stressPromise` / `await sleepPromise` sites. That would cause a compile/runtime error. The plan does not say "the promise variables must be in the same scope as the existing await statements."

**Recommendation:** Either state that "the same variables (e.g. sleepPromise, stressPromise) must be in scope where the hook currently awaits them," or say "do not move or re-scope the existing promise creation; only ensure it is not after the start of the basic metrics fetch."

---

## 4. No regression test or acceptance criterion

**Finding:** The plan does not define how to verify that the optimization is in effect and that behavior is unchanged.

**Risk:** A refactor could move the promise creation to after `await basic metrics` (so Sleep/Stress no longer run in parallel with basic metrics). Without a stated acceptance criterion (e.g. "Sleep and Stress work overlaps in time with basic metrics fetch"), this regression might go unnoticed. The plan also does not say "do not add awaits that would block the start of Sleep/Stress until after basic metrics complete."

**Recommendation:** Add an acceptance criterion: "Sleep and Stress promises must be created and running (not awaited) before the basic metrics Promise.all is started, so that their work overlaps with the basic metrics fetch. The existing await order (basic → Stress → Sleep) and all state updates must remain unchanged."

---

## 5. Deferred section is clear; one nuance

**Finding:** The plan correctly defers clearing metrics, partial merges, useMemo composition, and changing the await structure (e.g. to `Promise.all([sleepPromise, stressPromise])`).

**Nuance:** If an implementer thinks "we're allowed to reorder awaits as long as we don't use Promise.all," they might await Sleep before Stress (or before basic metrics). That would change when state is written and could change UI semantics. The plan says "await ... in the same order as today" but only in the Summary table and in the implementation step bullet. The Deferred section says "Changing the await structure" is out of scope and gives "replacing with Promise.all" as an example; it does not say "any reordering of the existing awaits is also deferred."

**Recommendation:** In the Deferred section, add: "Reordering the existing awaits (e.g. awaiting Sleep before Stress, or before basic metrics) is also out of scope."

---

## 6. Concurrency wording

**Finding:** The plan states that currentRequestIdRef and isMountedRef remain the only safeguards and that overlapping refetches must still work.

**Assessment:** This is clear. No change to concurrency logic is required, so there is no new risk of blocking refetch or double-guarding. No recommendation.

---

## Summary

| Issue | Severity | Mitigation |
|-------|----------|------------|
| Plan may be satisfied already; "Add (or keep)" could cause duplicate or misplaced creation | Medium | Explicitly require "verify single creation point; do not duplicate; if already correct, leave as-is." |
| "Immediately after" and exact placement not fully specified | Low | Require creation only on the path that proceeds to fetch, after both permissions and isAvailable(). |
| Promise scope not stated | Low | Require same scope as existing awaits, or "do not move existing creation." |
| No acceptance criterion for optimization or unchanged behavior | Medium | Add criterion: promises running before basic metrics start; await order and state writes unchanged. |
| Deferred section could be read to allow reordering awaits | Low | State explicitly that reordering awaits is also out of scope. |

Overall, the revised plan is narrow and low-risk. The main adversarial findings are: (1) the implementation may already match the plan, so the instructions should guard against duplicate or misplaced promise creation; and (2) adding a short acceptance criterion would make regressions (e.g. moving the creation after basic metrics) easier to catch.
