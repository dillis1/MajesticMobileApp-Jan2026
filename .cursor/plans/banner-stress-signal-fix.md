# Banner stress signal fix

## Diagnosis (confirmed)

- Consolidation/hook state after load: `loading: false`, `stressPresent: true` → stress data exists in consolidated state.
- Banner evaluation: `hasStressData: false` → banner is checking a different signal.
- Root cause: **signal mismatch**
  - Banner: `stressV1_4Score` (derived / v1.4 interpretation layer)
  - Hook: `stressData.stressScore` (raw availability layer)
- Excluded: async timing, cache overwrite, double fetch.

## Fix principle: presence, not magnitude

The **"Health data not available yet"** banner (permissions/data-missing indicator) must answer "Do we have stress data?" (availability), not "Is the stress value > 0?" (interpretation). Any `> 0` check is an invalid proxy for presence because 0 is a valid outcome.

- **Wrong:** `(stressData?.stressScore ?? 0) > 0` (or any `> 0` check) — misclassifies `stressScore === 0` as "no data."
- **Right (default):** `stressData?.stressScore != null` — accepts 0, rejects null/undefined.

**Optional NaN hardening (only if observed):**
- `!= null` treats `NaN` as "present."
- If the pipeline can emit `NaN`, use `Number.isFinite(stressData?.stressScore)` — rejects null, undefined, and NaN while accepting 0.

**Presence truth table:**

| Input state | Result |
|---|---|
| stressScore = 72 | present |
| stressScore = 15 | present |
| stressScore = 0 | present |
| stressData null/undefined | not present |
| stressScore null/undefined | not present |

## Implementation (HealthMetrics.tsx only)

Note: `stressData` here is the **consolidated/raw availability object** returned by `useHealthDataConsolidated` — not `stressV1_4Score` (interpretation layer) and not any other stress object.

1. **Banner `hasStressData`**
   - Replace: `stressV1_4Score > 0`
   - With (default): `const hasStressData = stressData?.stressScore != null`
   - (Optional NaN hardening if needed): `const hasStressData = Number.isFinite(stressData?.stressScore)`

2. **Dependencies**
   - Derive the boolean first: `const hasStressData = stressData?.stressScore != null` (computed before the useMemo), then add `hasStressData` (plus existing gates like `loading`, `permissionState`) to the deps. This is clearer than depending on the raw scalar and avoids object identity churn from `stressData` itself.

3. **Scope**
   - No changes to hook, tiles, or v1.4 UI.
   - Only banner eligibility logic changes.

4. **Consistency (if using NaN hardening)**
   If you choose `Number.isFinite`, use it everywhere `hasStressData` is derived — do not mix `!= null` in one place and `isFinite` in another. Pick one form and use it as the single definition.

5. **Memo completeness**
   Ensure the `shouldShowBanner` useMemo deps include **every** gate used inside it: `hasStressData`, `loading`, `permissionState`, `hasSleepData`, `hasReadinessData`, and any other inputs. A stale memo is the only way this fix can appear not to work.

**Optional tightening:** If banner logic uses `> 0` to mean "presence" for sleep/readiness, switch those to `!= null` (same "0 is valid" issue).

## Architectural note

- **Availability** (raw consolidated data): "do we have the data?"
- **Interpretation** (v1.4): "what does the metric mean?"
- **Banner** = system readiness → depends on availability, not interpretation. Future changes should not route interpreted/derived scores back into banner eligibility.

## Regression checklist (manual)

- `stressScore` null/undefined → banner shows (no data)
- `stressScore` = 0 → banner does **not** show
- `stressScore` = 15 or 72 → banner does **not** show
- `stressScore` transitions undefined → value after consolidation → banner updates without manual refresh

## Cleanup (after verification)

Remove `[BANNER_TRACE]` logs from `useHealthDataConsolidated.ts` and HealthMetrics `shouldShowBanner`.
