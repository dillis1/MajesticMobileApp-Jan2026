# Majestic Adaptive Plan System — Full Product Specification v1.0

## Document Purpose
This specification consolidates the adaptive fitness guidance system into a single implementation-ready document for design and engineering handoff. All content is derived from the provided requirements with two clarifications applied:

1. **Notification suppression (v1):** Use Readiness score internally (e.g., <40 = suppress). No Train/Light/Rest verdict is shown to users.
2. **Zone progress sourcing:** Zone minutes come from all sustained heart-rate samples (workout HR plus any other sustained HR data). This is more correct physiologically and ensures anything in Zone 1 counts, including walks, light activity, or non-workout movement.

Daily plan targets adjust based on Readiness score; weekly targets remain user-defined. **Readiness low** = Readiness &lt; 40 (or implementation-defined X); used consistently for daily adjustment, Z1 floor, and notification suppression.

**Readiness unavailable:** If Readiness is missing (new user, sensor gap), treat as neutral: do not suppress notifications and do not adjust daily targets beyond baseline derivation.

**Load/baseline unavailable:** If insufficient history exists (new users, returning users), treat load metrics as neutral. v1 daily derivation does not use baselineLoad/acuteLoad/loadRatio; this fallback is for future load-based logic.

### Plain English (Before)
Plan helps you set a weekly training goal and see how you're doing each day. You pick one of three plans (Get Stronger, Improve Cardio, or Feel Better), set how many minutes you want in each category per week, and the app shows you today's targets and your progress. Daily targets adjust based on your Readiness—if you're tired, the app lowers today's suggested volume. Progress is based on all your heart rate data (workouts, walks, light activity—anything sustained), so Zone 1 minutes include easy movement, not just logged workouts. A Plan tile below Sleep and Readiness gives you a quick glance at what's left today. Tap it to see the full Plan screen: today's completed vs planned minutes per category (Zone 1, Zones 2–3, Zones 4–5, Strength), your progress percentage, this week's totals, last week's results, controls to edit your plan, and reminder settings. You can get gentle reminders if you're behind. The system never shows raw metrics or algorithms—it feels simple, not technical.

## 1. Purpose and Core Principle
### Purpose
Create an adaptive fitness guidance system that feels intuitive and non-technical, adapts to the user’s baseline automatically, provides daily guidance without prescribing workouts, scales from beginners to athletes, competes with Garmin/WHOOP, and avoids medical or coaching liability.

### Core Principle
Plans do not define workouts. Plans define how the system interprets effort and progress. Plans modify interpretation, not behavior.

## 2. Supported Plans (v1)

| Plan | Intent |
| --- | --- |
| Get Stronger | Increase strength capacity without chronic fatigue |
| Improve Cardiovascular Fitness | Increase aerobic capacity and endurance |
| Feel Better | Improve energy, reduce fatigue, build consistency |

These three plans cover >90% of real-world user intent.

## 3. Data Inputs
- **Required (already available):** Heart rate, activity duration, activity type, time in HR zones, strength training detection, sleep duration, resting HR, HRV (if available).
- **Derived:** Acute Load (7-day), Chronic Load (28-day EWMA), zone distribution, recovery signal, fatigue trend.

**Zone progress source:** Zone minutes come from all sustained heart-rate samples—workout HR samples plus any other sustained heart rate data (e.g., walks, light activity, non-workout movement). "Sustained" = ≥2–3 consecutive minutes in a zone (implementation-defined for v1; use 2–3 min as default). This ensures anything in Zone 1 is counted. Existing services ([HealthspanAggregator](src/services/healthspanV1_2/HealthspanAggregator.ts), [HRZoneService](src/services/healthspanV1_2/HRZoneService.ts)) may need to extend to include non-workout HR samples. Zones 1, 2–3, and 4–5 are grouped accordingly.

**Week boundaries:** Week runs Monday → Sunday (local time). "This Week" = current calendar week; "Last Week" = immediately preceding calendar week.

## 4. Plan Target Categories
Daily and weekly targets use four groups:

| Category | Meaning | Primary Source |
| --- | --- | --- |
| Zone 1 — Recovery | Easy movement, walking, mobility | `z1` from zone aggregation |
| Zones 2–3 — Aerobic | Main volume, endurance | `z23` from zone aggregation |
| Zones 4–5 — High Intensity | Stressful, performance work, capped | `z45` from zone aggregation |
| Strength Training | Separate target, minutes | Strength workout duration |

**Strength vs zones:** A strength workout contributes to Strength (duration) and to zone minutes (HR-based). Both count; a strength session adds to Strength and may add to z1/z23/z45 from its HR samples.

## 5. System Architecture
Core variables:
- `baselineLoad` = 28-day rolling average load
- `acuteLoad` = last 7 days
- `loadRatio` = `acuteLoad / baselineLoad`
- `recoveryScore` = f(HRV, RHR, sleep) — uses existing Readiness

### Plan Modifier Model
In v1, plan modifiers do not directly alter weekly targets or introduce new computation paths. Weekly targets are user-defined and persistent. The parameters below are future-facing metadata and are not consumed by v1 logic (daily derivation, caps, or UI).

| Variable | Purpose (future) |
| --- | --- |
| Load Multiplier | Will inform internal safety caps and daily derivation |
| Ramp Rate | Prevents injury |
| Zone Weighting | Shapes behavior |
| Recovery Sensitivity | When to rest |
| Messaging Tone | Per plan: Get Stronger = encouraging; Improve Cardio = neutral; Feel Better = calming |

Values are defined in the Plan Definitions section.

## 6. Plan Definitions (System Parameters)

| Parameter | Get Stronger | Improve Cardio | Feel Better |
| --- | --- | --- | --- |
| Load Multiplier | 1.05–1.15× | 1.05–1.15× | 0.9–1.05× |
| Ramp Rate | Moderate | Moderate | Conservative |
| Zone Bias | Z3–Z4 | Z2–Z4 | Z1–Z2 |
| Strength Weight | High | Medium | Moderate |
| Recovery Sensitivity | Medium | Medium | High |
| Overreach | Allowed briefly | Limited | Not allowed |

**Success definitions (descriptive, not adaptive):**
- **Get Stronger:** Strength load increases without sustained fatigue or HRV decline.
- **Improve Cardio:** Sustained aerobic load with stable recovery.
- **Feel Better:** Feeling more energized with stable recovery and no burnout.

## 7. Weekly Target Guidance — Ranges by Plan
Guidance ranges anchor intent using what is sufficient for most people while remaining flexible for more active users.

### Get Stronger — Strength-first training with supportive conditioning and limited high intensity

| Category | Typical Range | Notes |
| --- | --- | --- |
| Zone 1 (weekly) | 45–90 min | Supports recovery, circulation, and joint health without adding fatigue. |
| Zones 2–3 (weekly) | 60–120 min | Cardiovascular support without interfering with strength adaptation. |
| Zones 4–5 (weekly) | 15–30 min | Optional, tightly limited high-intensity work. |
| Strength Training (weekly) | 90–180 min | ~3–4 sessions per week of moderate length. |

### Improve Cardio Fitness — General aerobic fitness, endurance, and cardiovascular health

| Category | Typical Range | Notes |
| --- | --- | --- |
| Zone 1 (weekly) | 45–90 min | Enables recovery and sustainable volume. |
| Zones 2–3 (weekly) | 120–210 min | Core aerobic volume aligned with widely accepted fitness guidelines. |
| Zones 4–5 (weekly) | 20–45 min | Enough intensity to stimulate VO₂ and threshold adaptations without excess strain. |
| Strength Training (weekly) | 45–90 min | Supportive strength work for durability and injury prevention. |

### Feel Better — Energy, mood, consistency, and low fatigue

| Category | Typical Range | Notes |
| --- | --- | --- |
| Zone 1 (weekly) | 120–240 min | Walking-dominant movement to support wellbeing and stress reduction. |
| Zones 2–3 (weekly) | 45–120 min | Light to moderate aerobic activity, not performance-driven. |
| Zones 4–5 (weekly) | 0–15 min | Optional only; often zero. |
| Strength Training (weekly) | 45–90 min | Short, manageable sessions to maintain strength without overload. |

**Edit Plan UI example:**
```
Zones 2–3 (weekly)
[ − ]   150 min / week   [ + ]
Typical for this plan   120–210 min
Your recent average     95 min
```
Same pattern applies to all plans and categories; only the numbers change.

**"Your recent average"** = 4-week average of weekly minutes per category. Use all available data; require at least 7 days to display. Strength uses total weekly strength minutes; zones use weekly zone totals. **Fallback:** When &lt;7 days of data, hide the row or display "—".

## 8. Plan Tile (Collapsed)
- **Placement:** Plan tile appears below the Sleep and Readiness tiles on the home screen.
- **Purpose:** Quick view of what’s left today.
- **Shows:**
  - Title: Plan
  - Context: Today
  - Four horizontal progress bars: Zone 1, Zones 2–3, Zones 4–5, Strength
  - Bars use fill state to indicate done vs remaining; remaining = max(0, target − completed) so bars never show negative unfilled. No numbers, percentages, or axes.
- **Zero-target categories:** If a category's weekly target is 0, do not render an empty "incomplete" bar. Either hide that bar, visually disable it, or treat it as automatically complete on the tile.
- **Does not show:** Individual zone minutes, weekly info, training load language, or decision logic.

## 9. Plan Screen (On Tap)
### Header
- Title: Plan
- Plan selector: Get Stronger | Improve Cardio Fitness | Feel Better
- Helper: "This plan stays the same unless you change it."

### Today
- **Completed** = zone and strength minutes recorded for the current calendar day (user's local time) at time of computation.
- Subheading: "Planned activity for today"
- For each category: completed / planned (e.g., "22 / 40 min")
- Status indicators per category: Completed | In progress | Missed / behind (end of day)
  - **Logic:** Completed = completed ≥ planned for that category; In progress = completed < planned and not yet end of day; Missed / behind = end of day and completed < planned. **End of day** = midnight (start of next calendar day) in user's local time zone.
- Progress Today: 65% with caption "Based on your recent activity and recovery." (also used internally for notifications)
  - **Formula:** `Progress Today = min(100%, sum(completed minutes) ÷ sum(planned minutes))` across categories where `planned > 0`. Exclude categories with `planned = 0` from both numerator and denominator. **Fallback:** When `sum(planned) = 0` (rest day or zeroed plan), display Progress Today = 100% (nothing planned) and suppress status logic.

### This Week
- Subheading: "Progress toward your weekly plan"
- Weekly targets per category: completed / target (e.g., "145 / 240 min")
- Horizontal bars: filled = completed, unfilled = remaining (where remaining = max(0, target − completed) per category to avoid negative values when user exceeds target)
- Status label: "On track" | "Behind" | "Ahead"
  - **Algorithm:** Days elapsed = number of days from Monday through today (inclusive): Mon=1, Tue=2, …, Sun=7. Expected proportion = days elapsed ÷ 7. Actual proportion = sum(completed) ÷ sum(target) across categories. Ahead: actual > expected + 0.10; Behind: actual < expected − 0.10; On track: otherwise. **Fallback:** When sum(target) = 0 (user set all weekly targets to zero), hide the status badge or display "—".

### Last Week
- Actual vs target per category
- Outcome label: "On target" | "Slightly under target" | "Above target" (descriptive only)
  - **Thresholds (overall % of weekly target):** Above target >105%; On target 90–105%; Slightly under target <90%. **Fallback:** When last week's target = 0, display "—" or "No target set".

## 10. Edit Plan Screen
- **Location:** Plan screen → Edit Plan.
- **Model:** Apple-style numeric steppers (no sliders).
- **Editable:** Weekly targets per category with stepper + guidance.
  - Zone 1: `[−] X min/week [+]`
  - Zones 2–3: `[−] X min/week [+]`
  - Zones 4–5: `[−] X min/week [+]`
  - Strength: `[−] X min/week [+]`
- **Per-category display (example for Zones 2–3):**
```
[ − ]   150 min / week   [ + ]
Typical for this plan   120–210 min
Your recent average     95 min
```
  - Same pattern for all plans and categories, only the numbers change (see Section 7 for ranges by plan).
- **Interaction:** Step size 5 min; long-press accelerates; tap value for numeric keypad.
- **Footer:** "Your plan defines intent. Daily recommendations adapt automatically."
- **Defaults:** On first Plan open (no plan selected), apply automatically: Default plan = Feel Better; default weekly targets = midpoint of guidance ranges in Section 7, rounded to nearest 5 minutes. Thereafter, use guidance ranges when editing. Get Stronger = strength-weighted; Improve Cardio = aerobic-weighted; Feel Better = recovery-weighted. User may set values outside the typical range.
- **Constraints:** User-entered weekly values are never altered. Zones 4–5 cap applies only during daily target derivation (not in Edit Plan); cap value = plan-specific max from Section 7 (Get Stronger 30, Improve Cardio 45, Feel Better 15 min/week). Weekly targets may be set to zero by user; when Readiness is low, the Zone 1 floor applies only if the user's Zone 1 target is non-zero (see Section 11). Total load must stay within safe bounds (implementation-defined for v1; bounds and enforcement location TBD). Weekly targets stay user-defined; daily targets adjust based on Readiness.

## 11. Daily Decision Logic (Internal)
1. Compute remaining load: `remaining = targetWeeklyLoad - currentWeeklyLoad`. (Internal/future use; v1 daily targets are driven by Step 2 minutes-based derivation.)
2. **Derive today's targets (deterministic algorithm):**
   - **Remaining days** = today (inclusive) through Sunday: Mon=7, Tue=6, Wed=5, Thu=4, Fri=3, Sat=2, Sun=1.
   - **Remaining weekly minutes** per category = max(0, target − completed so far this week). Use this before dividing to avoid negative planned minutes when the user has exceeded a category target.
   - Base daily target per category = remaining weekly minutes for that category ÷ remaining days in week.
   - Readiness adjustment: if Readiness < X (e.g., 40), multiply base by Y (e.g., 0.5–0.7). Values X and Y are implementation-defined once and applied consistently. Adjustment reshapes daily targets only; weekly targets unchanged.
   - Zones 4–5 cap: during derivation only, never exceed plan-specific weekly cap ÷ remaining days (cap from Section 7). User-entered values in Edit Plan are never altered.
   - Zone 1 minimum: When Readiness is low, the system must not force additional training volume that exceeds the user's defined weekly targets. The Zone 1 floor applies only when the user's Zone 1 weekly target is non-zero. If the user set Zone 1 to 0, do not inject a floor; respect the zero.
3. Translate to activity options: easy / moderate / strength (e.g., "You can reach today's target with: 30 min easy • 20 min moderate • 15 min strength" — internal use only).
4. Notification suppression: if Readiness low (e.g., <40), suppress notifications.

**Progress thresholds:**
- <50%: Under target
- 50–85%: On track
- ≥85%: Target met
- 100%+: Recovery recommended (internal)

## 12. Notifications
- **Location:** Plan screen, section "Reminders".
- **User controls:**
  - Master toggle: ON/OFF
  - Per window: Morning | Midday | Evening (independent toggles)
  - Helper: "We'll only remind you if you haven't reached today's plan."
  - Defaults: Off until user opts in; Morning pre-selected when prompted.

### Time Windows and Conditions
All times use the user's local time zone.

| Window | Time | Shown If | Purpose |
| --- | --- | --- | --- |
| Morning | 8–10am | App not opened yet today | Orientation |
| Midday | 12–2pm | Progress < ~40% | Course correction |
| Evening | 5–7pm | Progress < 85% | Closure |

**Notification copy:**
- Morning: "Today's plan is ready."
- Midday: "You haven't reached today's plan yet. A short session would help."
- Evening: Use "close" language only when Progress Today is 50–85%. When Progress &lt;50%, use copy appropriate to being far from target (e.g., "You haven't reached today's plan yet. A short session would help."). Do not use "close" for users far below target.

**Progress-tiered variants (optional):**
- Progress &lt;50%: "You're behind today's plan. A short walk or workout would help."
- Progress 50–85%: "You're close to today's activity goal. A short walk or light workout would get you there."

(Evening reminder must use progress-appropriate copy: &lt;50% = far-from-target copy; 50–85% = close copy.)

(Progress ≥85% copy removed—notifications are suppressed at that level; positive reinforcement is via confirmation on next app open.)

**Suppression rules (v1):**
- Readiness score < 40 (internal rule; no verdict shown) → no notification
- Target already met → no notification
- After ~9pm → no notification
- Max one notification per window per day
- Never stack notifications; never guilt or shame

## 13. What Users Never See
- EPOC
- ACWR / load ratio
- Multipliers or algorithm details
- Zone math or raw physiological metrics

## 14. Safety and Trust
- Automatic deload when recovery drops (internal)
- No "failure" language
- No training push when recovery is poor
- No more than one daily session recommended
- No medical diagnosis or coaching liability

## 15. Relationship to Training Load
- **Training Load:** What the user has done (moderate/high intensity, 7/28-day baselines, analytical).
- **Plan:** What the user is aiming to do (daily/weekly targets, progress, actionable).

Plan screen copy: "Training Load shows what you've been doing. Plan shows what you're aiming to do next." This appears once at the bottom of the Plan screen under the heading "How this works".

## 16. Plan Persistence and Selection
- Plan selected from Plan screen; no separate settings or onboarding prompt in v1.
- Plan persists week to week; system does not auto-change it.
- Weekly targets stay user-defined; daily targets adjust based on Readiness.

## 17. Scope (v1)
- Plan does not determine Train / Light / Rest (no verdict shown).
- Weekly targets stay user-defined; daily targets do adjust based on Readiness.
- Plan includes: user-defined intent (weekly targets by zone + strength), daily/weekly execution tracking (daily adjusted by Readiness), last-week comparison.
- Physiological recommendations (Train/Light/Rest) are out of scope for v1 and will be a later feature.
- Excluded: Weekly feedback narrative (e.g., "You stayed consistent and maintained healthy training levels"); no adaptive qualitative summaries.

## 18. Design Principles
- Plan vs reality is explicit (never just raw activity).
- Daily = action, Weekly = strategy.
- No scrolling required to answer: "What should I do today?", "Am I on track this week?", "Did I do better or worse than last week?"

## 19. Implementation Mapping

| Spec Area | Existing Code | New Work |
| --- | --- | --- |
| Zone minutes | `HealthspanAggregator`, `HRZoneService`, `TRIMPCalculator` | Extend to all sustained HR samples (not just workouts); align grouping (`z1`, `z23`, `z45`) with Plan categories. |
| Training Load | `TrainingLoadService`, `useTrainingLoad` | Read-only; Plan consumes, does not modify. |
| Readiness | `ReadinessService` | Use for notification suppression (internal) and daily target adjustment. |
| Plan tile/screen | None | New `PlanTile`, `PlanScreen`, `EditPlanScreen`. |
| Notifications | None | New notification service + scheduling. |
| Plan state | None | New `PlanService`, persistence, plan types. |

## 20. UI Copy Summary

| Location | Copy |
| --- | --- |
| Progress Today caption | Based on your recent activity and recovery. |
| Plan tile title | Plan |
| Plan selector helper | This plan stays the same unless you change it. |
| Today subheading | Planned activity for today |
| This Week subheading | Progress toward your weekly plan |
| Edit Plan subheading | Set your intended weekly volume. Daily targets adjust automatically. |
| Edit Plan footer | Your plan defines intent. Daily recommendations adapt automatically. |
| How it works | Training Load shows what you've been doing. Plan shows what you're aiming to do next. |
| Morning notification | Today's plan is ready. |
| Midday notification | You haven't reached today's plan yet. A short session would help. |
| Evening notification | Progress 50–85%: "You're close to today's plan. A little more would complete it." Progress &lt;50%: "You haven't reached today's plan yet. A short session would help." |

### Plain English (After) — All Features
- On first Plan open, default plan is Feel Better with mid-range weekly targets from Section 7. Week runs Monday–Sunday.
- Choose Get Stronger, Improve Cardio Fitness, or Feel Better. Your plan stays until you change it.
- Set weekly minutes for Zone 1 (recovery), Zones 2–3 (aerobic), Zones 4–5 (high intensity), and Strength. Values adjust via numeric steppers (5-minute steps).
- Daily targets derive from your weekly plan and adjust via Readiness. Low Readiness lowers today's suggested volume.
- Plan tile (home) sits below Sleep and Readiness and shows four progress bars (Zone 1, Zones 2–3, Zones 4–5, Strength)—filled = done, empty = remaining (remaining = max(0, target − completed)), no numbers.
- Plan screen shows Today (completed vs planned minutes per category + status + Progress Today % with caption), This Week (weekly progress bars + status label), Last Week (actual vs target + outcome label), Edit Plan controls, and Reminders toggles. Bottom section explains Training Load vs Plan.
- Edit Plan uses Apple-style steppers with "Typical for this plan" ranges and "Your recent average" context. Guidance ranges: Get Stronger (Z1 45–90, Z2–3 60–120, Z4–5 15–30, Strength 90–180 min); Improve Cardio (Z1 45–90, Z2–3 120–210, Z4–5 20–45, Strength 45–90 min); Feel Better (Z1 120–240, Z2–3 45–120, Z4–5 0–15, Strength 45–90 min). Footer reiterates adaptation message.
- Zone minutes source includes all sustained HR samples (workouts plus walks, light activity, non-workout movement). Anything in Zone 1 counts as Zone 1.
- Notifications: Master toggle + Morning (8–10am), Midday (12–2pm), Evening (5–7pm) toggles. Conditions: Morning if app not opened; Midday if progress <40%; Evening if progress <85%. Suppress when Readiness <40, target met, or after ~9pm. Never stack; never guilt. Defaults off until opt-in; Morning preselected when prompted.
- Progress thresholds: <50% under target, 50–85% on track, ≥85% target met, >100% recovery recommended (internal).
- Hidden complexity: No user exposure to EPOC, ACWR, multipliers, algorithms, or raw zone math.
- Safety: No training push when recovery poor; max one session/day; no failure language; no medical diagnosis.
- Relationship to Training Load: Training Load = history; Plan = near-term intent; copy explains difference at bottom of Plan screen.

## Deliverable
A single markdown file `docs/majestic-adaptive-plan-spec-v1.md` (this document) containing the full specification, suitable for design and engineering handoff.
