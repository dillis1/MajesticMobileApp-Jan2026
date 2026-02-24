# Reorder All Health Cards When Banner Visible

## Goal

Same idea as the mini rings: when the banner is visible, put actionable tiles first and **Sleep + Readiness last**. The only extra rule for cards: if Symptom Radar has minor/major signs, show it first; otherwise show it before Sleep/Readiness. Everything else is "actionable first, Sleep/Readiness last."

## Why four order arrays (not two)

- **Rings:** One rule — when banner shows, move Sleep and Readiness to the last two rings. Already done; no change.
- **Cards:** Same rule, plus Symptom Radar can appear in two positions: **first** when it has minor/major signs, or **before Sleep/Readiness** when it doesn’t. We need **four** order arrays: two when the banner is visible (Order A = radar first, Order B = radar 7th), and two when the banner is hidden so the same single list still matches today’s layout (DEFAULT_ORDER_WITH_SYMPTOMS = radar first, DEFAULT_ORDER_NO_SYMPTOMS = radar 7th). Same nine ids in each; only the order differs.

## Triggers

- **Banner visible:** Use `shouldShowBanner` to choose between the two banner orders: `shouldShowAtTop` → Order A (BANNER_ORDER_WITH_SYMPTOMS), else Order B (BANNER_ORDER_NO_SYMPTOMS).
- **Banner hidden:** We still render the same 9-card list; we just choose `DEFAULT_ORDER_WITH_SYMPTOMS` or `DEFAULT_ORDER_NO_SYMPTOMS` (based on `shouldShowAtTop`) so the layout matches today. No separate blocks.

Existing booleans in [HealthMetrics.tsx](src/components/HealthMetrics.tsx): `shouldShowBanner`, and `shouldShowAtTop` (today computed inside an IIFE; must be moved to component scope — see Functional review §1). Ensure the new component-level `shouldShowAtTop` does not conflict with any other variable in the file.

## Card IDs in the reorderable block

Nine cards: `symptomRadar`, `plan`, `stress`, `physicalEffort`, `trainingLoad`, `majesticAge`, `fitness`, `sleep`, `readiness`.

## Orders

**Order A — Banner visible + symptoms (Symptom Radar first)**  
1. Symptom Radar  
2. Plan  
3. Stress  
4. Physical Effort  
5. Training Load  
6. Majestic Age  
7. Fitness  
8. Sleep  
9. Readiness  

**Order B — Banner visible + no symptoms**  
1. Plan  
2. Stress  
3. Physical Effort  
4. Training Load  
5. Majestic Age  
6. Fitness  
7. Symptom Radar  
8. Sleep  
9. Readiness  

**Banner hidden (default)**  
Same single list of nine cards; order matches current layout: either Symptom Radar first when `shouldShowAtTop`, or Symptom Radar 7th (before Sleep/Readiness) when not. Use `DEFAULT_ORDER_WITH_SYMPTOMS` or `DEFAULT_ORDER_NO_SYMPTOMS` (see Implementation approach).

## Implementation approach

1. **When banner is visible:** Render one ordered list of all nine cards (no separate “Symptom Radar at top” block). Choose order:
   - `shouldShowAtTop` → Order A  
   - else → Order B  
   Use a single `cardOrder.map(id => <View key={id}>…</View>)` with a dispatcher (e.g. `renderCard(id)`) that returns the existing JSX for each card. Keys = card ids so React moves nodes instead of remounting.

2. **When banner is hidden:** Use the same single list of nine cards; choose `DEFAULT_ORDER_WITH_SYMPTOMS` (Symptom Radar first) or `DEFAULT_ORDER_NO_SYMPTOMS` (Symptom Radar 7th) so the tree never changes and toggling the banner does not remount cards.

3. **Constants:** Define four order arrays (same nine ids): `BANNER_ORDER_WITH_SYMPTOMS`, `BANNER_ORDER_NO_SYMPTOMS`, `DEFAULT_ORDER_WITH_SYMPTOMS`, `DEFAULT_ORDER_NO_SYMPTOMS`. Do not reuse `PRIMARY_CARDS_ORDER_*` for these.

4. **Dispatcher:** Extend the current `renderPrimaryCard` idea to a single `renderCard(id)` that handles all nine ids (symptomRadar, plan, stress, physicalEffort, trainingLoad, majesticAge, fitness, sleep, readiness). Reuse existing card JSX/logic; no new state or data flow.

## Mini rings (SignalRingRow)

No changes. The mini rings already display in the correct order (banner visible → stress, physical effort, etc. first; sleep, readiness last via existing `tileOrder`). When Symptom Radar has minor or major signs, the **rings do not reorder**; only the **cards** use the two orders (Order A with Symptom Radar first vs Order B). This plan affects cards only.

## Placement

The reorderable block is the main card list after the banner and before the Advanced Section Toggle. Everything after (Advanced section, modals) is unchanged.

## Implementation rules (must follow)

**Single render source**  
The reordered list is the **sole** rendering location for all nine cards. Remove every existing standalone block that renders any of these cards: the "Symptom Radar at top" block, the "Symptom Radar here" block, the current primary cards map (five cards), the Training Load block, the Majestic Age block, and the Fitness block. All nine cards must render **only** via `renderCard(id)`. There must be zero standalone JSX instances of those cards elsewhere.

**Filter before map (no empty wrappers)**  
When a card can be unavailable, **filter the order array before mapping** (e.g. `cardOrder.filter(id => isCardVisible(id))`), then map. Applies to any conditional card: e.g. Fitness if it becomes conditional, and Symptom Radar when it should not show (e.g. no data / insufficient_data). `isCardVisible(id)` (or equivalent) must account for all such cases so we never render a wrapper for an unavailable card. Do not rely on `renderCard(id)` returning null while still rendering `<View key={id}>…</View>` — that would leave an empty box.

**Fresh JSX, no memoized elements**  
`renderCard(id)` must return **fresh JSX every render** using **current** props/state. Do **not** memoize the returned elements (e.g. no `useMemo(() => ({ … <Card /> }), [])`). Otherwise props freeze and cards stop updating.

## Invariants

- Same nine cards in both banner-visible orders; only order changes.
- Stable keys (card id) on the wrapper `View` for each card.
- Single render path for cards (one list for both banner visible and hidden; one map).
- Props and logic per card unchanged; only order differs.

## Verification

- Banner visible + minor/major signs → Symptom Radar first, then Plan…, Sleep and Readiness last.
- Banner visible + no signs → Plan first, … Fitness, Symptom Radar, Sleep, Readiness last.
- Banner hidden → Same visual order as today (Symptom Radar first or 7th) via default order arrays.
- No remount-induced scroll reset; no remount flicker; tile state preserved (stable keys). Layout shift when order changes is expected — we do not guarantee identical scroll offset.

---

## Functional review (corrections required)

**1. `shouldShowAtTop` must be in component scope**  
Today `shouldShowAtTop` is computed only inside the "Symptom Radar at TOP" IIFE. To choose order when banner is visible (and for default order when hidden), the same condition must be available where `cardOrder` is chosen. **Required:** Compute `shouldShowAtTop` once at component level with: `symptomRadarData && (symptomRadarData.status === 'active' || symptomRadarData.status === 'provisional') && (symptomRadarData.radarLevel === 'minor_signs' || symptomRadarData.radarLevel === 'major_signs')`. Use it when selecting the order array. **Important:** `shouldShowAtTop` must depend only on **resolved** radar data (`symptomRadarData`, `status`, `radarLevel`), not on loading state — otherwise order can oscillate (loading → undefined → data) and reorder twice.

**2. Use one list for both banner visible and banner hidden (avoid remount)**  
If the implementation uses two branches — "when banner visible → one map of 9" and "when banner hidden → current separate blocks" — then when the user goes from banner visible to hidden (e.g. data loads), the tree structure changes and React will remount all cards, causing scroll jump and flicker. Verification requires "No remount flicker." **Required:** Use a **single** list of nine cards for both states. When banner is hidden, use a default order that matches current layout: either `[symptomRadar, sleep, readiness, plan, stress, physicalEffort, trainingLoad, majesticAge, fitness]` when `shouldShowAtTop`, or `[sleep, readiness, plan, stress, physicalEffort, trainingLoad, majesticAge, symptomRadar, fitness]` when not. So you have three (or four) order arrays; only the chosen order changes, not the tree. No separate "Symptom Radar at top" block when using the single list.

**3. Fitness conditional**  
`shouldShowFitnessCard` is currently `true`. If it is ever made conditional, **filter the order array before mapping** (e.g. omit `'fitness'` when not visible) so no wrapper is rendered for that id. Do not render `<View key="fitness">{null}</View>` — that leaves empty spacing. Prefer `cardOrder.filter(id => isCardVisible(id))` (or equivalent) before `.map()`.

---

## Plan check (no other functional errors)

- **Orders A and B:** Correct; nine cards; Symptom Radar first vs 7th.
- **Default orders** (Functional review §2): Correct; match current layout when banner hidden.
- **Triggers:** `shouldShowBanner` + `shouldShowAtTop`; Order A/B and default orders are consistent.
- **Resolved:** Implementation approach point 2 now requires the same single list when banner is hidden (default order arrays); no separate blocks, so no remount when banner toggles.
- **Invariants:** Already state single render path for both states.
- **Verification:** "Banner hidden" means visual order matches today (Symptom Radar first or 7th) via default order arrays.
- **Formula:** Functional review §1 had a typo (`status === 'active' || 'provisional'`); corrected to `status === 'active' || status === 'provisional'` (and same for radarLevel).
