# Lab Results — Mobile Upload & Review Flow

## In plain English (before you read the rest)

**What this plan builds.** Today, the Health tab's "Lab Results" row on mobile is a placeholder — tapping it opens a locked/unlock modal. This plan replaces that with a real feature so users can upload their lab PDFs (or photos of results) directly from their phone and see the results turned into trackable biomarkers, just like on web.

**What the user will do:**
1. Tap **Lab Results** on the Health tab → lands on a Summary screen showing their biomarker state (green/yellow/red bar) and a list of past uploads.
2. Tap **Upload Test** → picks a PDF or photo, names it ("Quest CBC April"), picks the test date, hits Save.
3. The app uploads the file in the background, polls the server while it's being processed, and shows "Processing…" on the row. When done, the biomarker bar updates automatically.
4. If the server's AI couldn't confidently match some extracted metrics to known biomarkers, a **"N metrics need review"** banner appears. Tap it → Review screen lets the user Approve / Reject / Skip each ambiguous metric, or pick a different canonical name from a catalog.

**What this plan does NOT build (deliberately):** no time-of-collection field, no DICOM/imaging, no offline queue, no push notifications, no background upload while app is closed, no search/filter on the Review screen. Those are all deferred to later milestones.

**How it connects to web.** Mobile doesn't build a separate backend. It hits the **same Express + JWT APIs the web app already uses** (`POST /api/uploads`, `GET /api/uploads/:id`, `GET /api/metric-suggestions/pending`, etc.). Whatever you upload on mobile shows up on web, and vice versa.

**What the web team needs to do.** Three small backend changes, split into three tiers by urgency: (Tier 1, launch-blocker) bump file size limit 10→25 MB + honor the `upload_type` field. (Tier 2, before closed-beta ends) accept a `test_date` field. (Tier 3, before public launch) add a `lab_test_name` column. Each tier has a client-side fallback so mobile development isn't blocked on the full bundle. Details in §7.

**Why it's organized this way.** The three screens (Summary, Upload, Review) are thin mobile views over the existing web APIs — same pattern we used for Daily Plan and Top Risks. The plan is long because labs have a lot of moving parts (file picker edge cases, HEIC transcoding, polling lifecycle, AI suggestion review) — but the code split is small and follows the patterns already in the codebase.

---

## 0. Discrepancies from the spec (read first)

I scanned the web repo at `/Users/adil/Documents/Majestic/majestic-web-app-claude-apr2026` to verify the claims in your brief. Several don't match the code. None of these block the feature, but they change which endpoint we use and force two small server-side adjustments (or workarounds).

| # | Claim in your spec | What the code actually does | Impact |
|---|---|---|---|
| A | `/api/ingestFile` "queues the job; returns an upload ID for polling" | `/api/ingestFile` is **synchronous**. Runs the whole extraction inline, returns only `{success, status, dataType, metricsCount, message}` — **no `uploadId`, no polling possible**. ([routes/ingestFile.js:41-95](../../majestic-web-app-claude-apr2026/routes/ingestFile.js), ingestionService.js line 20 onward) | If we use `/api/ingestFile`, there is nothing to poll. Request blocks for 15–90s. Bad for mobile + fat PDFs on cellular. |
| B | "Web uses /api/ingestFile; mobile should too for parity" | That's partially true (ingestFile is the unified pipeline on web), but the **polling / retry / list endpoints all key off `uploads.id`**, which is only returned by `/api/uploads` (the multi-file path). ([routes/uploads.js:62,149,191,233](../../majestic-web-app-claude-apr2026/routes/uploads.js)) | For the described UX (upload → navigate away → poll → show "processing"), we need `POST /api/uploads` (async, queued, returns `id`). `/api/ingestFile` can't support it. |
| C | `/api/ingestFile` field name `file`, 50 MB | Confirmed: `file`, 50 MB, mimetypes JPEG/PNG/PDF/DICOM. ([routes/ingestFile.js:23,27-31,42](../../majestic-web-app-claude-apr2026/routes/ingestFile.js)) | — |
| D | `/api/uploads` — field name `file` | Actually field name is **`files`** (plural, array), accepts **up to 5** files, **10 MB** each, mimetypes JPEG/PNG/GIF/WebP/PDF. ([routes/uploads.js:62,13,17-20](../../majestic-web-app-claude-apr2026/routes/uploads.js)) | **M0 bumps to 25 MB** to cover fat lab PDFs (multi-panel Quest/LabCorp reports occasionally exceed 10 MB). |
| E | "Accepts `upload_type` body field, set it to `'mobile'`" | `upload_type` is **hardcoded server-side** to `'manual'` on both endpoints. Client-sent value is ignored. ([routes/uploads.js:88](../../majestic-web-app-claude-apr2026/routes/uploads.js), [routes/ingestFile.js — via ingestionService.js:167](../../majestic-web-app-claude-apr2026)) | Two options: (1) tiny server change to accept `req.body.upload_type` and write it through; (2) ship v1 without `'mobile'` tag — uploads look identical to web. |
| F | Per-metric status `'auto_saved'` vs `'pending_review'` in `/api/uploads/:id` | **Not there.** `GET /api/uploads/:id` returns `metrics` list without per-metric status. Pending-review metrics live in a **separate table `pending_metric_suggestions`**, surfaced at `GET /api/metric-suggestions/pending`. ([routes/metricSuggestions.js:12-30](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js)) | Mobile needs to make **two calls** after upload completes: (a) `GET /api/uploads/:id` for the auto-saved metrics, (b) `GET /api/metric-suggestions/pending` for the review queue. Review actions use `POST /api/metric-suggestions/:id/review` with `{approved_mappings, rejected_metrics}`. |
| G | DICOM → systemId=5 (Musculoskeletal) | DICOM files actually land as `failedExtraction` with `linkedSystemId = null` ([services/ingestionService.js:299](../../majestic-web-app-claude-apr2026/services/ingestionService.js)). | **Out of scope for M0.** DICOM/imaging uploads deferred to a later imaging-studies milestone (see §10). M0 accepts PDF + JPEG/PNG/WebP/GIF only. |
| H | `lab_test_name`, `collected_at` fields accepted | `/api/ingestFile` accepts `testDate` (string) only. Neither endpoint accepts `lab_test_name`. ([routes/ingestFile.js:45](../../majestic-web-app-claude-apr2026/routes/ingestFile.js)) | **M0 adds `lab_test_name` as a real column on `uploads`** — not a filename prepend. Filename-prepend pollutes storage, is hard to reverse, and looks messy in the uploads list. Since we already need one small server PR for `testDate` + `upload_type`, bundle `lab_test_name` in the same PR. `collected_at` (date+time) is dropped for M0 — see §3. |
| I | POST rate limit | `/api/uploads` is rate-limited to **5 uploads/hour/user** in-memory. `/api/ingestFile` is **not rate-limited**. ([routes/uploads.js:31-59](../../majestic-web-app-claude-apr2026/routes/uploads.js)) | Mobile should surface the 429 gracefully ("you've uploaded 5 labs in the last hour; try again later"). |
| J | Canonical Privacy/Terms/Medical Disclaimer copy on web | **Not found in the web repo.** No shared constants file. The copy you pasted is new — it needs to live in the mobile bundle. | Add the three disclaimer blocks as a constants TS file in mobile. |

### Decisions (locked)

| Decision | Chosen | Rationale |
|---|---|---|
| **Upload endpoint** | `/api/uploads` (async, queued, polling + retry) | Matches the described UX (navigate away, poll, retry). Sync `/api/ingestFile` blocks 15–90s. |
| **File size limit** | **25 MB** (server bump from 10 MB) | Covers fat lab PDFs (multi-panel Quest/LabCorp occasionally exceed 10 MB). Lower than `/api/ingestFile`'s 50 MB because DICOM is out of scope; no need to carry the imaging headroom. |
| **DICOM / imaging uploads** | **Out of scope** (deferred) | Deferred to a later imaging-studies milestone — server has no DICOM extraction path, and the schema likely needs a separate `imaging_studies` table. M0 accepts PDF + JPEG/PNG/WebP/GIF only. |
| **`upload_type='mobile'`** | Server PR — **Tier 1** (honor `req.body.upload_type`) | 1-line change. Ships in the launch-blocker tier alongside the 25 MB bump — needed for mobile-vs-web telemetry from day one. |
| **`lab_test_name`** | Server column — **Tier 3** (before GA) | Column ships before GA, not indefinitely deferred. During closed beta only, mobile falls back to filename-prepend (`${userLabel}__${filename}`) if Tier 3 slips behind Tier 1/2. Filename prepend is a beta-only workaround — pollutes storage, hard to reverse — and is not acceptable for GA. See §7 Tier 3 for the fallback contract. |
| **Time-collected** | **Dropped** from M0 form | Server only stores `testDate`; collecting time is fake precision with nowhere to go. Add later when backend supports a real `collected_at` datetime. |
| **Summary bar classification (green/yellow/red)** | **In M0** | Client-side classification using `GET /api/metrics?key_metrics_only=true` + module-cached `GET /api/metrics/reference`. Metrics without a catalog match fall into an `Unclassified` bucket (not rendered as a segment, but surfaced as a small "+K unclassified" footnote) so coverage gaps are visible without hiding data. |
| **Screen C review flow** | **Trimmed M0 scope** | Per-row approve / reject / skip, mapping modal (choose canonical target), per-group submit, all-groups submit, partial-failure retry. **No** inline rename, **no** search, **no** system-filter chips, **no** per-card batch actions — those move to M1. See §3 Screen C. |

---

## 1. Feature summary

Replace the current `labResults` placeholder row on the Health hub ([src/components/HealthHubScreen.tsx:92](../src/components/HealthHubScreen.tsx)) with a real three-screen feature:

- **Screen A — Lab Results Summary.** In our dark aesthetic: latest completed upload (name + date + biomarker count), three-segment green/yellow/red **Optimal / Moderate / Attention** bar (client-classified via `/api/metrics` + `/api/metrics/reference`), Contributing Tests list, Pending Review banner, Upload Test CTA.
- **Screen B — Add Lab Test Details.** `lab_test_name` input, `testDate` picker, file picker, Save. **No time picker.** Disclaimers below. Save = kick off upload.
- **Screen C — Metric Suggestions Review.** Trimmed M0 scope: per-upload suggestion groups with per-row approve/reject/skip, tap-to-expand mapping picker sourced from `/api/metrics/reference`, per-group and all-groups submit with partial-failure retry. No inline rename, no cross-group search, no system filter, no batch actions — all M1. Detailed in §3 Screen C.

All three rendered by `MainTabNavigator` via new `healthStack` values (`labResults`, `labUpload`, `labReview`).

---

## 2. How the web feature works (verified)

- **Sign in** → user has JWT in `@majestic_web_token` (same token as `/api/dashboard/*` and `/api/mobile/signals`). ([src/services/WebSyncService.ts:29,84](../src/services/WebSyncService.ts))
- **Upload** → `POST /api/uploads` (multipart; field `files`, up to 5, 10 MB each). Server inserts a row in `uploads` with `processing_status='pending'`, enqueues Bull job, returns `{ success: true, uploads: [{ id, filename, status, processing_result }], message }` **immediately**. ([routes/uploads.js:62-129](../../majestic-web-app-claude-apr2026/routes/uploads.js)) **Note:** response field is `uploads` (not `results`) and each item's key is `id` (not `uploadId`) — the dev notes had both of these wrong.
- **Queue worker** updates `processing_status` through `pending → processing → completed/failed`. Writes extracted metrics into `metrics` table. Low-confidence rows go into `pending_metric_suggestions`. ([services/queue.js:59-120](../../majestic-web-app-claude-apr2026/services/queue.js))
- **Poll** → `GET /api/uploads/:id`: returns `{upload: {id, filename, processing_status, metrics: [...], ...}}`. ([routes/uploads.js:191-221](../../majestic-web-app-claude-apr2026/routes/uploads.js))
- **Pending review** → `GET /api/metric-suggestions/pending` returns `{pending_suggestions: [{id, unmatched_metrics, ai_suggestions, upload_id, ...}]}`. Approve/reject via `POST /api/metric-suggestions/:id/review` with body `{approved_mappings, rejected_metrics}`. ([routes/metricSuggestions.js:12-122](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js))
- **Retry** → `POST /api/uploads/:id/retry` (only when current status is `failed`). ([routes/uploads.js:233-278](../../majestic-web-app-claude-apr2026/routes/uploads.js))
- **List** → `GET /api/uploads?page=1&limit=20` paginated. ([routes/uploads.js:149-179](../../majestic-web-app-claude-apr2026/routes/uploads.js))

### Auth

`authMiddleware` is shared across all routes ([middleware/auth.js:20-109](../../majestic-web-app-claude-apr2026/middleware/auth.js)). 401 errors come in **four** distinguishable flavors (the developer notes said two — actually four):

| 401 error code | Source | Meaning | Mobile behavior |
|---|---|---|---|
| `unauthorized` | auth.js:33, 98 | No token / generic fallthrough | Force re-login; generic message. |
| `token_invalidated` | auth.js:58 | Password changed — token rotated in `invalidated_tokens` table | Force re-login; message "Signed out because your password changed." |
| `token_expired` | auth.js:88 | JWT `exp` passed | Force re-login; message "Please sign in again." |
| `invalid_signature` | auth.js:93 | Token payload tampered / server secret rotated | Force re-login; generic message. |

Mobile's `authedFetch` / `authedMultipart` should branch on these four codes to produce the right copy (and to avoid signing the user out on a transient `invalid_signature` blip — we want to clear `@majestic_web_token` before prompting re-login for all four).

### Status vocabulary — three layers, don't conflate them

This bit the developer notes and is worth spelling out. There are **three distinct `status` fields** (POST response per-file, DB column, suggestion row) with different value sets — do not conflate them:

| Field | Where it appears | Possible values | When to read it |
|---|---|---|---|
| `uploads[].status` (POST response, per-file) | `POST /api/uploads` response body | `'processed' \| 'queued' \| 'error'` | **Only at the synchronous end of the POST.** `'processed'` means the sync pre-check succeeded and the job is on the queue; `'error'` means the file was rejected before reaching the queue (e.g., unsupported type). **Do not use this to drive the polling loop.** |
| `uploads.processing_status` (DB column) | `GET /api/uploads/:id` → `upload.processing_status`, and `GET /api/uploads` list rows | `'pending' \| 'processing' \| 'completed' \| 'failed'` | **This is the one the mobile poll reads.** Terminal states: `completed`, `failed`. |
| `pending_metric_suggestions.status` | `GET /api/metric-suggestions/pending` rows | `'pending' \| 'processed'` | Review banner / Screen C. |

The dev-notes claim "status in POST response is `queued`/`processing`/`completed`/`failed`" was wrong — those are the DB column values, not the POST response.

### Additional endpoints verified

All three were called out in the developer notes — all three exist:

| Endpoint | Source | Response shape | Mobile use |
|---|---|---|---|
| `GET /api/metric-suggestions/stats` | [routes/metricSuggestions.js:152-177](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js) | `{ success, stats: { total_pending, processed, recent } }` | Cheap count for the Screen A review-banner badge — no need to fetch the full `/pending` list just to show "N metrics need review". |
| `GET /api/metrics` | [routes/metrics.js:11-72](../../majestic-web-app-claude-apr2026/routes/metrics.js) | `{ metrics: [...], count }` with filter params `system_id`, `metric_name`, `start_date`, `end_date`, `key_metrics_only` | Per-biomarker time series for the History / drill-in view. |
| `GET /api/metrics/reference` | [routes/metrics.js:588-601](../../majestic-web-app-claude-apr2026/routes/metrics.js) | Full catalog of canonical metric names + reference ranges (from `shared/metricsCatalog`) | **Client-side Optimal / Moderate / Attention classification for the Labs Summary bar** — no need for a separate `/api/metrics/current` endpoint. Fetch once, cache, compare each user metric to the range. |
| `GET /api/dashboard/stats` | [routes/dashboard.js:650](../../majestic-web-app-claude-apr2026/routes/dashboard.js) | (varies — biomarker counts + system rollups) | Optional fallback for the summary bar if we don't want to classify client-side. Verify exact shape before leaning on it. |

---

## 3. Screen-by-screen (mobile)

### Screen A — LabResultsSummaryScreen

**Entry:** tap `labResults` row on Health hub → `setHealthStack('labResults')`.

**Header:** standard back chevron + centered title "Advanced Labs" (or "Lab Results" — match our tab copy, not WHOOP's).

**Body sections (scrollable):**

1. **Labs Summary card.** Two visually separate regions, **rendered independently**:
   - **Region 1 renders** iff `/api/metrics?key_metrics_only=true` returns ≥1 row.
   - **Region 2 renders** iff a completed upload is found within the first 2 pages of `/api/uploads` (see Two-page lookup below).
   - If neither renders, the whole card is hidden (fall through to empty states below).
   - If only one renders, show that region alone — no divider, no placeholder.

   Keep the scope distinction explicit in copy — these are different datasets and have tripped reviewers before.

   **Region 1 — Cumulative biomarker state** (top of card):
   - Headline: **"Your biomarker library"**.
   - Subline: **"N key biomarkers tracked"** (N = total row count from `/api/metrics?key_metrics_only=true`). The `key_metrics_only=true` flag intentionally filters to the curated key-metric set — users benefit from seeing the 20–40 biomarkers that matter, not every random number in a panel. Copy must say "key biomarkers" (not "biomarkers") so the subline matches the filtered data source. If a future decision drops the filter to show all metrics, update the subline in lockstep.
   - **Three-segment bar** (green / yellow / red) with counts under each: `Optimal / Moderate / Attention`. Rendered by `BiomarkerSummaryBar.tsx`.
   - Footnote line "+K unclassified" when user metrics don't match any catalog entry (coverage gaps visible, not hidden). Invariant: `N = optimal + moderate + attention + unclassified`.
   - Optional "K need attention" subtitle when red count > 0.
   - **Scope is always cumulative** — covers every completed upload the user has. Never filtered to a single upload.

   **Region 2 — Latest upload pointer** (bottom of card, separated by a thin divider when Region 1 also renders):
   - Label (small caps, muted): **"LATEST UPLOAD"**.
   - Line 1: `lab_test_name` if set, else `filename`. Pre-PR rows (uploaded before the server column landed) have null `lab_test_name` — they fall back to filename cleanly.
   - Line 2 (muted): `testDate` if set, else the upload's `created_at` formatted — e.g., "Apr 4, 2025". testDate is only populated on rows created via the new M0 form; older rows have null.
   - Tap on **Region 2 only** → `UploadDetailSheet` for that specific upload. The sheet's per-upload metric data comes from `GET /api/uploads/:id → upload.metrics[]` (not `/api/metrics`, which has no `upload_id` filter). Per-metric classification is computed client-side using the same `useBiomarkerClassification` helper + `/api/metrics/reference` catalog.
   - Tapping on Region 1 does nothing — it's a summary, not a link. Pressing the bar chip does nothing in M0 (future: drill into the Optimal/Moderate/Attention sub-lists).

   Rows in the Contributing Tests card below open the same `UploadDetailSheet` for their own upload.

   - **Data sources (verified):**
     - Region 1: `GET /api/metrics?key_metrics_only=true` ([routes/metrics.js:11](../../majestic-web-app-claude-apr2026/routes/metrics.js)) + `GET /api/metrics/reference` ([routes/metrics.js:588](../../majestic-web-app-claude-apr2026/routes/metrics.js)) → module-cached canonical catalog with reference ranges, via `useMetricsReference` (static per deploy).
     - Region 2: most recent row from `GET /api/uploads?page=1&limit=20` ([routes/uploads.js:149-179](../../majestic-web-app-claude-apr2026/routes/uploads.js)) **filtered client-side** to `processing_status === 'completed'` — the list endpoint does not accept a status query param.
       - **Two-page lookup (Change 4):** if page 1 has no completed row, fetch `page=2&limit=20` once before falling back. Covers the common case where a user queues ~25 retries in a day and all completed labs sit on page 2. If page 2 is also empty of completed rows, Region 2 is hidden (card shows Region 1 only). Never fetch beyond page 2 from the summary path — deeper history is the (follow-up) History screen's job.
2. **Contributing Tests card.**
   - Title row: "CONTRIBUTING TESTS" on the left, "HISTORY →" link on the right.
   - Rows: one per upload in any terminal-or-active state (`completed`, `failed`, `pending`, `processing`) from the first page of `/api/uploads`, showing `lab_test_name` (falls back to `filename` when null — older pre-PR rows won't have it), `testDate`, status chip, chevron. Tap → `UploadDetailSheet`. Minimum viable history in M0; a dedicated History screen is a follow-up.
     - **Status chip copy:** `completed` → no chip; `pending`/`processing` → "Processing…" (animated dot); `failed` → red "Failed — tap to retry".
     - **Retry affordance:** the `failed` row's tap → opens `UploadDetailSheet` which surfaces `processing_error` + a Retry button (`POST /api/uploads/:id/retry`). Without this, failed uploads would be invisible in the UI and retry would be unreachable.
   - Data source: `GET /api/uploads?page=1&limit=20`. No status filter — show everything so users can see in-flight and failed work, not just completed. Cache the response at service level with SWR.
3. **"Have other tests?" card.**
   - Copy: "Add more tests to track your biomarker progress over time."
   - Primary CTA: **Upload Test** → `setHealthStack('labUpload')`.
4. **Pending review banner** (above everything, only if count > 0).
   - Data source: `GET /api/metric-suggestions/stats` → `stats.total_pending` ([routes/metricSuggestions.js:152](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js)). Cheaper than fetching the full `/pending` list just to show a count.
   - Copy: "N metrics need review" + CTA "Review" → `setHealthStack('labReview')`. On tap, Screen C fetches the full list via `GET /api/metric-suggestions/pending`.

**Empty states (three distinct cases):**
- **No uploads yet** (list returns zero rows): hide the summary + contributing cards. Show only:
  - Headline: "Track your lab biomarkers."
  - Subcopy: "Upload your lab PDF to see trends over time."
  - CTA: **Upload your first test** → `setHealthStack('labUpload')`.
- **Uploads exist, but `/api/metrics` returns zero rows** (e.g., every upload is still `pending`/`failed` or returned 0 metrics): Region 1 does not render (nothing to classify). Region 2 may still render if a completed upload exists; otherwise the whole card hides. Contributing Tests card renders with in-flight/failed rows so users can see what they uploaded. A small italic hint **above** the Contributing Tests card (not inside it): "Biomarker summary will appear once a lab is processed." — placed above so the hint is about the missing summary, not a property of the tests list.
- **Uploads exist and `/api/metrics` has rows, but zero completed uploads in pages 1–2** (rare — would require 40+ non-completed rows queued ahead): keep the Region 1 cumulative bar (it's scoped to metrics, not uploads), hide Region 2.

**Pending review banner — fallback when `/stats` fails:**
- If `GET /api/metric-suggestions/stats` fails (5xx / network), fall back to firing `GET /api/metric-suggestions/pending` once and counting the array length. The banner is low-urgency; if both fail, suppress the banner entirely rather than render a broken count. The Review CTA on Screen C still works — users who hit it directly from a deep link just see the full list.

**Pull-to-refresh:** re-runs `GET /api/uploads` and any suggestion poll.

**No W badge.** Confirmed — we're not porting that.

**Loading / error states:** match `DailyPlanScreen.tsx` patterns (ActivityIndicator + retry button). ([src/components/DailyPlanScreen.tsx:82-99](../src/components/DailyPlanScreen.tsx))

---

### Screen B — LabUploadScreen

**Entry:** tap Upload Test on Screen A.

**Header:** close X (top-left) + centered title "Upload Lab Results". **No BETA pill** (dropped per user decision — we ship as GA).

**Body:**
- Small illustration / icon (match the reference's clipboard icon, but in our dark tokens — use a single emoji 📋 for v1, not a custom asset).
- Heading: "Add lab test details"
- Subcopy: "Enter your test details so Majestic can interpret your lab results correctly."

**Form fields:**

1. **Lab test name** (`TextInput`, required, 2–120 chars).
   - Free-text. No dropdown in v1 (expansion point for later: use server-side panel catalog).
2. **Date collected** (`DateField`, required).
   - Reuse the new `DateField.tsx` built during health-profile. Max date = today. Min date = 5 years ago.
3. **File** (picker).
   - "Choose file" row → opens action sheet: `Take photo / Choose photo / Choose document`.
   - Photo: `react-native-image-picker` `launchCamera` / `launchImageLibrary` with `mediaType: 'photo'`.
     - **iOS HEIC handling (real):** the picker does **not** auto-transcode HEIC. iOS 11+ captures HEIC by default and the server rejects `image/heic`. Force JPEG via `launchCamera({ mediaType: 'photo', cameraType: 'back', presentationStyle: 'fullScreen' })` combined with **setting the camera's HEIF capture off**: use the `photoQuality` option and post-pick **verify the returned URI's mime**. If the picked asset reports `image/heic` or a filename ending `.heic`/`.heif`, transcode via `react-native-image-resizer` (add to dependencies — not currently installed) to JPEG before upload. Without this, every iPhone camera upload fails at the server mimetype check.
   - Document: `react-native-document-picker` with platform-specific `type` arrays:
     - iOS: `type: [types.pdf, types.images]`.
     - Android: `type: [types.pdf, types.images]`.
   - After selection, show filename + size + "Change" link.
   - **Every picker result flows through a single `prepareUploadFile(raw)` pipeline** (see §5 → `src/services/labs/fileUpload.ts`). That module owns, in order: field-name unification, mime normalization, HEIC transcode, EXIF strip, size check. `FilePickerButton` calls it once on selection and stores the normalized result; `authedMultipart` reads that normalized shape and never re-derives anything. This keeps file-prep from leaking across Screen B, the retry path, and the HEIC code path.
   - Pipeline steps (what the module does, in order):
     1. **Field-name unification.** `react-native-document-picker` returns `size`; `react-native-image-picker` returns `fileSize`. Normalize both to `sizeBytes`.
     2. **Mime normalization.** Lowercase the mime string before any comparison. Android SAF can return `image/JPEG` with varied casing; lowercasing prevents spurious rejection.
     3. **HEIC transcode.** If lowered mime is `image/heic` / `image/heif` OR filename ends `.heic` / `.heif`, route through `react-native-image-resizer` to produce a JPEG. Replace `uri`, `mime`, `name`, and `sizeBytes` with the transcoded values before continuing.
     4. **EXIF strip.** For any `image/*` input, strip EXIF metadata during/after resize so GPS + device IDs don't leak server-side. (Lab photos routinely carry location.)
     5. **Size check (last).** Reject `sizeBytes > 25 * 1024 * 1024` with "File too large — max 25 MB" (matches post-PR server limit). Runs last so HEIC inputs are compared on their post-transcode size, not their original HEIC size.
     6. **Mime accept list.** `application/pdf`, `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif`. Reject others with "Unsupported file type."
4. **Save button** — full-width pill, disabled until name (≥2 chars), date, and file are all present.

**No time picker in M0.** Backend stores `testDate` only; collecting time is fake precision. Revisit when server adds a real `collected_at` datetime column.

**Disclaimer blocks** (below the form, always visible; not gated by scroll):

```
Your Privacy
Your health data is encrypted and stored securely using industry-standard safeguards. We handle your information with strict confidentiality.
By using Majestic Labs, you agree to our Privacy Policy and Terms of Use.

Important Information
Majestic is not a laboratory or healthcare provider.
Lab results and insights are based on data you provide and automated analysis. While we strive for accuracy, information may be incomplete, delayed, or incorrect.
Some insights are generated using artificial intelligence and should be treated as guidance, not facts. You are responsible for verifying any information before acting on it.

Medical Disclaimer
Majestic provides educational health insights only.
It does not provide medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional before making decisions about your health.
```

Stored verbatim in `src/content/labDisclaimers.ts` as three constants. The "Privacy Policy" and "Terms of Use" words are styled as links but **no-op in v1** (we don't have hosted pages yet) — log a follow-up.

**On Save tap:**

1. Validate.
2. Construct `FormData` with all body fields in `snake_case` (server PR aligns new fields to the existing `upload_type` / `processing_status` convention; client is the only caller so a consistent style is worth locking):
   ```ts
   const fd = new FormData();
   // Use the PreparedFile fields (post-transcode). After HEIC→JPEG, the pre-pick
   // filename/mime pair is inconsistent (e.g. `foo.heic` + `image/jpeg`) and will
   // confuse the server's mime-filter and storage keys. Always pull name/mime
   // from the same PreparedFile record the transcode step produced.
   fd.append('files', { uri: prepared.uri, name: prepared.name, type: prepared.mime });
   fd.append('lab_test_name', labTestName);
   fd.append('test_date', isoDateFromPicker);  // YYYY-MM-DD
   fd.append('upload_type', 'mobile');
   ```
   All three body fields require the M0 server PR — see §7. The server PR should accept `test_date` (snake_case) on `/api/uploads` for consistency; `/api/ingestFile` keeps its pre-existing `testDate` parameter. Filename is sent as-is (the PreparedFile name), no prepending.
3. Fire `POST /api/uploads` via a new `authedMultipart()` helper (see §5 — `authedFetch` forces `Content-Type: application/json` and would break multipart).
4. On 2xx: **defensive check** `response.success === true && Array.isArray(response.uploads) && response.uploads.length > 0`. If the array is empty or the field is missing, treat as a hard error, show banner "Upload didn't complete — please try again", keep the form state. Otherwise capture `uploadId = response.uploads[0].id` (note: the response shape is `{ success, uploads: [{ id, filename, status, processing_result }], message }` — **not** `{ results: [{ uploadId }] }`). Navigate back to Screen A. Persist `uploadId` into `AsyncStorage` under the **singular** key `@majestic_pending_upload` (scalar, not an array — §4 concurrency rule means only one at a time) so a background/kill doesn't lose the poll target.
   - If `uploads[0].status === 'error'` (sync rejection), surface `processing_result.error` inline, clear the persisted key, and abort the poll. If `'queued'` or `'processed'`, start the poll against `uploads.processing_status`.
5. Trigger status poll (see §4).

**In-flight UX:**
- Show a local upload-progress bar (bytes sent / total). Requires XMLHttpRequest, not fetch — **call out as a small helper we need to write** because nothing else in the app streams uploads today.
- On upload complete but before processing complete, switch copy to "Processing your lab…" with a spinner inside the Lab Results Summary → Contributing Tests row for this file. Matches the described UX ("explicit processing state is the biggest UX win over web").

**Error states (inside the form):**
- 401 `token_invalidated` / `token_expired` / other 401: show banner, force back to ProfileScreen web sign-in.
- 413 too-large: shouldn't hit because client rejects first; surface generic error if it does.
- 429 rate limit: banner "You've uploaded 5 labs in the last hour. Try again later." — read `Retry-After` if present.
- 5xx: banner "Upload failed. Tap to retry." (client retains the file URI so retry doesn't re-pick).
- Network offline at submit: disable Save; show "You're offline. Try again when connected." (No offline queue in M0; added to follow-ups.)
- **Stale retained URI on retry.** iOS document-picker URIs point into a sandboxed temp location that can be reaped when the app backgrounds or the OS cleans cache. Before fetching bytes for a retry, `stat` the URI; if it's gone, clear the retained file state and prompt "Your selected file is no longer available — pick it again." Don't attempt to upload a zero-byte body. Android content-URIs via SAF are more stable but can revoke on permission change — same check applies.

---

### Screen C — LabReviewScreen (trimmed M0 scope)

**M0 scope (explicit):** approve / reject / skip on each row, mapping modal to choose canonical target, per-group submit, all-groups submit, partial-failure retry. **Dropped to M1:** cross-group search, system-filter chips, per-card batch actions (Select all / Reject all / Clear). See §10.

**Entry:** tap "Review" on the Lab Results Summary pending-review banner.

**Header:** back chevron → Screen A; centered title "Review Metrics"; right-side count pill "N pending". No search row, no filter chip bar in M0.

**Data on mount:**
- `GET /api/metric-suggestions/pending` → `{pending_suggestions: [{id, upload_id, unmatched_metrics, ai_suggestions, ...}]}`.
- `GET /api/metrics/reference` (module-cached) for the canonical metric catalog — used by the mapping modal.
- Cached uploads list (from Screen A) used to resolve `upload_id` → filename for card headers.

**Dev fixture (unblocks Screen C before the §7 server PR lands):**
- Check in `src/content/__fixtures__/pendingSuggestions.fixture.ts` containing a representative `{pending_suggestions: [...]}` payload: ≥2 groups, each group with a mix of rows that have AI suggestions and rows that don't, at least one `ai_suggestions` serialized as a string (to exercise the defensive parse) and at least one as a parsed object, and a mismatched-length case to exercise the name-based fallback. `LabResultsService.listPendingSuggestions()` gains a dev-only branch (`__DEV__ && process.env.LABS_FIXTURES === '1'` or a Metro env flag) that returns the fixture instead of hitting the network. Lets the row component + `MetricMappingModal` iterate in the simulator without needing a real server round-trip.
- **Validate against the live shape** once the web PR lands and we can hit `/api/metric-suggestions/pending` with real data. If the fixture drifts, update it — it's the closest thing to a Screen C contract test we'll have in M0.

**`ai_suggestions` column shape (locked with web team against [services/metricSuggestionService.js:36-107](../../majestic-web-app-claude-apr2026/services/metricSuggestionService.js)):**
- The column is a JSONB envelope: `{ suggestions: [ {...}, {...}, ... ] }` — **not** a flat array and **not** a string per metric. Written at `metricSuggestionService.js:103`, stored via `ingestionService.js:588`.
- **The column can also be `null`** — when every extracted metric matched the catalog exactly, the service skips the LLM call and `ai_suggestions` is stored as SQL NULL ([metricSuggestionService.js:169-172](../../majestic-web-app-claude-apr2026/services/metricSuggestionService.js)). Mobile normalizes null to `{ suggestions: [] }` on read. Don't let a null row crash the parser.
- **pg JSONB can surface as either a JSON string or a parsed object** in the API response (existing readers `auto-approve-pending.js:51`, `report-mappings.js:55`, `view_database.js:148` all defensively handle both). **Same ambiguity applies to the sibling `unmatched_metrics` column** — both must route through the same defensive parse:
  ```ts
  function parseJsonb<T>(v: unknown, fallback: T): T {
    if (v == null) return fallback;
    if (typeof v === 'string') { try { return JSON.parse(v) as T; } catch { return fallback; } }
    return v as T;
  }
  ```
  Call it on both `row.ai_suggestions` (fallback `{ suggestions: [] }`) and `row.unmatched_metrics` (fallback `[]`). Don't inline the ternary — the fallback behavior is load-bearing.
- **Per-item shape (locked — outer fields server-normalized, inner fields are not):**
  ```ts
  // src/types/labs.ts
  export interface AISuggestionMatch {
    // Inner fields are NOT server-normalized. The model usually returns them,
    // but a malformed item may omit keys. Reader must apply defensive defaults.
    standard_name: string;
    confidence: number;      // 0.0–1.0
    reason: string;
  }
  export interface AISuggestion {
    // Outer fields ARE server-normalized at metricSuggestionService.js:94-97:
    //   - suggested_matches guaranteed array
    //   - needs_clarification guaranteed boolean
    //   - original_name guaranteed string
    original_name: string;
    suggested_matches: AISuggestionMatch[];
    needs_clarification: boolean;
    clarification_note?: string;  // optional; present when the model flagged ambiguity
  }
  export interface AISuggestionsEnvelope {
    suggestions: AISuggestion[];
  }
  ```
  When materializing matches from the API response, apply per-match defaults:
  ```ts
  const safe = {
    standard_name: m?.standard_name ?? '',
    confidence: typeof m?.confidence === 'number' ? m.confidence : 0,
    reason: m?.reason ?? '',
  };
  ```
  An empty `standard_name` after defaulting is treated identically to an empty `suggested_matches[]` — no AI default, mapping modal required.
- **Canonical pick for "Approve without opening the modal":**
  1. If `suggested_matches.length === 0` OR `needs_clarification === true` OR the top pick's `standard_name` is empty → Approve is disabled; row requires the mapping modal.
  2. Otherwise: pick the match with **highest `confidence`**, tie-broken by lowest index. (The prompt asks for one match so the array is usually length 1; the sort guarantees correctness if the model returns multiple.) That match's `standard_name` becomes the default `approved_standard_name`.
- **Confidence UX thresholds** (mobile UX decision, not a server contract — define once in `src/types/labs.ts` as constants and reuse):
  ```ts
  export const CONFIDENCE_AUTO_APPROVE = 0.7;  // ≥ → row pre-checked as Approve with AI suggestion
  export const CONFIDENCE_SHOW_WARNING = 0.4;  // <  → show small warning icon on the row
  ```
  Behavior:
  - `confidence ≥ 0.7` → row defaults to **Approve** (user can still reject/skip); mapping target shows the AI pick with no warning.
  - `0.4 ≤ confidence < 0.7` → row defaults to **Skip**; mapping target shows the AI pick but user must tap Approve to accept.
  - `confidence < 0.4` → row defaults to **Skip**; mapping target shows the AI pick with a small ⚠ icon and helper text "Low confidence — please verify."
  - `needs_clarification === true` overrides all of the above to "no default" regardless of confidence.
- **Row-to-suggestion matching:** `unmatched_metrics[i]` corresponds to `ai_suggestions.suggestions[i]` by index (Promise.all at `metricSuggestionService.js:102` preserves order). **Defensive fallback:** if the arrays have different lengths OR `suggestions[i].original_name !== unmatched_metrics[i].name`, fall back to a name-based lookup: `suggestions.find(s => s.original_name === unmatched.name)`. If nothing matches, treat that row as "no AI suggestion." Field name is `original_name`, **not** `name`.
- **`clarification_note` display location:** when present, render as small italic helper text **inside `MetricMappingModal`, under the metric name at the top** — that's where the user is making the decision and the note explains why the model hesitated (e.g. "Could be either Vitamin D 25-OH or 1,25-OH; unit is ambiguous"). Do not render it on the collapsed row — too noisy. Skip entirely when absent.
- **No client-side catalog validation on submit.** The user-picked (or user-edited) `approved_standard_name` is sent to `POST /api/metric-suggestions/:id/review` as a free-form string; the server validates and normalizes it against the catalog. **Do not add a pre-submit check against `/api/metrics/reference`** — that's the server's job, and duplicating it client-side drifts the two validators over time. The mapping modal's use of `/api/metrics/reference` is for **catalog browsing only** (to help the user pick), not for gating submission.
- **Display guidance for `suggested_matches` with length > 1:** M0 shows only the top-confidence pick in the row; the mapping modal can optionally surface the full list as a "Top suggestions" section above the full catalog (nice-to-have — defer if it bloats the modal). Either way, the `reason` string from the top pick renders as muted helper text under the mapping target on the expanded row — users benefit from knowing why the model picked it.

**Body — one card per `pending_suggestion` group:**

- **Card header row:**
  - Left: upload's `lab_test_name` (or filename) + small timestamp.
  - Right: per-card count "K items". (No kebab menu in M0.)
- **Per-metric row** (one per entry in `unmatched_metrics`, which carries `{name, value, unit, category, reference_range}` per server):
  - **Row-collapsed state:**
    - Left: extracted `name` + `value` + `unit` ("HbA1c · 5.4 %"). Long-press = copy.
    - Right: segmented `Approve | Reject | Skip`. Default Skip.
  - **Row-expanded state** (tap anywhere on the row body):
    - **Mapping target:** shows the AI-suggested canonical name pulled from `ai_suggestions` for this row. Tap to change → opens `MetricMappingModal` with the full reference catalog (search + flat list grouped by system). User can:
      - Pick a different canonical mapping (replaces `approved_standard_name` for this row).
      - Leave on the AI suggestion (the common path — zero taps).
      - Pick "No mapping — reject this metric" (flips the row to Reject).
    - If `ai_suggestions` is empty/null for this row, the mapping target is blank and Approve is disabled until the user picks one from the catalog modal. Inline hint: "No AI suggestion — choose a canonical metric or reject."
  - **No inline rename of the extracted metric name.** The server at [routes/metricSuggestions.js:75-77](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js) looks the approval back up by `original_metric.name` against the stored `suggestion.unmatched_metrics[].name` — any client-side rename would silently fail that lookup and result in no metric being inserted. If the extracted name is genuinely wrong, the user rejects the row and re-uploads / edits on web.
- **Card footer:** per-card counts ("3 approve · 1 reject · 2 skip") and a `Submit this group` button.

**Sticky footer:** `Submit review (N)` where N is the total of approve+reject rows across all groups; disabled when N is 0.
- **During submit:** footer button shows spinner + label "Submitting…"; both the footer button and every per-card `Submit this group` button are disabled to prevent double-fire.
- **After submit with any failures:** footer re-enables with its original label so the user can retry. Per-card buttons on failed groups also re-enable; per-card buttons on succeeded groups disappear with their cards.
- **After submit with all failures:** footer stays on-screen, re-enabled; no toast; inline per-card banners surface the server error message.

**On submit (all or per-group):**
- For each group with any non-Skip row, build the review payload matching the server's contract at [routes/metricSuggestions.js:46,71-84](../../majestic-web-app-claude-apr2026/routes/metricSuggestions.js):
  ```ts
  {
    approved_mappings: [
      {
        original_metric: {           // echoes the unmatched_metrics row verbatim
          name, value, unit, category, reference_range,
        },
        approved_standard_name,      // canonical name chosen (AI suggestion or user pick)
      },
      ...
    ],
    rejected_metrics: [
      { name, value, unit, category, reference_range },  // verbatim rejected row
      ...
    ],
  }
  ```
  **Important:** client does **not** send `system_id` — server derives it via `healthSystemsService.mapMetricToSystem(approved_standard_name, originalMetric.category)` at routes/metricSuggestions.js:81-85. The `original_metric.name` MUST equal the name stored in `suggestion.unmatched_metrics[].name` or the server's find-and-insert at line 75-77 silently drops the row.
- `POST /api/metric-suggestions/:id/review` per group, sequentially (small N, keeps error attribution clean).
- On all-success: toast "Review complete — N metrics updated", pop to Screen A, refresh `/api/uploads`, `/api/metric-suggestions/stats`, and summary.
- On partial failure: succeeded groups are removed from the UI; failed groups stay with an inline red banner + retry. The client never double-submits a succeeded group — the `id` of each submitted suggestion is tracked in a local `submitted` set.

**Per-card submit button (disabled states):**
- `Submit this group` is disabled when every row in that card is Skip (server would 400 on an empty-approved+empty-rejected payload).
- Button label reflects counts: "Submit this group (3)" where 3 = approve + reject rows.

**Empty states:**
- No pending suggestions → show "You're all caught up" + CTA back to Screen A.
- Pending queue load error → retry banner.
- Submit error on every group → stays on screen with all banners; does not navigate away.

---

## 4. Upload + polling lifecycle

```
[user taps Save]
  ↓
POST /api/uploads (multipart; files=[file], lab_test_name, test_date, upload_type='mobile')
  ↓  (local progress bar: bytes sent / total)
200 OK {success:true, uploads:[{id, filename, status, processing_result}], message}
  ↓
persist uploadId in AsyncStorage['@majestic_pending_upload'] (singular scalar)
  ↓
navigate back to LabResultsSummaryScreen
  ↓
[usePendingLabUpload hook] starts polling
  ↓
GET /api/uploads/:id  with stepped backoff {1s, 2s, 3s, 5s, 5s, 5s, …}, bail after 90s of active polling
  (skip a tick if the previous GET hasn't resolved — keeps slow networks from stacking requests)
  ↓
when status in {'completed', 'failed'}: stop poll, clear pendingUpload, refresh summary
  ↓
if 'completed':
  - GET /api/uploads (list, silent refresh) — updates Contributing Tests
  - GET /api/metrics?key_metrics_only=true (silent refresh) — updates Region 1 bar with newly-extracted biomarkers
  - GET /api/metric-suggestions/stats (silent; updates review banner count — prefer /stats over /pending here since we only need the count)
  - toast: "Lab uploaded — N biomarkers added" + (if suggestions > 0) " · K need review"
if 'failed':
  - show retry affordance in the Contributing Tests row; tap → POST /api/uploads/:id/retry
```

**Polling rules:**
- **Stepped backoff** (not exponential — the sequence `{1s, 2s, 3s, 5s, 5s, 5s, …}` plateaus at 5s); bail at 90s of active polling.
- **After 90s bail:** show "still processing — we'll update when ready" on the Contributing Tests row and switch from active polling to **focus-triggered re-poll**: the row re-fetches via `GET /api/uploads/:id` once on (a) `AppState 'active'` transition, (b) Screen A mount, (c) pull-to-refresh, (d) user tap on the row. If the status is still non-terminal, display the same "still processing" copy without restarting the 90s active loop. This avoids hammering the API for long-running jobs while still converging to a terminal state as soon as the user returns.
- **Persist across app backgrounding.** On `AppState 'active'`, resume any in-flight poll that hasn't yet hit 90s; jobs past the 90s cap follow the focus-triggered path above. Use the `AppState` subscription pattern already present in [src/hooks/usePlan.ts:137-145](../src/hooks/usePlan.ts).
- On poll **5xx / network loss**: keep polling (don't show hard error); exit on user navigation or 90s cap.
- On poll **401** (any of the four flavors in §2 Auth): **stop polling immediately**, clear the persisted `pendingUpload` key, route the user through the sign-in flow. 401 is not transient — continuing to poll would burn cycles and never recover. After successful re-login, the upload row is still queryable via `GET /api/uploads` list on Screen A remount.
- On poll **404**: the upload row no longer exists (server-side deletion or id drift). Stop polling, clear the persisted `pendingUpload` key, show a one-time toast "Upload record not found — please re-upload." Don't retry.

**Concurrency:** one active upload at a time in M0. While an upload is in-flight, the Upload Test CTA is **disabled** with visible helper text directly under the button: "Finishing your current upload…" (React Native has no native tooltip primitive, so helper text is the pattern — matches how `DailyPlanScreen.tsx` handles disabled CTAs). No client-side queue. Server's 5/hr/user cap still applies; the UI just avoids interleaving polls.

**Retry semantics vs persisted pending.** `retry(id)` can be invoked from two places — the in-flight poller (retrying the currently-persisted id) and the failed-row affordance on a historical Contributing Tests row (id that may not match the persisted key). To keep the "one active upload" invariant, `usePendingLabUpload.retry(id)` must:
  1. If a different id is currently persisted and actively polling, abort that poll loop first (clear its interval + AbortController).
  2. Overwrite `@majestic_pending_upload` with the new `id` *before* issuing `POST /api/uploads/:id/retry`, so an app-kill between the retry call and the first status poll still leaves a resumable pending pointer.
  3. Reset poll state (step index back to 0, elapsed back to 0) so the new retry gets the full 90s active-poll budget.
  4. If the retry POST itself 4xx/5xxs, leave the persisted key pointing at the new id (the row is still retryable) and surface the error on the originating row.

---

## 5. Files to create / modify

### Create

| Path | Purpose |
|---|---|
| `src/services/LabResultsService.ts` | `uploadLab({file, testDate, labTestName})`, `getUpload(id)`, `listUploads({page,limit})`, `retryUpload(id)`, `getPendingSuggestionsCount()` (uses `/stats`), `listPendingSuggestions()`, `reviewSuggestion(id, {approved, rejected})`, `listMetrics({key_metrics_only, system_id, ...})`, `fetchMetricsReference()` (module-cached). Service-level SWR cache for uploads list + suggestions list (same pattern as `HealthProfileService.ts`). |
| `src/services/authedMultipart.ts` | Sibling of `authedFetch` — attaches `Authorization: Bearer` but **does not** set `Content-Type` (lets RN auto-set the multipart boundary). Returns a wrapped `XMLHttpRequest` for upload progress events. |
| `src/services/labs/fileUpload.ts` | `prepareUploadFile(raw)` pipeline described in §3 Screen B: field-name unification, mime normalization, HEIC→JPEG via `react-native-image-resizer`, EXIF strip, size check, mime accept list. Returns a normalized `{ uri, name, mime, sizeBytes }` or throws a typed validation error. Single entry point for both initial pick and retry paths. |
| `src/content/__fixtures__/pendingSuggestions.fixture.ts` | Checked-in sample `{pending_suggestions: [...]}` payload for Screen C dev. Covers string-vs-parsed `ai_suggestions`, rows with and without AI matches, and a mismatched-length group to exercise the name-fallback. Gated behind a dev flag in `LabResultsService.listPendingSuggestions()`. Revalidate against the live shape once §7 lands. |
| `src/hooks/useLabUploads.ts` | `{uploads, loading, error, refresh}` for Screen A summary list. Seeds from service cache. |
| `src/hooks/usePendingLabUpload.ts` | Holds the active uploadId (persisted to AsyncStorage key `@majestic_pending_upload` — singular scalar), runs the stepped-backoff poll, respects AppState. Exposes `{status, progress, error, retry}`. |
| `src/hooks/usePendingSuggestions.ts` | `{count, items, loading}` for the review banner. |
| `src/components/LabResultsSummaryScreen.tsx` | Screen A. |
| `src/components/LabUploadScreen.tsx` | Screen B. |
| `src/components/LabReviewScreen.tsx` | Screen C — trimmed M0 flow: list + approve/reject/skip + mapping modal + per-group submit + all-groups submit + partial-failure retry. No search/filter/batch-actions (M1). |
| `src/components/labs/BiomarkerSummaryBar.tsx` | Three-segment Optimal/Moderate/Attention bar with counts under each segment + optional "+K unclassified" footnote. |
| `src/hooks/useBiomarkerClassification.ts` | Combines `/api/metrics` (user values) + `/api/metrics/reference` (catalog) and returns `{ optimal, moderate, attention, unclassified }` counts plus per-metric buckets. Recomputes when either source changes. |
| `src/components/labs/ContributingTestsCard.tsx` | List card with "HISTORY →" link. |
| `src/components/labs/UploadDetailSheet.tsx` | Bottom-sheet modal opened by Summary card + Contributing Tests rows. Shows filename, `lab_test_name`, `processing_status`, testDate, metrics-from-this-upload count, raw metric rows with per-metric classification, retry button when status is `failed`. |
| `src/components/labs/UploadTestCta.tsx` | "Have other tests?" card. |
| `src/components/labs/PendingReviewBanner.tsx` | Banner on Screen A when suggestions exist (count from `/stats`). |
| `src/components/labs/FilePickerButton.tsx` | Action-sheet + state for the file-picker row on Screen B. |
| `src/components/labs/UploadProgressBar.tsx` | Linear progress bar (0-100%) during multipart POST. |
| `src/components/labs/SuggestionRow.tsx` | Single pending-metric row with Approve/Reject/Skip + tap-to-expand mapping picker. (No inline rename — server matches by original `name` against `unmatched_metrics[].name`.) |
| `src/components/labs/SuggestionGroupCard.tsx` | Per-upload group card: header with filename + item count, list of `SuggestionRow`, per-card footer with counts + `Submit this group`. (No kebab menu in M0.) |
| `src/components/labs/MetricMappingModal.tsx` | Full-screen modal: search input + grouped-by-system catalog list (from `/api/metrics/reference`) + "No mapping — reject this metric" footer option. Returns `{ approved_standard_name: string } \| { reject: true } \| null` (null = user dismissed without changing state). |
| `src/hooks/useMetricsReference.ts` | Module-cached fetch of `/api/metrics/reference`. Used by the mapping modal and biomarker classification. |
| `src/content/labDisclaimers.ts` | Three verbatim strings: `LAB_PRIVACY_COPY`, `LAB_IMPORTANT_INFO_COPY`, `LAB_MEDICAL_DISCLAIMER_COPY`. |
| `src/types/labs.ts` | `UploadRow`, `UploadProcessingStatus`, `MetricRow`, `PendingSuggestion`, `UploadListResponse`, `UploadDetailResponse`, etc. Mirror server response shapes verbatim. |

### Modify

| Path | Change |
|---|---|
| [src/components/HealthHubScreen.tsx:92,117](../src/components/HealthHubScreen.tsx) | Add prop `onOpenLabResults: () => void`. In `handleRowPress`, add `else if (row.id === 'labResults') { onOpenLabResults(); return; }` before the modal fallback. |
| [src/components/MainTabNavigator.tsx:15,60](../src/components/MainTabNavigator.tsx) | Extend `HealthStack` union with `'labResults' \| 'labUpload' \| 'labReview'`. Add render branches. Thread `onOpenLabResults={() => setHealthStack('labResults')}` into `HealthHubScreen`. |
| `src/services/authedFetch.ts` | No change required; keep JSON-only. New `authedMultipart` lives alongside. |

### Legacy / cleanup

- [src/components/UploadTestResults.tsx](../src/components/UploadTestResults.tsx) — this is a legacy upload component (still uses `Alert.alert` + one-shot flow). **Not referenced from the new flow.** Leave in place for M0; schedule removal in a follow-up once we confirm nothing else imports it.

---

## 6. Reuse (don't duplicate)

- Auth + base URL: `WebSyncService.getToken()`, `getWebSyncBaseUrl()`. Same token as every other API call.
- Design tokens: `src/constants/designTokens.ts`. Add `YELLOW`, `RED`, `YELLOW_BG`, `RED_BG` aliases alongside the existing `GREEN` for the three-segment bar and any downstream status chips.
- Safe-area + tabBarHeight: copy from `DailyPlanScreen.tsx`.
- Date picker: `DateField.tsx` (already built). **No `TimeField.tsx` in M0.**
- Header pattern: copy from `DailyPlanScreen.tsx` / `TopRisksScreen.tsx`.
- AppState resume pattern: [src/hooks/usePlan.ts:137-145](../src/hooks/usePlan.ts).
- Service-level SWR cache pattern: `HealthProfileService.ts` (last built).

---

## 7. Backend changes required (tiered by launch-blocker urgency)

Split into three tiers so mobile isn't gated on the whole bundle. All three ship **before GA**; only Tier 1 gates initial mobile rollout. Deferring everything past Tier 1 carries a documented client fallback per tier.

### Tier 1 — hard launch blocker (ship before any mobile build reaches testers)

| # | Change | File | Effort |
|---|---|---|---|
| 1 | Bump multer `limits.fileSize` 10 MB → **25 MB** on `/api/uploads`. Without this, fat lab PDFs fail at the server even though the mobile client accepts them. No client workaround. | [routes/uploads.js:13](../../majestic-web-app-claude-apr2026/routes/uploads.js) | 1 line. |
| 2 | Accept `req.body.upload_type` (default `'manual'`) in place of the hardcoded value. Needed to tag mobile uploads in analytics / telemetry and to let us tell web vs mobile traffic apart from day one. | [routes/uploads.js:88](../../majestic-web-app-claude-apr2026/routes/uploads.js) | 1 line. |

**Gate:** Tier 1 must be in production before the mobile binary is handed to closed-beta testers. These are the changes without which the feature is functionally broken or observability-blind on day one.

### Tier 2 — ship within ~1 week of Tier 1 (before closed-beta exit)

| # | Change | File | Effort | Client fallback while deferred |
|---|---|---|---|---|
| 3 | Accept `req.body.test_date` (snake_case, matches `upload_type` / `lab_test_name` style) and forward to the queue payload / ingestion service. Mirrors `/api/ingestFile:45`'s `testDate`; snake_case on the uploads path keeps it consistent with neighboring fields. | [routes/uploads.js:88](../../majestic-web-app-claude-apr2026/routes/uploads.js) | 2 lines. | Mobile sends the field anyway; server ignores it until Tier 2 lands. Server's AI date-extraction fills `testDate` on its own — ~80% accurate for typed PDFs, ~30% for photos. Good enough for closed beta; not good enough for GA. |

**Gate:** Tier 2 ships before the beta pool widens past the closed-beta list. Client fallback is acceptable for small-N users who can tolerate the occasional wrong test date.

### Tier 3 — ship before GA (must be in place before public launch)

| # | Change | File | Effort | Client fallback while deferred |
|---|---|---|---|---|
| 4 | Add `lab_test_name TEXT NULL` column to `uploads` table + accept `req.body.lab_test_name` and persist. Surface in `GET /api/uploads[/:id]` response. | `shared/schema.js` + `routes/uploads.js` + migration | ~10 lines + migration. | **Closed beta only:** mobile prepends the user-entered label to the uploaded filename as `${sanitizedUserLabel}__${originalFilename}` and parses it back on display. Two invariants the fallback MUST enforce or it silently corrupts labels with separator collisions: (1) **Sanitize** the label before prepending — collapse any `__` runs in the label to `_` and trim, so the separator is unambiguous. (2) **Split on the first `__` only** when parsing back (`const i = filename.indexOf('__'); label = i>=0 ? filename.slice(0,i) : null; file = i>=0 ? filename.slice(i+2) : filename;`) so a filename that already contained `__` (e.g. `quest__2025__panel.pdf`) doesn't lose its middle segment. This is explicitly a beta workaround — filename prepend pollutes storage, is hard to reverse on the server, and confuses anyone reading the raw `uploads` table. Not acceptable for GA. |

**Gate:** Tier 3 must ship before GA. The column is committed — we're not deferring it indefinitely. The filename fallback exists solely to keep closed-beta testers unblocked if Tier 3 slips behind Tier 1/2.

**Not in the M0 PRs at all:** real `collected_at` datetime column; per-metric status on `GET /api/uploads/:id`; bumping rate limit above 5/hr; DICOM mimetype + extraction (deferred to imaging-studies milestone).

---

## 8. Error + edge-case handling (mobile)

- **Auth** — reuse the four 401 flavors from §2.
- **LLM extraction timeout / failure** — surfaces as `processing_status='failed'` with `processing_error` message. Show the message in the Contributing Tests row + retry button.
- **File picker canceled** — no-op, keep form open.
- **HEIC iPhone photo** — `react-native-image-picker` does **not** auto-transcode. M0 adds `react-native-image-resizer` as a dependency and transcodes any `image/heic` / `.heic` / `.heif` result to JPEG before upload (see §3 Screen B). This is on the M0 critical path, not a fallback — iOS camera captures are HEIC by default and the server's mimetype filter rejects them.
- **Duplicate upload** — server allows; UI doesn't dedupe. Acceptable for M0.
- **Very slow network (user sees 0% for 30s)** — acceptable if progress bar is updating. If no progress after 10s, add a "Slow network — keep the app open" hint.
- **Retry on a `failed` upload** — POST `/api/uploads/:id/retry`. Re-enters `pending` state, poll resumes.
- **User kills app mid-upload** — the POST is aborted by the OS. In the **typical case**, multer on the server side stops mid-stream and no `uploads` row is created; on next app open there's nothing to poll. **Edge case:** if the kill happens after multer finished writing the file to disk but before the insert completes, the server row may or may not exist depending on timing. Mobile handles both by only polling upload IDs it has persisted in AsyncStorage — if the POST never returned a 2xx, there is no persisted ID. An orphan server row (if created) becomes visible on the next Screen A list fetch and will show whatever terminal status the queue worker settled on. Acceptable for M0.
- **User kills app after upload completes but before poll finishes** — uploadId is persisted in AsyncStorage; poll resumes on next app open. Screen A shows "Processing…" for the correct row.
- **Offline pick** — disable file picker's network-dependent paths (iCloud drive may fail silently); warn user in M0 docs.

---

## 9. Verification plan

Run on iOS simulator / device with Metro, signed in to the web JWT.

- [ ] Health hub → tap "Lab Results" → Screen A pushes. No sign-in modal. No W badge. No BETA pill.
- [ ] Empty state copy shown when user has zero uploads.
- [ ] Tap Upload Test → Screen B pushes.
- [ ] Lab test name 0 / 1 chars → Save disabled. 2+ + date + file → enabled.
- [ ] Date picker opens the native modal. Value renders as "Apr 4, 2025" under the input. (No time picker.)
- [ ] File action sheet: Take photo / Choose photo / Choose document all work.
- [ ] Select a 30 MB PDF → client rejects with "File too large — max 25 MB."
- [ ] Select a `.dcm` file → picker doesn't show it (PDF + images only) or rejects post-pick with "Unsupported file type." (confirm DICOM is out of scope).
- [ ] Select a 2 MB lab PDF + fill form → Save. Progress bar fills to 100% → "Processing your lab…" on Screen A's Contributing Tests row.
- [ ] `lab_test_name` from the form is displayed on the Contributing Tests row after processing completes (confirms server persisted it).
- [ ] Kill Metro mid-upload → upload errors → retry path works with retained file URI.
- [ ] Background the app during processing → foreground → poll resumes; status updates.
- [ ] Upload completes → toast "Lab uploaded — N biomarkers added". Summary card updates.
- [ ] **Summary card Region 1** ("Your biomarker library") shows a cumulative count across all uploads; bar renders with non-zero counts in at least one of Optimal/Moderate/Attention. Invariant: `optimal + moderate + attention + unclassified === N subline`.
- [ ] **Summary card Region 2** ("LATEST UPLOAD") shows the most recent completed upload's filename + date. Tap → opens `UploadDetailSheet` for that specific upload. Tapping Region 1 does nothing.
- [ ] Metrics without a catalog match fall into the "+K unclassified" footnote, not any colored segment.
- [ ] **Two-page lookup:** with 20+ pending/failed rows preceding all completed rows, Region 2 still finds and renders the latest completed upload (confirm page=2 is fetched).
- [ ] Force-reload → bar re-renders from cached `/api/metrics/reference` without a second network call within the session.
- [ ] Upload obviously-not-a-lab image (selfie) → server returns `completed` with 0 metrics; mobile shows "0 biomarkers extracted — are you sure this is a lab?" copy.
- [ ] Pending review banner (count from `/stats`) appears on Screen A when suggestions exist.
- [ ] Tap Review → Screen C lists grouped suggestions. Default state follows the confidence thresholds from §3 Screen C: rows whose top AI match has `confidence ≥ 0.7` and `needs_clarification === false` default to **Approve** (with that match pre-selected as `approved_standard_name`); all other rows (low confidence, `needs_clarification`, or no AI suggestion) default to **Skip**. Main footer `Submit review (N)` count = total rows that are Approve or Reject across all cards; per-card `Submit this group` is enabled only on cards with ≥1 non-Skip row.
- [ ] Seed a fixture with all-low-confidence suggestions → confirm every row starts Skip and both the main footer and every per-card submit are disabled (the "all Skip" floor case).
- [ ] No search input, no system filter chip bar, no per-card kebab (confirm absence — deferred to M1).
- [ ] Tap a row → expands. No inline rename field (server matches by original name).
- [ ] Row with an AI suggestion: tap Approve → row shows "→ <approved_standard_name>" muted; per-card `Submit this group` enables with count "(1)".
- [ ] Row without an AI suggestion: Approve is disabled; tap the mapping target → `MetricMappingModal` opens; search + pick a canonical metric → row flips to Approve with that mapping.
- [ ] Mapping modal → "No mapping — reject this metric" → row flips to Reject.
- [ ] `Submit this group` submits that group only; other groups unchanged.
- [ ] Main footer `Submit review (N)` submits all groups sequentially; banner count drops to 0; pops to Screen A.
- [ ] Submit partial-failure: one group errors → succeeded groups removed; failed card shows inline banner + retry; retry does not resubmit succeeded groups.
- [ ] Upload same lab 5× → 6th hits 429 → banner "You've uploaded 5 labs in the last hour."
- [ ] Token expiry mid-upload → correct 401 flavor handled (test `token_expired` specifically); file URI retained. **How to simulate:** manually edit the JWT in `@majestic_web_token` to one with a past `exp` (issue a short-lived token server-side, or decode+re-encode with an adjusted `exp`), then trigger Save. Expect the banner flavor mapped to `token_expired` and the retained file URI to survive the re-login round-trip so the user can resubmit without re-picking.
- [ ] Stale file URI on retry → background the app for a few minutes, return, tap Retry on a failed upload → if iOS reaped the sandboxed URI, see "Your selected file is no longer available — pick it again" instead of a zero-byte upload.
- [ ] Web parity: upload on mobile → web dashboard shows the same metrics; `upload_type='mobile'` persisted on the row.

---

## 10. Explicitly NOT in M0

- **Time-collected input.** Backend has no `collected_at`; add form field when column exists.
- **DICOM / imaging uploads.** Deferred to a later imaging-studies milestone — server has no DICOM extraction path, and a separate `imaging_studies` schema is likely. M0 accepts PDF + JPEG/PNG/WebP/GIF only.
- **Screen C — cross-group search input** ("Search metric name or value"). Deferred to M1.
- **Screen C — system filter chip bar.** Deferred to M1.
- **Screen C — per-card batch actions** (`Select all` / `Reject all` / `Clear` kebab). Deferred to M1. Users work row-by-row in M0.
- **Custom lab panel catalog** (auto-complete on lab test name). Free-text for M0.
- **Background upload via `react-native-background-upload`** — M0 requires the app to stay open during multipart POST.
- **Push notification on processing complete.** Polling only.
- **Offline upload queue.** M0 refuses uploads when offline.
- **General image compression.** Only HEIC→JPEG transcoding is in M0 (critical-path for iPhone camera captures). Further shrinking/resampling large photos for bandwidth is deferred.
- **Privacy / Terms link targets.** Copy ships; taps are no-op until hosted pages exist.
- **Pagination on Contributing Tests history.** First page (20 items) only; "HISTORY →" is a stub.
- **Drill-in from the summary bar segments** (tap Optimal/Moderate/Attention → filtered biomarker list). Future enhancement.

---

## 11. Open questions — all resolved

All previously open items are decided; see §0 Decisions for the locked set:

- Server PR scope → **tiered**, not bundled. Tier 1 (launch blocker): 25 MB size bump + `upload_type` passthrough. Tier 2 (before closed-beta exit): `test_date` forwarding — fallback is server AI date extraction. Tier 3 (before GA): `lab_test_name` column + migration — fallback is filename prepend, acceptable only during closed beta. See §7.
- Summary bar classification → in M0, client-side via `/api/metrics` + `/api/metrics/reference`, with an `Unclassified` footnote for catalog gaps.
- Summary card layout → two visually separate regions: Region 1 cumulative biomarker library (bar), Region 2 latest-upload pointer (tap to drill in). See §3 Screen A.
- Time-collected → dropped.
- BETA pill → dropped.
- Screen C → **trimmed M0 scope**: approve/reject/skip, mapping modal, per-group submit, all-groups submit, partial-failure retry. Search, system filter, and batch actions deferred to M1.
- DICOM / imaging uploads → **deferred**. M0 is PDF + images only.
- `/api/dashboard/stats` → not used; client-side classification keeps the summary bar decoupled from a dashboard-specific response shape.
- Latest-upload lookup depth → fetch up to 2 pages of `/api/uploads` before falling back to hiding Region 2.

---

## 12. Risks

- **25 MB client/server limit** covers the vast majority of lab PDFs, but multi-page imaging-bundled reports (e.g., a radiology appendix) may exceed it. When QA trips this, bump to 50 MB — one-line server change, no schema impact.
- **Sync vs async divergence between `/api/ingestFile` and `/api/uploads`.** Polling is only available on the async path. If web unifies on `/api/ingestFile` later, the polling hook is wasted. Stay on `/api/uploads` until the web team collapses the two paths.
- **Pending-review queue is a separate table with its own endpoints.** Schema changes there need parallel mobile updates. Flag in `shared/schema.js`.
- **No canonical disclaimer copy on web** — mobile is defining the strings. Need a shared source of truth if legal revises. Out of M0.
- **Summary-bar classification depends on `/api/metrics/reference` having range data for every extracted metric.** Unknown coverage until we see real uploads. Mitigation: an explicit `Unclassified` bucket surfaces coverage gaps instead of hiding them, so missing catalog entries become visible rather than silently miscategorized. If QA shows large unclassified counts, the fix is a web-side catalog expansion — not a mobile code change.
- **Review queue without search/filter** (Screen C M1 work): if a single user accumulates dozens of pending suggestions before M1 ships, scrolling becomes painful. Mitigate with the per-group submit + "You're all caught up" loop — users can clear the queue incrementally.

---

## In plain English (after reading the rest)

**When this ships, here's what changes from the user's point of view:**

- The "Lab Results" row on the Health tab stops being a locked placeholder. Tapping it shows real data.
- Users can upload a lab PDF or a phone photo of their results. iPhone camera photos (HEIC) get auto-converted to JPEG so the server accepts them.
- Files up to 25 MB are accepted. Bigger files get a clear "too large" message before upload even starts.
- While a lab is processing (usually 15–90 seconds), the user can close the upload screen and do other things — the app polls in the background and updates when ready. If they kill the app entirely, the poll picks back up when they re-open it.
- When processing finishes, the Summary screen's green/yellow/red biomarker bar updates to reflect the new data. A toast confirms "Lab uploaded — N biomarkers added."
- If the AI was unsure about some metric names ("Was 'Vit D 25-OH' Vitamin D or 1,25-OH Vitamin D?"), a banner appears and the user can confirm, change, or reject each one. High-confidence matches (≥70%) pre-default to Approve so the user only has to confirm obvious ones.
- Uploads done on mobile also appear in the web dashboard (and vice versa) — same database, same user.

**What's left behind as follow-up work:** proper History screen (mobile only shows the most recent 20 uploads), AI insights per body system (needs a body-systems screen first), a time-of-day field on test date, DICOM/imaging support, push notifications, background upload while the app is closed, search/filter on the Review screen. See §10 for the full deferred list.

**What could go wrong (worth watching in QA):**
- Very large multi-page imaging PDFs that blow past 25 MB — bump the server limit when QA trips it.
- Users with dozens of ambiguous metrics all pending at once — Review screen has no search yet; M1 work.
- `/api/metrics/reference` catalog coverage gaps → some user metrics land in the "Unclassified" footnote instead of a colored segment. Fix is a web-side catalog expansion, not mobile code.
- iOS sandbox reaping the picked file URI before retry — handled with a `stat` check + re-pick prompt.
