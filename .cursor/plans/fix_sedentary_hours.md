# Fix Sedentary Hours - Partial Day Comparison

## Problem
Current calculation compares today's rough estimate to full-day baseline, causing:
- False positives in the morning (low steps = high "sedentary hours" estimate)
- Apples-to-oranges comparison (partial day vs full day)

## Solution: Store Hourly Breakdown + Partial-Day Comparison

### Key Insight
Instead of storing a single daily total (`sedentaryHours = 8`), store an hourly breakdown array. This allows calculating partial-day values without re-fetching data.

```typescript
// Old: single value
night.sedentaryHours = 8;

// New: hourly array (16 values for hours 6-22)
night.sedentaryHourly = [1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0];
// 1 = sedentary (< 250 steps), 0 = active
```

---

## Implementation Steps

### Step 1: Update Type Definition
**File:** `src/types/health.ts`

Add `sedentaryHourly` to `StabilityNightData`:
```typescript
export interface StabilityNightData {
  // ... existing fields
  sedentaryHours?: number;        // Keep for backwards compat
  sedentaryHourly?: number[];     // NEW: Array[16] for hours 6-22
}
```

### Step 2: Modify `calculateSedentaryHoursPerDay`
**File:** `src/services/StabilityDataFetcher.ts`

Change return type from `Map<string, number>` to `Map<string, number[]>`:

```typescript
private static calculateSedentaryHoursPerDay(
  stepSamples: any[]
): Map<string, number[]> {  // Changed: returns hourly array per day
  const SEDENTARY_THRESHOLD = 250;
  const WAKING_START_HOUR = 6;
  const WAKING_END_HOUR = 22;
  
  // ... bucket steps by hour (existing logic) ...
  
  // NEW: Return array of 0/1 for each hour instead of sum
  const dailyHourly = new Map<string, number[]>();
  
  dates.forEach(date => {
    const hourlyFlags: number[] = [];
    for (let hour = WAKING_START_HOUR; hour < WAKING_END_HOUR; hour++) {
      const hourKey = `${date}-${hour.toString().padStart(2, '0')}`;
      const steps = hourlySteps.get(hourKey) || 0;
      hourlyFlags.push(steps < SEDENTARY_THRESHOLD ? 1 : 0);
    }
    dailyHourly.set(date, hourlyFlags);
  });
  
  return dailyHourly;
}
```

### Step 3: Update Night Data Processing
**File:** `src/services/StabilityDataFetcher.ts`

Store hourly array in night data:
```typescript
sedentaryByDay.forEach((hourlyArray, date) => {
  if (!nightsMap.has(date)) {
    nightsMap.set(date, { date });
  }
  const night = nightsMap.get(date)!;
  night.sedentaryHourly = hourlyArray;
  night.sedentaryHours = hourlyArray.reduce((a, b) => a + b, 0); // Sum for backwards compat
});
```

### Step 4: Update `fetchTodaySignals`
**File:** `src/services/SymptomRadarService.ts`

Calculate today's partial-day sedentary hours:
```typescript
// Get current hour (local time)
const currentHour = new Date().getHours();
const WAKING_START = 6;
const WAKING_END = 22; // 10 PM (exclusive - we count hours 6-21)
const lastCompleteHour = Math.min(currentHour, WAKING_END); // Cap at 10 PM
const wakingHoursElapsed = Math.max(0, lastCompleteHour - WAKING_START);

if (wakingHoursElapsed === 0) {
  // Before 6 AM or no complete waking hours yet
  inactivity = null;
} else {
  // Fetch today's step samples
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const stepSamples = await this.healthKit.getStepSamples(todayStart, new Date());
  
  // Bucket by hour and count sedentary hours (only completed hours, capped at 10 PM)
  const hourlySteps = new Map<number, number>();
  for (let h = WAKING_START; h < lastCompleteHour; h++) {
    hourlySteps.set(h, 0);
  }
  
  stepSamples.forEach(sample => {
    const sampleHour = new Date(sample.start || sample.startDate).getHours();
    if (sampleHour >= WAKING_START && sampleHour < lastCompleteHour) {
      const current = hourlySteps.get(sampleHour) || 0;
      hourlySteps.set(sampleHour, current + (sample.quantity ?? sample.value ?? 0));
    }
  });
  
  let sedentaryCount = 0;
  hourlySteps.forEach((steps) => {
    if (steps < 250) sedentaryCount++;
  });
  
  inactivity = sedentaryCount;
}
```

### Step 5: Update INACTIVITY Baseline Calculation
**File:** `src/services/SymptomRadarService.ts`

In `buildSignalHistories`, calculate partial-day baseline:
```typescript
// For INACTIVITY, use partial-day values based on current hour
const currentHour = new Date().getHours();
const WAKING_START = 6;
const WAKING_END = 22;
const hoursToInclude = Math.max(0, Math.min(currentHour, WAKING_END) - WAKING_START);

const inactivityValues = nights
  // Only include days that have enough data for fair comparison
  .filter(n => n.sedentaryHourly && n.sedentaryHourly.length >= hoursToInclude)
  .map(n => {
    // Sum only hours 0 to hoursToInclude (partial day matching current time)
    return n.sedentaryHourly!.slice(0, hoursToInclude).reduce((a, b) => a + b, 0);
  });

signalHistories.INACTIVITY = buildHistory(inactivityValues, 'INACTIVITY');
```

---

## Calculation Example

**Current hour:** 12 (noon)  
**Hours elapsed:** 6 (hours 6-11 complete)

**Today:**
| Hour | Steps | Sedentary? |
|------|-------|------------|
| 6 AM | 50 | ✓ (1) |
| 7 AM | 120 | ✓ (1) |
| 8 AM | 300 | ✗ (0) |
| 9 AM | 80 | ✓ (1) |
| 10 AM | 40 | ✓ (1) |
| 11 AM | 100 | ✓ (1) |
| **Total** | | **5 sedentary hours** |

**Historical baseline (same 6 AM - noon window):**
- Day 1: [1,1,0,0,0,1] → sum = 3
- Day 2: [1,0,0,1,0,0] → sum = 2
- Day 3: [1,1,1,0,0,0] → sum = 3
- Day 4: [0,0,0,1,1,1] → sum = 3
- **Mean:** 2.75 hours
- **MAD:** 0.5 hours

**Anomaly calculation:**
```
z-score = (5 - 2.75) / 0.5 = 4.5 → Strong positive anomaly
```
✅ Correctly identifies elevated inactivity for this time of day!

---

## Edge Cases

| Scenario | Handling |
|----------|----------|
| Before 6 AM | `wakingHoursElapsed = 0` → `inactivity = null`, signal unavailable |
| After 10 PM | `lastCompleteHour = 22` → Full 16 hours counted |
| No step data today | `inactivity = null` |
| Historical day has fewer hours than needed | Skip that day in baseline (`.length >= hoursToInclude`) |
| Step samples use `start`/`quantity` | Handle both formats: `sample.start \|\| sample.startDate`, `sample.quantity ?? sample.value` |
| Hour boundary (e.g., 10:30 PM) | Only count complete hours up to 10 PM (`lastCompleteHour = 22`) |

---

## Files Changed

1. `src/types/health.ts` - Add `sedentaryHourly` field
2. `src/services/StabilityDataFetcher.ts` - Return hourly arrays, store in night data
3. `src/services/SymptomRadarService.ts` - Calculate partial-day today + partial-day baseline

