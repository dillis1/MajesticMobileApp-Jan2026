# Testing Permission Flow & Onboarding

## Quick Start - Reset Onboarding

### Method 1: Dev Reset Button (Easiest) ✅

1. Build and run the app
2. If you've already completed onboarding, you'll see the home screen
3. **Look for the red "🔄 Reset Onboarding (Dev)" button** at the top (only visible in DEV mode)
4. Tap it → Confirm reset
5. **Close and reopen the app** → Onboarding will start from the beginning

---

### Method 2: React Native Debugger Console

1. Run app and open debug menu (shake device or Cmd+D in simulator)
2. Select "Debug"
3. In Chrome DevTools console, run:

```javascript
const OnboardingService = require('./src/services/OnboardingService').default;
await OnboardingService.resetOnboarding();
```

4. Reload app (Cmd+R)

---

### Method 3: Manual AsyncStorage Clear

1. Run app and open debug menu
2. Select "Debug"
3. In console:

```javascript
import AsyncStorage from '@react-native-async-storage/async-storage';
await AsyncStorage.removeItem('hasCompletedOnboarding');
```

4. Reload app

---

### Method 4: Fresh Install (Nuclear Option)

**iOS Simulator:**
```bash
# Delete app and reinstall
npx react-native run-ios
```

**Physical Device:**
- Delete app from device
- Reinstall from Xcode

---

## Test Scenarios

### ✅ Scenario 1: Happy Path (User WITH Apple Watch)

**Setup:** Have Apple Watch paired and worn overnight (with sleep data)

**Steps:**
1. Reset onboarding (using method above)
2. Reopen app
3. Swipe through onboarding screens
4. Tap "Get Started"
5. **Expect:** Permission explanation screen with star background
6. Tap "Continue"
7. **Expect:** iOS permission dialog appears
8. Grant all permissions
9. **Expect:** "Setting Up Majestic..." screen with star background
10. Wait 10-15 seconds
11. **Expect:** Home screen appears with ALL scores unlocked ✅

**Verify:**
- ✅ All signal rings show numbers (not "--")
- ✅ No locked/dashed circles
- ✅ No "No Data Yet" banner
- ✅ Can tap rings to see details

---

### ✅ Scenario 2: User WITHOUT Apple Watch (or No Data Yet)

**Setup:** No Apple Watch paired OR watch not worn overnight

**Steps:**
1. Reset onboarding
2. Reopen app
3. Swipe through → "Get Started"
4. Permission explanation → "Continue"
5. Grant all permissions
6. **Expect:** "Setting Up Majestic..." screen
7. Wait full 30 seconds
8. **Expect:** Home screen appears with ALL scores locked ⚠️

**Verify:**
- ✅ All signal rings show dashed circle icon (not numbers)
- ✅ Orange/yellow banner: "No Data Yet - Wear your Apple Watch overnight..."
- ✅ "Check Again" button visible
- ✅ Cannot tap rings (disabled)
- ✅ App doesn't crash or show zeros

---

### ✅ Scenario 3: User DENIES Permissions

**Steps:**
1. Reset onboarding
2. Reopen app
3. Swipe through → "Get Started"
4. Permission explanation → "Continue"
5. **DENY permissions** in iOS dialog (tap "Don't Allow")
6. **Expect:** Blocked screen with star background
7. See "Health Access Required" with instructions
8. Tap "Open Settings" → **Expect:** iOS Settings app opens
9. Go to: Settings → Majestic → Health → Enable all permissions
10. Return to app
11. Tap "I've Enabled Permissions"
12. **Expect:** Returns to explanation screen
13. Tap "Continue" again (may auto-succeed)
14. **Expect:** Proceeds to hydration → Home

**Verify:**
- ✅ App doesn't crash when denied
- ✅ Clear recovery path via Settings
- ✅ Retry works

---

### ✅ Scenario 4: User Exits Mid-Flow (Critical Test)

**Steps:**
1. Reset onboarding
2. Reopen app
3. Swipe through → "Get Started"
4. Permission explanation screen appears
5. **Force quit the app** (swipe up from task switcher)
6. Reopen app
7. **Expect:** Onboarding starts from the BEGINNING (not permission screen)

**Verify:**
- ✅ User doesn't get stuck at permission screen
- ✅ Onboarding restarts from first swipeable screen
- ✅ No broken state

**Repeat at each step:**
- Exit after "Get Started" before tapping "Continue"
- Exit after denying permissions
- Exit during "Setting Up Majestic..." hydration

---

### ✅ Scenario 5: Returning User

**Steps:**
1. Complete full flow once (any of scenarios 1-2)
2. Force quit app
3. Reopen app
4. **Expect:** Home screen appears INSTANTLY (no onboarding, no delays)

**Verify:**
- ✅ No onboarding screens
- ✅ No permission requests
- ✅ Instant access to home
- ✅ If watch present → scores unlocked
- ✅ If watch missing → scores locked with banner

---

## Visual Consistency Checks

### Star Background Should Appear On:
- ✅ All swipeable onboarding screens (with changing opacity)
- ✅ Permission explanation screen
- ✅ Permission blocked screen
- ✅ Data hydration screen

### Star Background Should NOT Appear On:
- ❌ Home screen (uses time-of-day backgrounds)
- ❌ Detail screens
- ❌ Profile screen

---

## Debug Console Logs to Watch

During testing, watch for these console logs:

```
[Permissions] Functional validation passed
[DataHydration] Check: { hasWatchSleep: true, hasHR: true, hasHRV: true, result: true }
[OnboardingService] Onboarding completed
```

Or for no watch:

```
[DataHydration] Check: { hasWatchSleep: false, hasHR: true, hasHRV: false, result: false }
[OnboardingService] Onboarding completed
```

---

## Common Issues & Solutions

### Issue: "Reset button doesn't appear"
- **Cause:** App not in DEV mode
- **Fix:** Make sure running with `npx react-native run-ios` (not production build)

### Issue: "Onboarding doesn't restart after reset"
- **Cause:** App didn't reload after reset
- **Fix:** Force quit and reopen app (don't just minimize)

### Issue: "Permission dialog doesn't appear"
- **Cause:** iOS cached the permission response
- **Fix:** Go to Settings → Privacy → Health → Delete all Majestic permissions → Reset onboarding → Try again

### Issue: "Stuck at hydration screen forever"
- **Cause:** No watch data AND timeout not firing
- **Fix:** Check console for errors. Force quit and restart. Should timeout after 30s max.

### Issue: "Scores show as available but I don't have watch"
- **Cause:** iPhone has sleep data without stages
- **Fix:** Check if `hasWatchSleep` validation is working. Should require deepSleep OR remSleep OR coreSleep > 0.

---

## Quick Test Checklist

Before marking as complete, verify:

- [ ] Fresh install shows onboarding
- [ ] Swipeable screens work
- [ ] "Get Started" goes to permission explanation
- [ ] Permission grant works
- [ ] Permission deny shows blocked screen
- [ ] Blocked screen retry works
- [ ] Hydration detects watch data (if present)
- [ ] Hydration times out after 30s (if no watch)
- [ ] Locked scores show dashed circles (not zeros)
- [ ] "No Data Yet" banner appears when locked
- [ ] "Check Again" button triggers refetch
- [ ] Exit mid-flow restarts onboarding
- [ ] Returning user skips to home instantly
- [ ] Star background on all onboarding/permission screens
- [ ] Dev reset button works

---

## Production Testing (TestFlight/Release)

**Remove dev reset button before release:**

The `__DEV__` check will automatically hide the button in production builds, so no code changes needed. But you can also remove it entirely:

```typescript
// Remove these lines from HealthMetrics.tsx:
const resetOnboarding = useCallback(async () => { ... }, []);

{__DEV__ && (
  <TouchableOpacity onPress={resetOnboarding} style={styles.devResetButton}>
    <Text style={styles.devResetText}>🔄 Reset Onboarding (Dev)</Text>
  </TouchableOpacity>
)}
```

**TestFlight Testing:**
- Fresh install will go through full flow
- Update install will skip onboarding (already complete)
- To test fresh install: Delete app → Reinstall from TestFlight

---

**Happy Testing!** 🚀
