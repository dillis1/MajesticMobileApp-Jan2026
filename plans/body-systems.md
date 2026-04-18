# Body Systems — Web → Mobile Port Plan

## Context

On the Health Hub, the **Body Systems** row (id `bodySystems` in [HealthHubScreen.tsx:63-70](src/components/HealthHubScreen.tsx)) currently opens the placeholder "Unlock" modal. This plan replaces it with a real feature mirroring the web app's **Dashboard** (13 body systems, each with metrics / AI insights / related symptoms / imaging / trends).

This plan follows the pattern of the already-shipped **Functional Health Areas** port: thin list→detail mobile screens over the same Express + JWT endpoints the web uses; shared `authedFetch`; snake_case types mirroring the server; `StatusChip` / `MicroRangeBar` reused where applicable.

**User-specified mobile adaptations:**
1. Vertical list (like Functional Health), not the web's grid of colored tiles.
2. Each list row shows the top 1–2 related symptom names as bullets (keeps the "this is why you'd care" signal the web tile communicates through the symptom pills).
3. Detail page redesigned for a narrow scrollable phone layout rather than a multi-column modal.
4. **Do not implement yet** — this is a plan only.

## How the web feature works (summary)

### Endpoints

All JWT-auth'd. Paths below are written relative to the `/api` prefix — the mobile service must pass `'/api/dashboard/...'` into `authedFetch` (same convention used by [FunctionalHealthService.ts](src/services/FunctionalHealthService.ts)).

| Method | Path | Body | Purpose | Mobile usage (M0) |
|---|---|---|---|---|
| GET | `/api/dashboard` | — | List all 13 systems with counts + top 2 most-recently-logged symptom names per system (sorted by `created_at DESC`, not probability) | **List screen** |
| GET | `/api/dashboard/systems/:id` | — | Full detail for one system (metrics, insights, color). **No imaging array** — only the list has an imaging count. | **Detail screen** |
| GET | `/api/dashboard/systems/:id/symptoms` | — | Symptoms affecting this system + a freshly AI-generated `insight`. **Slow (3–5 s): server calls OpenAI per request, no cache.** | **Detail screen – symptoms section (parallel, non-blocking)** |
| POST | `/api/dashboard/systems/:id/additional-insights/generate` | _(empty)_ | Kick off AI generation of the "Additional Insights" card. **Does not return content** — client must refetch the detail after 200. | **Detail screen – generate button** |
| GET | `/api/metrics/system/:id/trends` | — | Per-metric time-series for charts | **Deferred to M1** (see below) |

### Data shapes (mirror verbatim — fields are camelCase on the wire)

```ts
// 13 canonical systems. Copy from web /database/schema.js:9-23 into a TS const.
interface BodySystem { id: number; name: string; description: string }

// calculateTileColor returns 'green' | 'white' | 'gray'. The dashboard summary also
// counts 'yellow' and 'red' buckets, so treat the server field as an open enum and
// map any unexpected value to 'Attention'.
type TileColor = 'green' | 'white' | 'yellow' | 'red' | 'gray';

// GET /api/dashboard → envelope (not a success wrapper)
interface DashboardResponse {
  dashboard: SystemListItem[];
  summary: { /* total_systems, systems_with_data, green/yellow/red/gray_systems, ... */ };
  daily_plan: unknown | null;  // ignored in M0 (Daily Plan has its own endpoint)
}
interface SystemListItem {
  id: number;
  name: string;
  description: string;
  color: TileColor;
  keyMetricsCount: number;
  totalMetricsCount: number;
  imagingStudiesCount: number;
  symptomsCount: number;
  symptoms: string[];           // top 2 symptom names, server-sliced
  lastUpdated: string | null;   // test_date ISO or null
}

// GET /api/dashboard/systems/:id → the service result is returned AS-IS; no envelope.
// 404 'System not found or no data available' can occur (defensive guard) — but for
// ids 1..13 with an authenticated user the service always returns the object, even
// when every array is empty. Client must still handle 404.
interface SystemMetric {
  id: number;
  metric_name: string;
  metric_value: string;         // stored as text; parseFloat at render time
  metric_unit: string | null;
  reference_range: string | null;   // e.g. "70-99"
  test_date: string | null;         // ISO string or null (raw SELECT m.*)
  formatted_test_date: string | null;  // 'YYYY-MM-DD' helper column the server adds
  is_key_metric: boolean;
  is_in_range: boolean | null;
  filename: string | null;          // from uploads join
  upload_date: string | null;
}
interface CustomMetric {
  id: number;
  metric_name: string;
  value: string;
  units: string | null;
  normal_range_min: number | null;
  normal_range_max: number | null;
  range_applicable_to: string | null;
  source_type: string | null;
  review_status: string | null;
  created_at: string;
  is_key_metric: false;           // hard-coded false from the query
  metric_type: 'custom';
}
interface SystemInsights {
  // Parsed JSON from ai_outputs_log.response. Shape is open-ended; prior system_insights
  // rows typically contain { summary: string; keyDrivers?: string[]; ... } but schema
  // is not enforced. Render defensively.
  [k: string]: unknown;
}
interface AdditionalInsights {
  content: string;        // RAW response string from ai_outputs_log.response — may be
                          // plain text or a JSON-stringified object. Try JSON.parse(); on
                          // failure treat as markdown/plain text.
  generatedAt: string;    // ISO
}
interface SystemDetailResponse {
  system: BodySystem;
  keyMetrics: SystemMetric[];
  nonKeyMetrics: SystemMetric[];
  customMetrics: CustomMetric[];
  insights: SystemInsights | null;
  additionalInsights: AdditionalInsights | null;
  color: TileColor;
  // NOTE: no imagingStudies array. The only imaging signal is the list's
  // imagingStudiesCount. Detail view does not receive imaging metadata.
}

// GET /api/dashboard/systems/:id/symptoms
interface SystemSymptom {
  id: number;
  symptom: string;
  location: string;
  frequency: string;
  duration: string;
  patterns: string[];
  patternCustom: string;     // server coerces null → ''
  modifiers: string[];
  modifierCustom: string;    // server coerces null → ''
  notes: string;             // server coerces null → ''
  probability: number;       // 0..1 from affected_systems JSONB
}
interface SystemSymptomsResponse { success: true; symptoms: SystemSymptom[]; insight: string | null }

// IMPORTANT latency note: this endpoint calls OpenAI on every request to generate
// `insight` (no caching). Expect 3–5s P50 even for unchanged data. Implications:
//   • Do NOT block the detail render on this fetch — run it in parallel and render the
//     rest of the page while it's pending.
//   • Show a small "Analyzing symptoms…" placeholder inside the Related Symptoms card
//     only, not a full-screen spinner.
//   • The `symptoms` array itself comes from the DB synchronously; if the AI call fails
//     the server swallows the error, returns `insight: null`, and still returns the
//     symptom rows. Treat null insight as normal, not an error.

// POST /api/dashboard/systems/:id/additional-insights/generate
// Does NOT return the generated content. Responses:
//   200 { message: 'Generated successfully' }           — generation ran; refetch detail
//   200 { message: 'Already exists, reload to see' }    — idempotent guard; refetch detail
//   400 { error: 'No metrics available for analysis' }  — show "not enough data" banner
//   404 { error: 'System not found' }                   — impossible for ids 1..13
//   500 { error: '...' }                                — LLM/service failure; retry
// Client MUST refetch GET /dashboard/systems/:id after a 200 to read additionalInsights.
interface GenerateResponse { message: string }
```

### Color → StatusChip mapping

Reuse `StatusChip`. Map web's `TileColor` onto the canonical `'Good' | 'Attention' | 'No Data'` set:

| Web | Mobile status | Mobile label |
|---|---|---|
| `green` | `Good` | "Good" |
| `white`, `yellow`, `red`, _any other non-gray_ | `Attention` | "Attention" |
| `gray` | `No Data` | "Needs Data" |

Do the mapping in a small `colorToStatus()` helper inside `src/types/bodySystems.ts` so both the list and detail use one source of truth. The helper accepts `string` (not the closed enum) and defaults unknown values to `'Attention'` — the server is the source of truth for the literal set.

## Screen-by-screen flow (mobile)

Intra-tab stack: Hub → **BodySystemsScreen** (list) → **SystemDetailView** (swapped in-place via local `ScreenView` state, same pattern as [FunctionalHealthScreen.tsx:26-68](src/components/FunctionalHealthScreen.tsx)). `MainTabNavigator.healthStack` gets one new value, `'bodySystems'`.

### Screen A — BodySystemsScreen (list)

- **Header:** back chevron → Hub; centered title "Body Systems". (Copy pattern from FunctionalHealthScreen header.)
- **States:** loading spinner / error banner + retry / empty (unlikely; server always returns 13 rows — if `systems.length === 0`, show "No data yet").
- **Row layout** (vertical list inside a single `listCard`, same tokens as Functional Health list):

  ```
  ┌──────────────────────────────────────────────────┐
  │ CARDIOVASCULAR                       [Good]  ›   │
  │ · Chest tightness on exertion                    │
  │ · Palpitations when lying down                   │
  └──────────────────────────────────────────────────┘
  ```

  - Line 1 (title row, same style as Functional Health area name): uppercased, 13pt, letterSpacing 0.5, `StatusChip` + chevron on the right.
  - Lines 2+ (only when `item.symptoms.length > 0`): small bullets (`· ` prefix), `Colors.TEXT_SECONDARY`, font 12, each line `numberOfLines={1}`. Show up to **2** (what the server returns).
  - No subtitle/description on the row — the web description is long and redundant against the system name; save vertical space.
  - When `symptomsCount > 2`, append a third line "· +N more" in tertiary color so users know the row summary is truncated.
  - When `color === 'gray'`, dim the row with `opacity: 0.5` (same as Functional Health's "No Data" rows). Tap still opens detail — the detail view explains why there's no data.
- **Pull-to-refresh:** `RefreshControl` → re-runs GET `/dashboard` (parity with Functional Health).
- **Tap → swap `view` to `{ kind: 'detail', systemId, systemName, imagingStudiesCount, totalMetricsCount, color }`**. Passing the list-known fields lets the detail header and the Additional Insights card render correctly before the detail fetch resolves (and also gives the detail view the imaging count, which is not on the detail response).

### Screen B — SystemDetailView (single system, scrollable)

The web version is a wide modal with seven stacked sections in a single column plus side navigation. On mobile we keep the stack but reorder and trim so the top of the viewport is immediately useful, and lazy-render the heavier sections.

**Layout (top → bottom):**

1. **Header** (sticky `paddingTop: insets.top + 10`): back chevron, centered system name, a right-side spacer. Below the header, a one-line `description` in secondary color + a single `StatusChip` right-aligned. Matches the `AreaDetailView` header pattern.

2. **AI Summary card** (`insights`) — _only if `insights` is present_. Render `summary` as body text; render `key_drivers` as bullets if provided. Same card style as Functional Health's summary card. **No "Generate" button here** — the `insights` field is produced by existing server AI pipeline, not on demand.

3. **Related Symptoms card** — fetched in parallel with the detail fetch via GET `/dashboard/systems/:id/symptoms`. Renders:
   - Heading "Related Symptoms" + small count badge.
   - Each symptom row: `symptom` (bold, white) • meta line `location · frequency · duration` (secondary color, same pattern as [SymptomRow.tsx](src/components/symptoms/SymptomRow.tsx)). Tap **opens the existing SymptomsScreen wizard in edit mode** for that id — reuse; don't build a new editor. (Requires exposing an `initialEditId` prop path through `MainTabNavigator`; if that's too invasive this milestone, fall back to read-only rows and defer the edit jump — see Open Follow-ups.)
   - If `insight` (the server's per-system symptom pattern insight) is non-null, render it in a small secondary-text block above the rows.
   - Empty state: "No symptoms logged for this system" + inline CTA "Log a symptom" → navigate to SymptomsScreen (back to Health tab).

4. **Key Metrics card** — `key_metrics` array. Same pattern as Functional Health's "Supporting Evidence" rows: metric name, value + unit, `MicroRangeBar` when `reference_range` parses, optional color dot for `is_in_range === false`. Expand-on-tap (show `test_date`, source badge) keyed by `metric_name` (stable — avoid index-keyed expansion; the [AreaDetailView.tsx](src/components/functionalHealth/AreaDetailView.tsx) precedent uses a `Set<string>`).

5. **Non-Key Metrics** — collapsible section, collapsed by default. Header: "Other Metrics (N)" + chevron. Renders the same row component as Key Metrics.

6. **Custom Metrics** — _only if `custom_metrics.length > 0`_. Collapsed by default. Same row layout; uses `normal_range_min/max` for the range bar when both present.

7. **Additional Insights card** — _always rendered, contents depend on state_:
   - If `additionalInsights` present: try `JSON.parse(content)` — if that yields an object, render its fields (e.g. `summary`, `keyDrivers`) the same way the main AI summary card does; otherwise render `content` as plain text. Footer: "Generated {formatTestDate(generatedAt)}" + secondary "Regenerate" button.
   - If null: heading + one-line description ("Deeper AI analysis of your {system.name} data") + primary button "Generate insights". Tapping fires POST; show inline spinner + "Generating…". **The POST does not return the insights content** — on 200 (either `Generated successfully` or `Already exists, reload to see`) the hook must refetch GET `/dashboard/systems/:id` and swap in the new `additionalInsights` object.
   - Error mapping for the POST:
     - `400 "No metrics available for analysis"` → disable the button, show "Add lab results before generating insights" helper text.
     - `500` → inline retry banner scoped to the card.
   - Disable the button up-front when `color === 'gray'` _or_ `totalMetricsCount === 0` is known (it's only on the list item — pass it through to the detail view via the `ScreenView` payload, alongside `systemId`/`systemName`). Explain with helper text when disabled.

8. **Imaging Studies** — the detail response does **not** include imaging metadata; only a count is available on the list. Plan decision: show a muted one-liner at the bottom ("{imagingStudiesCount} imaging studies on file") when the list-provided count > 0, or omit the section entirely when zero. Tap does nothing in M0 — drill-in is deferred. Pass `imagingStudiesCount` through the `ScreenView` detail payload so the detail view can render without another fetch.

9. **Trends** — **deferred to M1.** Rationale: the trends endpoint returns multi-metric time-series that would require a chart library (victory-native or react-native-svg-charts) and design work well beyond this milestone. Link placeholder at the bottom: "Trends chart coming soon".

**Loading / error:**
- Header + a compact skeleton renders immediately from the list-item payload (name, description, status chip derived from `color`). A centered spinner covers the body while the **detail** fetch is pending.
- Related Symptoms has its own independent loading state — this endpoint takes 3–5 s due to the server-side LLM call, so we must not block the page on it.
- On 404 from the detail fetch (defensive — ids 1..13 don't normally 404): pop back to the list + toast "That system is no longer available" (mirrors `showNotFoundToast()` in [FunctionalHealthScreen.tsx:28-34](src/components/FunctionalHealthScreen.tsx)).
- On 401: same auth-missing banner the list uses.
- The detail fetch and the symptoms fetch run **in parallel** (`Promise.allSettled`); if one fails the other still renders its own error banner scoped to its card.

## Files to create

| Path | Purpose |
|---|---|
| `src/types/bodySystems.ts` | Types above (snake_case server mirroring), `HEALTH_SYSTEMS` const (id→name/description, ported from web schema.js), `colorToStatus()` helper, `TILE_COLORS` constant if needed. |
| `src/services/BodySystemsService.ts` | `fetchDashboard(signal)`, `fetchSystemDetail(id, signal)`, `fetchSystemSymptoms(id, signal)`, `generateAdditionalInsights(id, signal)`. Uses shared `authedFetch` + `HttpError`. |
| `src/hooks/useBodySystems.ts` | `{ systems, loading, refreshing, error, refresh, reload }` for the list screen. AbortController + unmount cleanup (same shape as [useFunctionalHealth.ts](src/hooks/useFunctionalHealth.ts)). |
| `src/hooks/useSystemDetail.ts` | `{ detail, detailError, symptoms, symptomsLoading, symptomsInsight, symptomsError, loading, reload, generating, generate, generateError, generateDisabledReason }` — drives the detail view. Shape: on mount, dispatches detail + symptoms fetches in parallel (each with its own AbortController + error state); `reload()` re-dispatches both; `generate()` POSTs additional-insights then, on 200 (either "Generated" or "Already exists"), silently calls the detail-only refetch so the new `additionalInsights` object shows up. Keeps the screen thin. |
| `src/components/BodySystemsScreen.tsx` | List + detail swap container. Mirrors [FunctionalHealthScreen.tsx](src/components/FunctionalHealthScreen.tsx): `ScreenView` union, `BackHandler`, `showNotFoundToast`. |
| `src/components/bodySystems/SystemDetailView.tsx` | The detail screen described in Screen B. Keep large-but-single: inline KeyMetricRow / CollapsibleSection / AdditionalInsightsCard / SymptomsSection components inside this file the same way `AreaDetailView` inlines `EvidenceRow`. Only promote to its own file if reused. |
| `src/components/bodySystems/SystemListRow.tsx` | Single row with title + StatusChip + bullet symptom lines. Small and focused — reused nowhere else but lifts the row layout out of the screen's JSX for readability. |

**Reuse, do not duplicate:** `StatusChip`, `MicroRangeBar`, `parseReferenceRange`, `formatTestDate` (all from [src/components/functionalHealth/](src/components/functionalHealth/)). `authedFetch` from [src/services/authedFetch.ts](src/services/authedFetch.ts). `HttpError` currently lives only in [src/services/FunctionalHealthService.ts](src/services/FunctionalHealthService.ts) — **this port must move it into `authedFetch.ts`** and update `FunctionalHealthService.ts` to import it back. Doing this as part of M0 avoids re-implementing the class a third time. Design tokens from `src/constants/designTokens.ts`.

## Files to modify

| Path | Change |
|---|---|
| [src/components/HealthHubScreen.tsx](src/components/HealthHubScreen.tsx) | Add prop `onOpenBodySystems: () => void`. In `handleRowPress` add `else if (row.id === 'bodySystems') { onOpenBodySystems(); }` before the modal fallback. |
| [src/components/MainTabNavigator.tsx](src/components/MainTabNavigator.tsx) | Extend `HealthStack` union with `'bodySystems'`. Add render branch for `<BodySystemsScreen onBack={…} tabBarHeight={…} />`. Pass `onOpenBodySystems={() => setHealthStack('bodySystems')}` into `HealthHubScreen`. |

Everything else is new code — no shared component surgery beyond the two wiring edits above.

## Explicitly NOT in M0 (expansion points)

- **Trends charts** — needs a chart lib and design. `GET /metrics/system/:id/trends` stays unused.
- **Imaging studies rich view** — list shows count + dates only. No thumbnails, no per-study drill-in.
- **Symptom → wizard edit deep-link** — ideal, but reusing `SymptomsScreen`'s wizard from inside the Body Systems stack means hoisting wizard state to `MainTabNavigator` or introducing cross-stack navigation. Defer: in M0 symptom rows are read-only, with a "Manage symptoms" CTA that switches to the Symptoms screen.
- **Per-system refresh control** on the detail screen — the list has pull-to-refresh; the detail has an explicit retry in the error state. Adding RefreshControl on the detail scroll view is easy but not required for M0.
- **Web-to-mobile realtime sync** — state lives on the server; no websocket layer.

## Error and edge-case handling

- **401 on any call:** standard "sign in to see your data" banner; no crash.
- **Detail fetch 500 but symptoms 200** (or vice versa): render whichever came back + inline "Couldn't load {the other}. Retry" in just that section.
- **Additional-insights POST timeout:** show inline error scoped to the Additional Insights card; the rest of the detail view keeps working. Preserve any previously rendered `additional_insights` content if a regenerate fails (don't blank it out — mirror the cache-preservation decision from Functional Health summary regenerate).
- **Color drift:** `colorToStatus()` accepts any string and defaults unknown values to `'Attention'` — future server additions won't crash the UI.
- **Color mismatch between cached list and fresh detail:** the list's `color` is passed through the `ScreenView` payload so the header StatusChip renders immediately. Once the detail fetch resolves, the detail's `color` replaces it (the detail fetch is authoritative since it was computed seconds ago, not whenever the list was last refreshed).
- **Stale list after deleting a symptom in the Symptoms tab:** out of scope; user can pull-to-refresh. Don't wire a cross-tab invalidation in M0.

## Verification

Run on iOS simulator / device with Metro, signed in, with at least one system that has both lab data and logged symptoms.

- [ ] Health Hub → "Body Systems" → list pushes over the Hub (no unlock modal).
- [ ] Back chevron returns to Hub. Home tab still switches correctly.
- [ ] Other placeholder rows (profile, labResults) still open the unlock modal.
- [ ] **List:** all 13 systems render in server order; each row shows the system name + a `StatusChip` + up to 2 bulleted symptom names. Systems with `symptoms_count > 2` show "+N more" as the third line. Gray-colored systems are dimmed.
- [ ] Pull-to-refresh re-runs GET `/dashboard` and updates counts/symptoms.
- [ ] **Detail — happy path (a system with data, insights, and symptoms):**
  - Tap a row → detail scrolls in; header shows the name + description + status chip.
  - AI Summary card renders.
  - Related Symptoms card renders with `N` rows and a server insight line if present.
  - Key Metrics card renders with MicroRangeBars for values whose `reference_range` parses.
  - Non-Key Metrics is collapsed by default; expanding shows rows.
  - Custom Metrics section only appears when there are custom metrics.
  - Additional Insights card with "Generate" button present.
- [ ] **Detail — generate additional insights:** tap Generate → inline spinner. The POST returns `{ message }` only; the UI must trigger a background detail refetch and only then render the populated card. Verify via network inspector that the refetch fires. Regenerating replaces content; on forced server error (e.g., airplane mode mid-tap) the inline error shows, previous content preserved.
- [ ] **Additional insights "already exists" path:** for a system that already has `additionalInsights` but the card somehow didn't render it (simulate by tapping Generate anyway) → POST returns "Already exists, reload to see" → UI still triggers the refetch → card populates. No error shown.
- [ ] **Additional insights 400 "no metrics":** for a gray system the button is disabled with helper text. Force-enable and tap in a dev build → inline "Add lab results before generating insights" message, no crash.
- [ ] **Detail — no data:** a system with `color === 'gray'` and empty arrays renders the header, an empty-state "No data yet" block, and a disabled Additional Insights generate button with helper text.
- [ ] **Error handling:** kill Metro, tap a row → error banner + Try Again in the detail view; tap Try Again with network restored → recovers without losing scroll position.
- [ ] **Android hardware back:** detail → list → Hub → Home. Each press pops one level.
- [ ] **Web parity smoke test:** pick a system; confirm the mobile detail shows the same `name`, `description`, key metrics names/values, and related symptoms as the web `/profile` body-systems modal for that system.

## Open follow-ups (deferred)

- Per-system trends chart (M1).
- Imaging study drill-in (thumbnails, key measurements, findings text).
- Tap symptom row → jump into `SymptomsScreen` wizard in edit mode (needs cross-stack nav).
- Haptic feedback on Generate success.
- Shared `HealthSystemsService` cache so navigating back from detail doesn't re-fetch the list.
- Optimistic UI on regenerate-insights (swap content before the POST resolves).
- Accessibility pass: announce StatusChip labels; make bullets readable with VoiceOver.
- Dark/light theming of tile colors once the app supports light mode.
