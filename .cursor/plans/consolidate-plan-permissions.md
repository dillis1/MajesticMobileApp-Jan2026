---
name: Consolidate Plan Background Permissions
overview: Remove the second HealthKit permission prompt caused by PlanRefreshModule so all permissions are asked once during onboarding (permission explanation then "Setting up Majestic"), with no duplicate ask from the Plan background observer.
todos: []
isProject: false
---

# Consolidate Plan Background Permissions (Single Ask)

## Goal

Permissions are asked **once**: after onboarding ("Get Started") → permission explanation screen → user taps Continue → **single** HealthKit dialog → "Setting up Majestic". The Plan background observer must **not** trigger a second HealthKit permission screen.

---

## Current Behavior (Problem)

1. **Single ask (correct):** [OnboardingFlow](src/components/onboarding/OnboardingFlow.tsx) → phase `permissions` → [PermissionExplanationScreen](src/components/PermissionExplanationScreen.tsx) → `HealthKitService.initialize(HEALTH_PERMISSIONS)` → one iOS HealthKit dialog.
2. **Second ask (wrong):** [PlanRefreshModule](ios/majestic/PlanRefreshModule.swift) runs in `init()` → `registerPlanObservers()` → `store.requestAuthorization(toShare: nil, read: types)` → **second** iOS HealthKit dialog.

The types the Plan observers need (Workout, HeartRate, StepCount) are **already** in [HEALTH_PERMISSIONS](src/constants/healthConstants.ts) (StepCount, HeartRate, Workout). So the single onboarding ask already covers them.

---

## Required Change

**Native only.** No change to JS permission flow or to HEALTH_PERMISSIONS.

In **PlanRefreshModule.swift**:

- **Remove** the `requestAuthorization` call from `registerPlanObservers()`.
- **Keep** observer registration and background delivery; run them without requesting auth.
- Assume the app has already requested (or will request) these types in the single onboarding step via `HealthKitService.initialize(HEALTH_PERMISSIONS)` (react-native-health). The same HealthKit read authorization applies process-wide, so once the user has completed the one permission screen, observers can be used without another dialog.

**Concrete edit:**

In `registerPlanObservers()`:

- **Before:** Call `store.requestAuthorization(toShare: nil, read: types) { ... }` and inside the completion call `enableBackgroundDeliveryIfNeeded()` and `setupObserverQueries()`.
- **After:** Do **not** call `requestAuthorization`. Call `enableBackgroundDeliveryIfNeeded()` and `setupObserverQueries()` only when authorization is already granted (see guard below). Remove the `types` set and the authorization block.

Result: Plan observers and background delivery are set up without ever showing a permission UI. The only HealthKit permission dialog remains the one from PermissionExplanationScreen.

---

## Recommended: Authorization Guard + Re-register After Onboarding

**Why:** On first launch (before onboarding), if we register observers without checking auth, HealthKit denies silently and observers never activate. After the user grants permission later, observers are not re-registered until the next app restart — so BG updates never fire until then.

**Add a silent guard in native:**

- Before `enableBackgroundDeliveryIfNeeded()` and `setupObserverQueries()`, check that read authorization for **all** required types is already granted. If any type is not authorized, skip registration and log once: `"[PlanRefresh] Skipping observer registration — no permission yet"`.
- **Check every required type**, not just one — this avoids partial observer wiring (e.g. only workout authorized, steps not yet).

  Example (Swift):

  ```swift
  let requiredTypes: [HKObjectType] = [
    HKObjectType.workoutType(),
    HKQuantityType.quantityType(forIdentifier: .heartRate)!,
    HKQuantityType.quantityType(forIdentifier: .stepCount)!
  ]
  guard requiredTypes.allSatisfy({ store.authorizationStatus(for: $0) == .sharingAuthorized }) else {
    NSLog("[PlanRefresh] Skipping observer registration — no permission yet")
    return
  }
  ```

- If not granted, return without registering. No UI, no second dialog.

**Ideal: Re-register after onboarding (recommended).**

- Expose a native method, e.g. `registerPlanObserversIfNeeded()`, that runs the same `registerPlanObservers()` logic (with the guard). Call it from **init()** (so returning users get observers at launch) **and** from JS **after** the single permission request completes (e.g. from [PermissionExplanationScreen](src/components/PermissionExplanationScreen.tsx) in `onPermissionsGranted`, or from [DataHydrationScreen](src/components/DataHydrationScreen.tsx) when "Setting up Majestic" starts).
- That way: first launch → user grants in onboarding → JS calls `registerPlanObserversIfNeeded()` → observers register with permission already granted. No silent failure, no dependency on next app restart.

**Minimal option:** If you do not add the JS call, at least add the guard in `registerPlanObservers()` so we don’t register when unauthorized; observers will then activate on the next app launch after permission is granted.

---

## Verification

1. Fresh install (or reset onboarding).
2. Complete onboarding → "Get Started" → permission explanation → Continue → **one** HealthKit dialog.
3. Proceed to "Setting up Majestic" / home.
4. No second HealthKit permission dialog at any time.
5. Plan background observer still works (e.g. do a workout, background app, reopen → Plan updates).

---

## Scope

- **In scope:** PlanRefreshModule no longer calls `requestAuthorization`; optionally defer observer registration until after onboarding.
- **Out of scope:** Changing HEALTH_PERMISSIONS, OnboardingFlow, PermissionExplanationScreen, or any other permission UI (beyond optionally calling a new native registration method from JS after the single ask).
