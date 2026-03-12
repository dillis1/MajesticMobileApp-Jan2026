# Mobile → Web Signals Sync API

## Auth

**POST /api/auth/login** — Body: `{ "email", "password" }`. Returns `{ "success": true, "token", "user": { "id", "email", "name", "avatar_url" } }`. 401 on bad credentials.

**POST /api/auth/signup** — Body: `{ "email", "password", "name" }`. Returns same as login. 400 if email in use.

**GET /api/auth/me** — Requires `Authorization: Bearer <token>`. Returns `{ "id", "email", "name", "avatar_url" }`. 401 if expired.

Token expiry: 7 days. On 401 → clear token, show sign-in on Profile.

---

## POST /api/mobile/signals/sync

Requires `Authorization: Bearer <token>`.

### Request body

| Field       | Type                | Required | Description                                                                |
| ----------- | ------------------- | -------- | -------------------------------------------------------------------------- |
| synced_at   | ISO 8601 UTC string | Yes      | Timestamp of this request. Echoed back as `last_synced_at`.                |
| sync_id     | string (UUID)       | No       | Idempotency key. Duplicate `sync_id` → 200 with `points_written: 0`.      |
| since       | ISO 8601 UTC string | No       | Only send data on/after this date. Omit on first sync.                     |
| source      | string              | No       | e.g. `"ios"`.                                                              |
| app_version | string              | No       | e.g. `"1.0.0"`.                                                           |
| signals     | object              | Yes      | Keys = signal type names. Values = arrays (or object for `majestic_age`).  |

### Signal types

**sleep** — `[ { date, score?, total_minutes?, core_min?, deep_min?, rem_min? } ]`

**readiness** — `[ { date, score } ]`

**stress** — `[ { date, score } ]`
- One record per 15-minute stress window where `stressScore >= 50`
- Multiple records per date is expected
- `score`: the stress score for that window (integer, 50–100)

**vo2max** — `[ { date, value } ]`
- One entry per date (deduplicate: latest valid per date)

**symptom_radar** — `[ { date, status, radar_score? } ]`
- `status`: `"minor_signs_detected"` | `"major_signs_detected"` only (omit `no_signs` days)
- `radar_score`: include only when non-null

**plan** — `[ { week_start, zone1, zones2to3, zones4to5, strength, steps, planned? } ]`
- One object per week (this week + last week only)
- `planned`: `{ zone1?, zones2to3?, zones4to5?, strength?, steps? }` (from weekly target snapshots)
- `WeeklyTargets.stepsPerWeek` mapped to `steps`

**majestic_age** — `{ points: [ { date, age_years } ], current_pace_of_aging }`
- `current_pace_of_aging`: number (from `paceResult.pace`)
- `points`: historical biological age; builds over time

All dates are YYYY-MM-DD (local timezone).

### Success (200)

```json
{ "last_synced_at": "<ISO 8601>", "points_written": 0, "points_skipped": 0 }
```

Store `last_synced_at`; send as `since` on next sync.

### Errors

| Status | When |
| ------ | ---- |
| 400    | Bad request (missing fields, invalid format). Body: `{ "error": "..." }`. |
| 401    | Expired/missing token. Clear token, show sign-in. |
| 500    | Server error. Retry later; do not update `last_synced_at`. |

### Incremental sync

- First sync: omit `since`; send all available history.
- Later syncs: `since` = `last_synced_at` from previous response. Server upserts by `(user_id, signal_type, date)`.
