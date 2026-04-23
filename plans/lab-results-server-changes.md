# Lab Results — Server changes for mobile upload flow

## In plain English

The mobile app's Lab Results upload flow is built and works against the existing `/api/uploads` endpoint. Three small server changes are needed before it can actually ship to users. They're split into three tiers so mobile doesn't have to wait for the whole bundle — only Tier 1 blocks handing builds to testers.

- **Tier 1** — two small changes (a one-line file-size bump + a ~6-line allow-list swap in two places). Without these, real lab PDFs fail at the server and we can't tell mobile traffic apart from web in telemetry. Blocker for any closed-beta build.
- **Tier 2** — route + worker change plus a **one-column migration** on `uploads` (adds `test_date DATE NULL`). Without the column, the retry endpoint can't re-provide the user's date and silently reverts to OCR on retry — exactly the bug Tier 2 is meant to fix. Fallback while deferred is the server's existing AI date extraction (~80% accurate for typed PDFs, worse for photos).
- **Tier 3** — a new column + migration. Lets us store the user's test label (e.g. "Quest CBC April"). Fallback is a filename-prepend hack that's fine for closed beta but **not** acceptable for GA. An earlier suggestion to defer this indefinitely was rejected — see the note at the top of Tier 3 for reasoning.

Mobile already sends all three fields (`upload_type`, `test_date`, `lab_test_name`) in the multipart body today; the server just needs to start reading them.

**What mobile side handled independently** (no server work — listed here so you don't have to wonder whether they're in scope):
- `ai_suggestions` JSONB envelope shape + defensive string-or-object parse on both `ai_suggestions` and `unmatched_metrics` columns.
- `uploads[].status` enum (`'processed' | 'queued' | 'error'`) on the POST response, vs the separate `processing_status` DB column (`'pending' | 'processing' | 'completed' | 'failed'`) read by the mobile poll.
- HEIC → JPEG transcoding via `react-native-image-resizer` before upload.
- Screen C dev fixture so mobile can iterate on the Review screen before this PR lands.

---

## Context — what mobile is already sending

Mobile fires `POST /api/uploads` with this `FormData`:

```
files         — the PDF or image. Mobile sends exactly one file under this
                field name. Keep the existing multer `upload.array('files', 5)`
                config unchanged — mobile just happens to use a single-element
                array. Do NOT switch the endpoint to single-file.
lab_test_name — user-entered label, 2–120 chars (client-enforced; server
                should also bound, see Change 4).
test_date     — YYYY-MM-DD string from the date picker.
upload_type   — literal string 'mobile'.
```

Auth: the same JWT the web app uses (`Authorization: Bearer <token>`, read from `@majestic_web_token` on the client). No new auth work.

Mobile polls `GET /api/uploads/:id` on a stepped backoff until `processing_status` hits `completed` or `failed`, then calls `GET /api/uploads`, `GET /api/metrics?key_metrics_only=true`, and `GET /api/metric-suggestions/stats` for refresh. All of these already exist; no changes to them.

---

## Tier 1 — hard launch blocker

Ship before any mobile build reaches testers.

### Change 1: Bump `/api/uploads` file size limit 10 MB → 25 MB (and return a proper 413 on overflow)

**File:** [routes/uploads.js:13](../../majestic-web-app-claude-apr2026/routes/uploads.js)

**Change:** update the multer `limits.fileSize` constant from `10 * 1024 * 1024` to `25 * 1024 * 1024`.

**While you're here, install an explicit multer error handler on this route.** The current middleware stack at [routes/uploads.js:62](../../majestic-web-app-claude-apr2026/routes/uploads.js) is `rateLimitMiddleware, upload.array('files', 5), async (req, res) => { ... }` with no error middleware, so a `MulterError.LIMIT_FILE_SIZE` falls through to Express's default handler and returns **500**. That's a bad signal to the mobile client — it can't distinguish "too large" from "server crashed." Add a small handler so size-limit rejections return 413:

```js
const { MulterError } = require('multer');

function handleUploadError(err, req, res, next) {
  if (err instanceof MulterError) {
    // Size / count → 413; everything else multer raises is a client
    // misuse (wrong field name, too many parts/fields) → 400.
    const is413 = err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT';
    const status = is413 ? 413 : 400;
    return res.status(status).json({
      error: 'Upload rejected',
      code: err.code,               // e.g. LIMIT_UNEXPECTED_FILE, LIMIT_PART_COUNT
      message: err.message,
      field: err.field || undefined // multer sets this on field-scoped errors
    });
  }
  return next(err);
}

router.post('/', rateLimitMiddleware, upload.array('files', 5), handleUploadError, async (req, res) => { ... });
```

Covers all of multer's error codes in one branch: `LIMIT_FILE_SIZE`, `LIMIT_FILE_COUNT`, `LIMIT_PART_COUNT`, `LIMIT_FIELD_KEY`, `LIMIT_FIELD_VALUE`, `LIMIT_FIELD_COUNT`, `LIMIT_UNEXPECTED_FILE`. The `LIMIT_UNEXPECTED_FILE` case is the one that matters in practice — it fires when a client sends the file under the wrong field name (e.g. `file` instead of `files`), which is a straightforward client bug that deserves a 400 with a clear `code`, not a 500 that looks like the server died. Non-multer errors (DB failures, queue failures) still fall through to the handler's own catch block at [routes/uploads.js:137-145](../../majestic-web-app-claude-apr2026/routes/uploads.js), unchanged.

**Don't forget the file-filter branch.** The multer config at [routes/uploads.js:16-27](../../majestic-web-app-claude-apr2026/routes/uploads.js) rejects unsupported MIME types via `cb(new Error('Unsupported file type'), false)` — a plain `Error`, **not** a `MulterError`. With only the `err instanceof MulterError` check above, a HEIC or DOCX upload still falls through to Express's default handler → 500. Two ways to fix; either works:

1. **Wrap at the filter** (preferred — keeps the handler simple):
   ```js
   fileFilter: (req, file, cb) => {
     if (allowedTypes.includes(file.mimetype)) return cb(null, true);
     const e = new Error(`Unsupported file type: ${file.mimetype}`);
     e.code = 'UNSUPPORTED_MEDIA_TYPE';     // used by handler below
     e.httpStatus = 415;                    // explicit hint
     cb(e, false);
   }
   ```
   Then extend `handleUploadError` to recognize `err.code === 'UNSUPPORTED_MEDIA_TYPE'` and return 415.

2. **Handle at the middleware** — check `err.message === 'Unsupported file type'` (fragile — breaks if the string ever changes). Don't do this if option 1 is on the table.

Why this matters for mobile specifically: the mobile client transcodes HEIC → JPEG before upload, but nothing prevents a future client bug or a direct API caller from sending an unsupported type. Getting back a 500 for "wrong file type" tells the client nothing actionable; a 415 with `{ code: 'UNSUPPORTED_MEDIA_TYPE', message, mime }` lets it surface a real error to the user. (Also: the existing file filter accepts `image/gif` and `image/webp`, which the OCR pipeline won't handle usefully — orthogonal to this plan, but worth noting.)

**Why:** multi-panel Quest / LabCorp PDFs routinely land in the 10–20 MB range. The mobile client accepts up to 25 MB; without this bump the server rejects them with 413 even though the user's experience showed everything looked fine.

**Client fallback:** none. The server enforces the limit; mobile can't work around it.

### Change 2: Honor `req.body.upload_type` instead of hardcoding `'manual'`

**File:** [routes/uploads.js:88](../../majestic-web-app-claude-apr2026/routes/uploads.js) (the line that currently writes `upload_type: 'manual'` on insert)

**Change:** read `req.body.upload_type`, validate against a small allow-list, fall back to `'manual'` for absent/unknown, then use the **same variable in both places** the route currently hardcodes `'manual'` (see "Two hardcodes, not one" below):

```js
const ALLOWED_UPLOAD_TYPES = new Set(['manual', 'mobile']);
const uploadType = ALLOWED_UPLOAD_TYPES.has(req.body.upload_type)
  ? req.body.upload_type
  : 'manual';

// Line 88 — in the INSERT VALUES:
//   VALUES ($1, $2, $3, $4, $5, $6)  →  [..., uploadType, ...]
// Line 100 — in the queueService.addJob('process-upload', { ... }) payload:
//   uploadType: uploadType
```

**Two hardcodes, not one.** Verified against [routes/uploads.js](../../majestic-web-app-claude-apr2026/routes/uploads.js) on branch `main-jose-replit-2026-04-18`:

- **Line 88** — literal `'manual'` as the 5th element of the INSERT VALUES array (writes `uploads.upload_type` column).
- **Line 100** — a second literal `'manual'` as `uploadType` in the object passed to `queueService.addJob('process-upload', { ... })` (becomes `job.data.uploadType` in the worker at [services/queue.js:60](../../majestic-web-app-claude-apr2026/services/queue.js)).

If you update only line 88, the DB column is correct but the queue job still carries `uploadType: 'manual'` — currently benign (the worker destructures it but doesn't use it further), but a silent trap for anything that starts reading `job.data.uploadType` later. Update both. A grep for `'manual'` in `routes/uploads.js` should return zero results after this PR.

**Validation intent:** mobile only sends `'mobile'` and web only sends `'manual'` (its default). Any other value is silently coerced to `'manual'` — not a 400 — because upload_type is an analytics/telemetry field and a bad value from a third-party script shouldn't break the upload. Do **not** use the naive `req.body.upload_type || 'manual'` pattern: it persists any truthy value (e.g. `'admin-cli'`, `'test'`) and pollutes the analytics bucket. If a future client legitimately needs a new value, grow the allow-list in a follow-up PR.

**Why:** we need to tell mobile-originated uploads apart from web in analytics and debugging from day one. Without this, every mobile upload shows as `'manual'` and the distinction is lost forever on historical data.

**Client fallback:** mobile ships with `upload_type: 'mobile'` already in the request; server just ignores it until this lands. No visible user impact, but the telemetry gap is permanent for anything uploaded before this change.

**Gate for Tier 1:** both changes must be live in production before the mobile binary is handed to closed-beta testers.

---

## Tier 2 — before closed-beta exit (~1 week after Tier 1)

### Change 3: Accept `req.body.test_date` and forward to the ingestion payload

**Files (five, not one — read the schema note below first):**
- `shared/schema.js` — add `testDate: date('test_date')` to the `uploads` Drizzle pgTable. Nullable, no default. This is a new column.
- `database/schema.js` — **this is the file that actually runs on boot**, not the Drizzle schema. Add an idempotent `ALTER TABLE uploads ADD COLUMN IF NOT EXISTS test_date DATE` block right after the existing `CREATE TABLE IF NOT EXISTS uploads (...)` at [database/schema.js:91-103](../../majestic-web-app-claude-apr2026/database/schema.js) — same pattern already used for `metrics` at [database/schema.js:125-131](../../majestic-web-app-claude-apr2026/database/schema.js). Don't modify the CREATE; let the ALTER handle both fresh and existing DBs.
- A generated Drizzle migration file in `./drizzle/` (produced by `drizzle-kit generate`). In this codebase the migration file is a **record of the schema diff**; the actual column creation happens via the imperative path above on every server boot.
- [routes/uploads.js](../../majestic-web-app-claude-apr2026/routes/uploads.js) — route handler, inside the `router.post('/', ...)` body that spans roughly lines 62–146. Four insertion points: (1) the `isValidIsoDate` validator near the top of the handler, above the file-loop / INSERT; (2) include `test_date` in the INSERT column list and the parameterized VALUES — extend the current `INSERT INTO uploads (user_id, filename, file_type, file_size, upload_type, storage_path) VALUES ($1, $2, $3, $4, $5, $6)` to also pass the validated date; (3) the `testDate: req.body.test_date || null` entry in the `queueService.addJob(...)` payload object at line 100; (4) the **retry endpoint** at [routes/uploads.js:272-278](../../majestic-web-app-claude-apr2026/routes/uploads.js) — after this Tier, `SELECT *` on line 239 already reads `upload.test_date`, so the re-enqueue payload must pass `testDate: upload.test_date || null` alongside `uploadType: upload.upload_type`. Missing this is the entire point of adding the column.
- [services/queue.js:59-120](../../majestic-web-app-claude-apr2026/services/queue.js) — queue worker: unpack `testDate` from `job.data` and forward into the ingestion call so the extractor uses it (falling back to the existing AI-extracted date when absent).

**Why the column, not just a transient queue payload field.** Without persisting `test_date` on the `uploads` row, the retry endpoint can't recover the user's original date — [routes/uploads.js:272-278](../../majestic-web-app-claude-apr2026/routes/uploads.js) re-enqueues using fields re-read from the DB row, and a transient queue-only field is gone by the time the user taps Retry. A retry that silently reverts to OCR is strictly worse than "user re-enters on retry," because the user has no indication their original date was dropped. It also causes duplicate-metric rows: run 1 partially inserts with `test_date=user_picked`, run 2 (retry) inserts with `test_date=ocr_derived`; the `(user_id, metric_name, test_date, upload_id)` uniqueness key ([shared/schema.js:95](../../majestic-web-app-claude-apr2026/shared/schema.js)) differs, so both rows persist.

Don't skip the worker change. `/api/uploads` is the async/queued path and currently does not forward any date field to the worker — `/api/ingestFile` is the endpoint that historically reads `testDate`, and it's synchronous (no queue). Shipping only the route change will look correct end-to-end in curl (200, row inserted) but the date will be dropped in the worker because nothing there reads it.

**Route-side change** (below is the route-handler snippet; worker-side is in the same PR):

**Change:** read `req.body.test_date` (snake_case, matches the `upload_type` / `processing_status` convention on the `/api/uploads` request body) and forward to the queue job / ingestion service in the same place `/api/ingestFile:45` passes its `testDate` parameter today.

**Critical: translate the key at the route boundary.** The queue job payload and the downstream ingestion service historically read `testDate` (camelCase) — that's the key `/api/ingestFile` uses, and it's what the worker's payload destructuring expects. The route handler must translate:

```js
// in the route handler, building the queue payload
const queuePayload = {
  ...other fields,
  testDate: req.body.test_date || null,  // snake_case in, camelCase out
};
```

**Worker-side change:** in the queue worker (`services/queue.js`), unpack `testDate` from `job.data` and pass it down into `saveMetricsToDatabase` so that it's used as the value for `metrics.test_date` when the extracted metric lacks a per-metric date.

Verified against [services/queue.js](../../majestic-web-app-claude-apr2026/services/queue.js):
- **Bull-worker path**
  - Line 60 currently destructures `{ userId, fileName, fileData, uploadType, uploadId }` — add `testDate` here.
  - Line 99 calls `this.saveMetricsToDatabase(userId, uploadId, extractedData.metrics)` — extend to pass `testDate` as the 4th argument.
- **Direct-mode fallback (runs when Bull init failed at [queue.js:50-55](../../majestic-web-app-claude-apr2026/services/queue.js))**
  - Line 799 destructures `{ userId, fileName, fileData, uploadType, uploadId } = data` — add `testDate` here too.
  - **Line 840** calls `this.saveMetricsToDatabase(userId, uploadId, extractedData.metrics)` — extend to pass `testDate` as the 4th argument. This is the call that's easy to miss. A dev who updates only line 99 and the destructures produces a silent regression: Bull-up uploads work; Bull-down uploads (Redis restart, ops incident) fall back to OCR because `testDate` is destructured into a variable nobody reads before the save call. Insidious because Bull is almost always up in prod — staging passes, prod fails the first time Redis hiccups.
- **Definition (single function, both callers)**
  - Line 317: `async saveMetricsToDatabase(userId, uploadId, metrics)` — extend signature to `(userId, uploadId, metrics, testDate)`.
  - Lines 333 and 343 currently use `metric.test_date` (from OCR output) in the UPSERT SELECT predicate and the INSERT. Resolve per-metric date as `testDate ?? metric.test_date ?? null` inside the loop and use that for both. Rationale: user-picked date is the whole point of collecting it; fall back to OCR only when user didn't supply one (web uploads, in-flight jobs enqueued before this PR).

**Name-collision heads-up.** `services/ingestionService.js:404` also defines `async saveMetricsToDatabase(userId, uploadId, metrics, testDate)` — same name, already has `testDate`, used by `/api/ingestFile`. **Do not edit that one.** Tier 2 targets only the `queue.js` version. After Tier 2 lands, both functions will have matching 4-arg signatures and compatible semantics, but they remain separate implementations.

**Second not-in-scope writer: `services/ingestionService.js:166`.** There is a *third* place in the repo that executes `INSERT INTO uploads` — `processLabFile` at [services/ingestionService.js:166-169](../../majestic-web-app-claude-apr2026/services/ingestionService.js) hardcodes `'manual', 'completed'` in the VALUES list and never sets `storage_path`. It's hit only by the synchronous `/api/ingestFile` endpoint, which mobile does **not** call. Don't extend this INSERT with `test_date` / `lab_test_name` / `upload_type` as part of this PR — different lifecycle (sync, not queued), different file-size cap (50 MB), different filter (includes DICOM), different field name (`file` not `files`), and it's not on the mobile path. Mixing the two INSERTs together in this PR risks breaking the web's `/api/ingestFile` flow for gains mobile doesn't realize. If mobile is ever rewired to `/api/ingestFile`, plumbing the new columns there is a separate PR with its own verification matrix.

**Two-layer dedup on metrics** (context for the retry-duplication risk above). The metric write combines a code-level pre-SELECT at [services/queue.js:330-334](../../majestic-web-app-claude-apr2026/services/queue.js) on `(user_id, metric_name, test_date)` — **three columns, omits `upload_id`** — with a schema-level unique constraint at [shared/schema.js:95](../../majestic-web-app-claude-apr2026/shared/schema.js) on `(user_id, metric_name, test_date, upload_id)` — four columns. When `test_date` is consistent between run 1 and a retry, the 3-column pre-SELECT skips the re-insert and nothing duplicates. When `test_date` diverges (user-picked on run 1, OCR-derived on run 2 because Tier 2 didn't land), the pre-SELECT misses (different test_date), and the 4-column schema constraint allows the INSERT (same upload_id but different test_date counts as a new row). This is the concrete mechanism behind "retry creates duplicates if test_date isn't persisted." Do **not** try to fix the 3-vs-4 mismatch in this PR — it's orthogonal. Persisting `test_date` to `uploads` (Tier 2) is sufficient to keep retries consistent because the retry reads the stored date and passes the same value back through.

Do not make `testDate` required in the job payload; older web jobs and in-flight jobs won't have it.

Naming: keep the key camelCase (`testDate`) inside the queue payload and ingestion service because that's the convention already used by `/api/ingestFile` and the internal extractor helpers. The snake_case variant lives only at the HTTP body boundary.

Verify end-to-end by tailing the worker logs on a test upload, not just by checking the 200 on the POST response — the route returns 200 well before the worker runs.

**Format validation:** `YYYY-MM-DD` string. Mobile's picker constrains the range (not future, not older than 5 years), but the server MUST re-validate before enqueueing — a malformed value (`'yesterday'`, `'2025-13-45'`, HTML injection) either crashes the downstream Date parser or lands an invalid value in `metrics.test_date`.

Regex alone is not sufficient: `^\d{4}-\d{2}-\d{2}$` matches `2025-13-45`, `2025-02-30`, `2025-11-31` — all impossible calendar dates. The validator has to check both shape **and** calendar validity:

```js
const TEST_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(s) {
  if (!TEST_DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  // Round-trip check: JS Date silently rolls invalid days
  // (Feb 30 → Mar 2). Reject if the input doesn't match what
  // Date produced.
  return d.toISOString().slice(0, 10) === s;
}

if (req.body.test_date && !isValidIsoDate(req.body.test_date)) {
  // Multer has already written req.files to disk by this point;
  // the outer catch at [routes/uploads.js:131-139] only cleans
  // up on thrown errors, not early returns. Unlink manually
  // before responding or you'll leak a tmp file per 400.
  if (req.files) {
    for (const f of req.files) {
      await fs.unlink(f.path).catch(() => {});
    }
  }
  return res.status(400).json({ success: false, error: 'test_date must be YYYY-MM-DD' });
}
```

Absent `test_date` is fine — server falls back to AI extraction as today. Malformed or impossible `test_date` is not fine — reject at the route rather than letting it flow downstream.

**Same tmp-file leak applies to every new 400 in this PR.** The Tier 3 `lab_test_name` length-check below has the identical hazard (multer runs first, so `req.files` exists before any body-field validation). Pull the cleanup into a small helper at the top of the handler and call it before every early `return res.status(400)` you add. Don't rely on the existing catch block — it only fires on thrown exceptions, not on controlled 400-returns, and that distinction is the difference between a clean reject and a slow disk leak on a validator-rejection flood.

**Why:** server currently derives `testDate` via AI extraction from the PDF — works for typed lab reports but struggles with photos (~30% accuracy). Letting the user explicitly provide the date removes that ambiguity for the mobile case.

**Client fallback while deferred:** mobile sends the field anyway; server ignores it. The existing AI date-extraction fills `testDate` on its own. Accuracy is acceptable for a small closed-beta group but not for broader rollout.

**Note on snake_case vs camelCase:** `/api/ingestFile` historically uses `testDate` (camelCase). Keep that endpoint untouched. For `/api/uploads`, go with `test_date` (snake_case) because it matches the neighboring fields on this endpoint (`upload_type`, `processing_status`). The two endpoints already diverge on conventions — don't try to unify in this PR.

**Deploy ordering (Tier 2 and Tier 3 both add columns):**
- In this codebase, column creation is driven by `initializeDatabase()` in `database/schema.js`, invoked from [server.js:350](../../majestic-web-app-claude-apr2026/server.js) as the server starts — **before** any route handlers accept traffic (the `app.listen` call at [server.js:375](../../majestic-web-app-claude-apr2026/server.js) runs only after the `await` returns). That means migration and code ship atomically in the same process boot. The usual "migration first, code second" split doesn't apply here because there isn't a separate migration step to sequence. The `drizzle-kit` migration file in `./drizzle/` is a historical record, not the thing that runs on deploy.
- **`SKIP_DB_INIT=true` disables this path.** [server.js:347-351](../../majestic-web-app-claude-apr2026/server.js) short-circuits `initializeDatabase()` when the env var is set. If any environment (staging, CI, a prod instance where someone hand-applied schema once to speed up restarts) has this turned on, the new `ALTER TABLE ADD COLUMN IF NOT EXISTS` blocks **never run**, the new columns don't exist, and the updated INSERT/SELECT return `42703 column does not exist` → 500 on every upload. Grep the environment (`process.env.SKIP_DB_INIT`, Replit Secrets, any `.env.*` files, deploy config) before shipping Tier 2 or Tier 3. If it's set, either unset it for the deploy that carries the schema change, or run the ALTERs manually against the target DB before deploying.
- What this buys you: no race window where the new INSERT references a column that doesn't exist yet. The ALTER TABLE completes before the route starts listening.
- What this costs you: you rely on the dev editing `database/schema.js` alongside `shared/schema.js`. If the dev edits only `shared/schema.js` (the Drizzle schema) and generates a migration file, then on redeploy `CREATE TABLE IF NOT EXISTS` is a no-op (table already exists), the new ALTER isn't present, the Drizzle migration isn't auto-applied by the boot path, and route writes to the new column return `42703 column does not exist` → 500. This is the one realistic deploy-safety failure mode; guard against it by reviewing both files in the same PR.
- Rolling back code (without touching the column): safe, idempotent, no data loss. The column keeps existing rows' data; new inserts simply stop populating it. **This is the rollback path you almost always want.**
- Rolling back the **schema** (dropping the column): destructive and asymmetric with the forward deploy. Dropping `test_date` permanently discards every user-picked date that was persisted between Tier 2 shipping and the rollback; Tier 3's `lab_test_name` has the same one-way-door property. Do not script a column drop as a routine "undo." If a bug in the Tier 2/3 code forces a reversion, revert the code and leave the column in place; the column is nullable with no default, so an older build simply ignores it. Only drop the column if the feature is being permanently removed, and take a backup first.
- The new columns are nullable with no default, so the ALTER itself is non-blocking on `uploads` (no table rewrite, no locking concern on a row count of the size this table has today). Forward migration is cheap; that's not the rollback asymmetry — the asymmetry is that the data stored in the column between deploy and hypothetical rollback is unrecoverable once dropped.

**Gate for Tier 2:** ships before the beta pool widens past the closed-beta list.

---

## Tier 3 — before GA (public launch blocker)

> **Note on an earlier suggestion to defer this indefinitely.** A prior review proposed skipping Change 4 entirely and living on the filename-prepend fallback permanently. We disagree and are treating Tier 3 as a GA blocker. Reasoning below, inline with the change description.

### Change 4: Add `lab_test_name` column to `uploads` table

**Files:**
- `shared/schema.js` — add the column to the Drizzle schema for `uploads`.
- `database/schema.js` — add an idempotent `ALTER TABLE uploads ADD COLUMN IF NOT EXISTS lab_test_name VARCHAR(200)` in `initializeDatabase()` next to the existing `CREATE TABLE uploads` block at [database/schema.js:91-103](../../majestic-web-app-claude-apr2026/database/schema.js). Same reasoning as Tier 2 — this file is the actual runtime path that creates/updates the column on server boot.
- `routes/uploads.js` — accept `req.body.lab_test_name`, persist on insert, surface in `GET /api/uploads` and `GET /api/uploads/:id` responses.
- A generated Drizzle migration artifact in `./drizzle/` (via `drizzle-kit generate`).

**Column spec:**
```
lab_test_name VARCHAR(200) NULL
```

`VARCHAR(200)` rather than unbounded `TEXT` — mobile's client-side cap is 120 chars and 200 gives headroom without letting an abusive caller push megabytes into the column via direct API access. Nullable because every pre-existing row won't have one, and web today doesn't collect this field either. `NULL` is the correct "unknown" value and mobile falls back to `filename` for display.

**Server-side validation** (defense in depth; don't trust the client cap):

```js
let label = typeof req.body.lab_test_name === 'string'
  ? req.body.lab_test_name.trim()
  : null;
if (label === '') label = null;            // whitespace-only → treat as absent
if (label !== null && (label.length < 2 || label.length > 200)) {
  return res.status(400).json({ success: false, error: 'lab_test_name must be 2–200 chars' });
}
// persist `label` (may be null)
```

Two invariants this enforces: (1) trim before any length check so `"   "` doesn't pass as a 3-char label; (2) promote empty-after-trim to `null` **before** the length check so we store `NULL` rather than returning 400 on whitespace-only input. Reversing the order (length check first) would surface a 400 on what's effectively an absent field — fine for an abusive caller, annoying for a mobile client with a trailing space.

**Persist and return:** write the validated value on insert. In `GET /api/uploads` and `GET /api/uploads/:id` responses, add `lab_test_name` as a **sibling** field next to `filename` — do **not** replace `filename`. Mobile's display logic is `lab_test_name ?? filename`, which means both fields must be present in the response for the fallback to work on pre-migration rows and for web (which doesn't send `lab_test_name`) to keep rendering the filename unchanged.

Concrete edits in the two GETs:

- [routes/uploads.js:156-163](../../majestic-web-app-claude-apr2026/routes/uploads.js) — the list endpoint's SELECT enumerates columns explicitly: `SELECT id, filename, file_type, file_size, upload_type, processing_status, processing_error, created_at, processed_at`. Add `lab_test_name` to this list. Without this edit the column will exist and be populated, but the list response will silently drop it — and the mobile list screen is what breaks.
- [routes/uploads.js:196-203](../../majestic-web-app-claude-apr2026/routes/uploads.js) — the detail endpoint uses `SELECT u.*`, so it picks up the new column automatically. No edit needed here beyond the one above.
- POST response at [routes/uploads.js:107-128](../../majestic-web-app-claude-apr2026/routes/uploads.js): each element of the `uploads` array in the response body should include `lab_test_name` alongside `filename` so mobile can render the label on the optimistic insert without waiting for the poll.

**Why:** the current filename is whatever the user's device named the file (`IMG_4823.HEIC`, `scan.pdf`) — meaningless in the uploads list. Users want to see "Quest CBC April 2025" so they can tell uploads apart. Filename prepend was considered and rejected as a permanent solution for four reasons:

1. **DB hygiene.** A column called `filename` whose contents sometimes encode a user label and sometimes don't is a footgun for anyone writing SQL in a support context (`SELECT filename FROM uploads WHERE user_id = ?` silently returns `UserLabel__scan.pdf` — the reader has to know the encoding rule to parse it).
2. **Storage path pollution.** The filename is used as part of the storage key. Once uploaded, a prepended label is effectively permanent in object storage; renames become multi-step and risky.
3. **Cross-client coupling.** Every future reader (web, other mobile platforms, export scripts, admin tools) has to implement the same split-on-first-`__` parse. One reader getting it wrong shows the user garbage data.
4. **Non-reversibility of bad rows.** If a user's label contains `__` and the client-side sanitizer misses an edge case, the prepended row is permanently misparsed with no recovery path short of manual SQL.

None of these matter for a small closed-beta group that tolerates occasional weirdness. All of them matter at GA scale. A dedicated nullable column is a ~10-line change plus a migration, which is trivial compared to carrying the filename-prepend convention forever.

**Client fallback while deferred (closed-beta only):** mobile prepends the user-entered label to the filename as `${sanitizedLabel}__${originalFilename}` and strips it on display. This is explicitly a beta-only workaround. If you're reviewing storage and see filenames with `__` in them, that's why. The fallback gets removed the moment the column is live.

> **Known beta-only risk in this fallback.** The worker picks an OCR pipeline by substring-matching the filename against `'lab' | 'blood' | 'test'` → lab report, `'meal' | 'food'` → meal-photo analyzer, `'aqi' | 'air'` → AQI screenshot analyzer. **Two copies of this dispatch exist**: the Bull-worker path at [services/queue.js:79-91](../../majestic-web-app-claude-apr2026/services/queue.js) and a character-for-character duplicate in the direct-mode fallback at [services/queue.js:820-833](../../majestic-web-app-claude-apr2026/services/queue.js). If Redis is down and direct-mode fires, the same misroute risk applies — the duplicate code path means "Bull is fine, so this hazard is latent" isn't true; both paths hit it identically. If a user's label contains one of those non-lab keywords (e.g. "Food sensitivity panel April"), the prepended filename will misroute to the wrong pipeline and return nonsense metrics. Mobile-side sanitization can't reliably avoid this (the keyword set is a server-internal detail the client doesn't know about). Mitigations during closed beta: (a) keep the beta pool small, (b) tell testers to prefer labels like "CBC March" / "Lipid panel" / just the date, (c) treat this as one more reason Tier 3 is a GA blocker — the fallback is not safe at public scale. Once the column lands and the label is stripped out of the filename, this risk disappears on both paths.

**Gate for Tier 3:** must ship before public GA. The column is committed — not indefinitely deferrable.

---

## Production failure modes the code diff alone does not eliminate

These are runtime/operational hazards that will still bite even when every file in this PR is correct. Ship with awareness, not code changes here unless called out.

- **Bull auto-retry (`attempts: 3, backoff: 'exponential'` at [queue.js:772-773](../../majestic-web-app-claude-apr2026/services/queue.js))** replays the entire job on any thrown error, including the paid OpenAI call at [queue.js:82-91](../../majestic-web-app-claude-apr2026/services/queue.js). **Pre-Tier-2**, OCR can return a different date on each attempt → the 3-column pre-SELECT at [queue.js:330-334](../../majestic-web-app-claude-apr2026/services/queue.js) misses → duplicate rows in `metrics` with different `test_date` values for the same `upload_id`. **Post-Tier-2**, user-picked `test_date` is stable across attempts → dedup holds. Tier 2 silently fixes a latent auto-retry duplication bug beyond its stated goal. No code change required for this benefit; it falls out of the existing change.
- **Redis memory pressure amplified by Tier 1.** The Bull payload at [routes/uploads.js:95-101](../../majestic-web-app-claude-apr2026/routes/uploads.js) includes `fileData` as base64, and Bull retains `removeOnComplete: 50, removeOnFail: 20` ([queue.js:774-775](../../majestic-web-app-claude-apr2026/services/queue.js)) — up to 70 completed/failed job records, each carrying the full payload. With the 10 MB cap, worst-case Redis retention from uploads was ~70 × 14 MB ≈ 1 GB; the Tier 1 bump to 25 MB raises the ceiling to ~70 × 34 MB ≈ 2.4 GB. If Redis hits `maxmemory`, default `allkeys-lru` eviction **silently drops in-flight Bull job state** — uploads stick at `processing_status='pending'` forever (same user-visible symptom as the SIGTERM case above) with no error anywhere to page on. **One-line mitigation:** tighten `removeOnComplete: 50` → `removeOnComplete: 0` in the same PR as the file-size bump. Completed Bull records are not read by anything in this codebase (Postgres has the authoritative upload history); retaining them costs Redis without providing any feature. If you'd rather keep a small audit buffer, `removeOnComplete: { count: 5, age: 3600 }` caps both dimensions. `removeOnFail` can stay higher since the payload is already smaller once metrics are saved and an ops engineer might want to inspect failures. Check the Redis `maxmemory` and `maxmemory-policy` settings on the production instance before shipping Tier 1.
- **No SIGTERM handler in [server.js](../../majestic-web-app-claude-apr2026/server.js)** (confirmed by grep — no `process.on('SIGTERM')`, no `server.close()`). During a Replit redeploy, in-flight uploads are killed mid-request: multer temp files orphan in `uploads/`, and any row inserted at [routes/uploads.js:80](../../majestic-web-app-claude-apr2026/routes/uploads.js) whose `queueService.addJob` didn't complete sits at `processing_status='pending'` forever (mobile polls indefinitely; the retry endpoint's `WHERE processing_status='failed'` clause at [routes/uploads.js:241](../../majestic-web-app-claude-apr2026/routes/uploads.js) won't match). Tier 1's 25 MB bump widens this window — bigger files = longer uploads = more likely to overlap a deploy. Mitigation (out of scope for this PR, but track as an ops follow-up): (a) add a SIGTERM handler that drains the HTTP server and flushes the multer tmpdir, (b) add a periodic reaper that transitions long-stuck `'pending'` rows to `'failed'` so the retry endpoint can see them, or (c) widen the retry endpoint to accept `'pending'` rows older than N minutes. Mobile-side concern: the poll must eventually give up on a stuck row (timeout + user-facing "upload seems stuck, try again" UI) rather than loop forever.

---

## What's explicitly NOT in this PR bundle

Do not include any of these — they're deferred to later milestones or not needed for the mobile launch:

- **`collected_at` datetime column.** Mobile dropped the time-of-day field entirely. Server only stores a date. Revisit when/if a real datetime is needed.
- **Per-metric status on `GET /api/uploads/:id`** (`'auto_saved'` vs `'pending_review'`). Mobile reads from `pending_metric_suggestions` separately via the existing endpoints; no change needed.
- **Rate limit changes.** Current `/api/uploads` cap of 5/hr/user is fine. Mobile surfaces the 429 with a friendly message.
- **DICOM / imaging mimetype acceptance.** Out of scope for the entire Lab Results milestone — belongs to a future imaging-studies feature with its own schema.
- **Unifying `/api/uploads` and `/api/ingestFile`.** They serve different flows (async/queued vs sync/inline) and mobile depends on the async path for polling. Leave both alone.

---

## Verification checklist (for the web PR)

**Happy-path:**
- [ ] Tier 1 — POST a 20 MB PDF via curl → 200, row created with `processing_status='pending'`.
- [ ] Tier 1 — POST with `upload_type=mobile` → row persists `'mobile'`.
- [ ] Tier 1 — POST with no `upload_type` → row defaults to `'manual'` (unchanged web behavior).
- [ ] Tier 2 — POST with `test_date=2025-03-12` → **tail the worker log** to confirm `testDate` is unpacked from `job.data`; wait for the job to finish and verify the resulting rows in `metrics.test_date` reflect `2025-03-12`. (The POST 200 alone does **not** prove the worker received it.)
- [ ] Tier 3 — migration runs cleanly on a populated database; existing rows get `NULL`.
- [ ] Tier 3 — POST with `lab_test_name=Quest CBC April` → value appears in `GET /api/uploads` and `GET /api/uploads/:id` responses as a sibling of `filename` (both fields present).

**Rejection paths (tests the new validators actually reject):**
- [ ] Tier 1 — POST a 26 MB PDF → 413 `Payload Too Large` (proves the limit is at 25 MB, not higher).
- [ ] Tier 1 — POST with `upload_type=admin-cli` (unknown) → row persists `'manual'` (coerced by the allow-list), not `'admin-cli'`.
- [ ] Tier 1 — POST a HEIC file (`image/heic` mimetype) → 415 with `code: 'UNSUPPORTED_MEDIA_TYPE'`, **not 500**. Confirms the file-filter error is translated by the handler rather than falling through to the global 500 path.
- [ ] Tier 1 — POST a JPEG under the wrong field name (e.g. `file` instead of `files`) → 400 with `code: 'LIMIT_UNEXPECTED_FILE'`, **not 500**. Proves `handleUploadError` covers the `MulterError` branch too.
- [ ] Tier 2 — POST with `test_date=yesterday` → 400 (regex rejects non-ISO).
- [ ] Tier 2 — POST with `test_date=2025-13-45` → 400 (month 13 / day 45 — rejected by the calendar round-trip check, not the regex alone).
- [ ] Tier 2 — POST with `test_date=2025-02-30` → 400 (Feb 30 — rejected by the round-trip check; bare JS `new Date()` would silently roll this to Mar 2).
- [ ] Tier 2 — POST with `test_date=2025-11-31` → 400 (Nov 31 — same rationale).
- [ ] Tier 2 — POST with no `test_date` → 200, worker falls back to AI date extraction (absent is not an error).
- [ ] Tier 3 — POST with `lab_test_name` of 201 characters → 400 with `error: 'lab_test_name must be 2–200 chars'`.
- [ ] Tier 3 — POST with `lab_test_name="   "` (whitespace only) → 200, column stored as `NULL` (not `""`, not 400).
- [ ] Tier 3 — POST with no `lab_test_name` → 200, column stored as `NULL`.
- [ ] Tier 2/3 — after any of the above 400 responses, `ls uploads/` shows **no** orphan tmp files from the rejected POSTs (proves the inline `fs.unlink` runs before the early return).

**Alternate-path coverage** (the silent-regression hazards the plan spent sections on):
- [ ] Tier 2 — direct-mode fallback: set `REDIS_URL` to an unreachable host (or just unset it) to force `queueService.isInitialized=false`, POST with `test_date=2025-03-12` → `processUploadDirectly` fires in-line → when it completes, `metrics.test_date` rows reflect `2025-03-12` (**not** the OCR-derived date). Catches the case where a dev updates the Bull path at [queue.js:99](../../majestic-web-app-claude-apr2026/services/queue.js) but forgets the direct-mode twin at [queue.js:840](../../majestic-web-app-claude-apr2026/services/queue.js). Same test with Tier 3's `lab_test_name` → confirm the column is persisted on the uploads row in this mode.
- [ ] Tier 2 — retry path: force an upload to `processing_status='failed'` (for test purposes, manually UPDATE the row), POST `/api/uploads/:id/retry` → tail the worker log to confirm `testDate` is present in the re-enqueued job payload → after the retry worker completes, `metrics.test_date` still matches the user-picked date from the original POST, not an OCR-derived value. Catches a dev forgetting the `testDate: upload.test_date` line in the retry handler.

**Deploy-sanity:**
- [ ] On the target DB, run `\d uploads` (or `SELECT column_name FROM information_schema.columns WHERE table_name='uploads'`) after the deploy completes → confirm `test_date` and `lab_test_name` appear. If they don't, the likely cause is `SKIP_DB_INIT=true` in the environment; check env vars and either unset or run the ALTERs manually against the DB.
- [ ] Warm-restart the server (second boot with the columns already present) → `initializeDatabase()` completes without error (proves `ADD COLUMN IF NOT EXISTS` is idempotent on this PG version).

**Regression / compatibility:**
- [ ] All tiers — existing web upload flow is unaffected: web doesn't send the new fields, so defaults kick in, `filename` continues to render on the dashboard, and no existing test breaks.
- [ ] Tier 3 — a pre-migration row (no `lab_test_name` column in history) is readable via `GET /api/uploads/:id` and returns `lab_test_name: null` alongside its original `filename`.

---

## Findings from the web-repo audit (branch `main-jose-replit-2026-04-18`)

The plan was cross-checked against the live source at `/Users/adil/Documents/Majestic/majestic-web-app-claude-apr2026`. Summary of what was confirmed and what had to be corrected:

**Confirmed as written:**
- [routes/uploads.js:13](../../majestic-web-app-claude-apr2026/routes/uploads.js) — `fileSize: 10 * 1024 * 1024`. Tier 1 Change 1 target is accurate.
- [routes/uploads.js:88](../../majestic-web-app-claude-apr2026/routes/uploads.js) — literal `'manual'` in the INSERT VALUES. Tier 1 Change 2 target #1 is accurate.
- File filter at [routes/uploads.js:22-26](../../majestic-web-app-claude-apr2026/routes/uploads.js) allows jpeg/png/gif/webp/pdf but **not HEIC** — confirms the mobile-side HEIC transcode is necessary, not optional.
- Rate limiter ([routes/uploads.js:31-62](../../majestic-web-app-claude-apr2026/routes/uploads.js)) is registered before `upload.array(...)` — runs on the raw request before multer parses the body, which means a 25 MB bump does not change rate-limit semantics.
- Response shape at [routes/uploads.js:127](../../majestic-web-app-claude-apr2026/routes/uploads.js) — `{ success, uploads, message }`. Mobile already reads this correctly.
- [shared/schema.js:71](../../majestic-web-app-claude-apr2026/shared/schema.js) — `uploadType: varchar('upload_type', { length: 50 }).default('manual')`, no check constraint. Allow-list validation at the app layer is the right shape (no DB migration needed for Tier 1).
- [routes/ingestFile.js:45](../../majestic-web-app-claude-apr2026/routes/ingestFile.js) uses camelCase `testDate`. Confirms the snake→camel translation in Tier 2 Change 3.
- [services/queue.js:60](../../majestic-web-app-claude-apr2026/services/queue.js) worker destructure — currently no `testDate`. Confirms Tier 2's "worker doesn't currently read a date" premise.

**Corrections applied to the plan:**
- **Tier 1 Change 2 — second hardcode at line 100.** The plan originally pointed only at line 88. [routes/uploads.js:100](../../majestic-web-app-claude-apr2026/routes/uploads.js) has a *second* literal `'manual'` inside the `queueService.addJob('process-upload', { ... })` payload. Plan now calls both out explicitly.
- **Tier 2 Change 3 — worker must prefer job-level `testDate` over OCR.** The earlier wording said the worker should "fall back to AI-extracted when testDate is absent," which is true but under-specifies the case when both are present. [services/queue.js:333,343](../../majestic-web-app-claude-apr2026/services/queue.js) currently key `metrics.test_date` off `metric.test_date` (OCR output). Without the override, a user-picked date is silently overwritten by OCR the moment OCR finds anything — defeating the point of collecting it. Plan now specifies the preference order explicitly.
- **Tier 2 scope — Tier 2 DOES now persist `test_date` on the `uploads` row** (earlier versions of this plan said it didn't). [shared/schema.js:65-77](../../majestic-web-app-claude-apr2026/shared/schema.js) has no `test_date` column on `uploads` today; Tier 2 adds one. Reason for the reversal: without the column, the retry endpoint at [routes/uploads.js:272-278](../../majestic-web-app-claude-apr2026/routes/uploads.js) has no way to recover the user's original date on re-enqueue and silently falls back to OCR — defeating the tier's purpose and creating duplicate-metric rows via the `(user_id, metric_name, test_date, upload_id)` uniqueness mismatch between the original run and the retry.

**Observations (no plan change):**
- `uploadType` is destructured at [services/queue.js:60](../../majestic-web-app-claude-apr2026/services/queue.js) but currently unused in the processor. Updating line 100 as part of Change 2 is defensive for any future code that starts reading it, not a functional fix today.
- Retry path at [routes/uploads.js:277](../../majestic-web-app-claude-apr2026/routes/uploads.js) re-reads `upload.upload_type` from the DB row when re-enqueueing — so once the INSERT at line 88 uses the real value, retries carry it through correctly with no additional change.

---

## Why three tiers instead of one PR

Bundling all four changes means mobile can't ship until every piece lands (including the migration, which is the slowest part). Splitting lets mobile go to closed beta the moment Tier 1 is in production, with documented client fallbacks covering the gaps until Tiers 2 and 3 catch up. Each tier has its own acceptable fallback, so the critical path is short.
