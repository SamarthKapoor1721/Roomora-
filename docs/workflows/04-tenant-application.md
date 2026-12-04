# 04 · Tenant application & documents

**Actors:** Tenant
**Code:** `backend/src/modules/applications/*` (tenant half)
**Frontend:** `frontend/src/pages/tenant/TenantBrowse.tsx`, `TenantApplications.tsx`, `TenantApplicationDetail.tsx`

---

## Full sequence

```mermaid
sequenceDiagram
  participant T as Tenant
  participant API as Backend
  T->>API: GET /tenant/rooms (browse open rooms)
  T->>API: POST /tenant/applications { roomId, ...applicant info }
  Note over API: Application created, status = DOCS_PENDING
  loop each required document
    T->>API: POST /tenant/applications/:id/documents (multipart: file + type)
  end
  T->>API: POST /tenant/applications/:id/submit
  Note over API: requires ID_PROOF + ADDRESS_PROOF + INCOME_PROOF
  Note over API: status = UNDER_AI_REVIEW → runAiScreening → OWNER_REVIEW
  API-->>T: eligibility + docVerification + summary (advisory)
```

## Step 1 — Browse `[TENANT]`

`GET /tenant/rooms?city=&minRent=&maxRent=&foodEnabled=&page=&pageSize=`

Returns only rooms open for applications (see [03](03-open-close-applications.md)).
Each row: rent, deposit, `spotsAvailable`, `roommatesLimit`, amenities, and
`food: { foodEnabled, foodCharge }` (the *effective* food setting — see [18](18-food-option.md)).

`GET /tenant/rooms/:id` — single room detail.

## Step 2 — Apply `[TENANT]`

`POST /tenant/applications`

```json
{
  "roomId": "cuid...",
  "applicantName": "Test Applicant",
  "dateOfBirth": "2000-02-29",
  "monthlyIncome": 48000,
  "employmentStatus": "Salaried full-time",
  "employerName": "Acme",
  "currentAddress": "10 Market Road, Delhi",
  "moveInDate": "2026-10-01",
  "occupants": 1,
  "hasPets": false,
  "smoker": false,
  "notes": "…",
  "foodOptIn": true
}
```

`roomId`, legal `applicantName`, ISO `dateOfBirth`, and `currentAddress` are required
for new applications. `occupants` defaults to 1, booleans to `false`. Older
applications without the new fields remain readable and need manual review when
re-screened.

Guards (`applicationsService.apply`):

| Check | Result |
| --- | --- |
| Room not found | `404` |
| `applicationsOpen === false` | `409` — "Applications are not open for this room" |
| `room.status === INACTIVE` | `409` — "This room is not available" |
| Tenant already has an **active** application for this room | `409` — one active application per room |
| Tenant already assigned to this room | `409` |
| Requested occupants exceed the available spots | `400` |
| No spots remain in the room | `409` |

The occupant dropdown uses the available spots after active households are counted, up to the room's roommate limit. The API checks availability again when the tenant saves the application and when the owner approves it.

`foodOptIn` is forced to `false` if food is not effectively enabled for the room.

**Result:** `Application` created with `status = DOCS_PENDING`, `submittedAt = now`.
A notification goes to the property owner ("New tenant application … Awaiting documents").
Audit: `application.create`.

> "Active" = status in `SUBMITTED`, `DOCS_PENDING`, `UNDER_AI_REVIEW`, `AI_COMPLETE`, `OWNER_REVIEW`.

## Step 3 — Upload documents `[TENANT]`

The tenant uploads identity, address and income proof directly from each row in
**Submit documents**. Each type requires at least one PDF. Additional PDFs can
support a required proof or be uploaded using **Add optional document**.

The file picker accepts multiple PDFs for the selected type. Each file uses the
upload route below. If an upload fails, the tenant can retry the failed and
unattempted files. Uploads, removals and screening submission serialize changes
on the application.

`POST /tenant/applications/:id/documents` — `multipart/form-data`

| Field | Value |
| --- | --- |
| `file` | a clear PDF (`application/pdf`; ≤ `MAX_UPLOAD_MB`); scanned pages use OCR |
| `type` | one of `ID_PROOF`, `ADDRESS_PROOF`, `INCOME_PROOF`, `EMPLOYMENT_LETTER`, `BANK_STATEMENT`, `PHOTO`, `OTHER` |

Upload security (`middleware/upload.ts`): PDF MIME, `.pdf` extension and file header
checks, size cap, random stored filename, client filename checked for `..` / `/`. Stored under
`uploads/application-documents/`, served read-only from `/uploads/<path>`.

Uploads are allowed in `DOCS_PENDING` or `SUBMITTED`, with a maximum of ten files.
One space is reserved for each missing required proof. Rejected uploads are
removed from storage. Documents are locked once screening starts.

`DELETE /tenant/applications/:id/documents/:docId` — allowed only **before** screening
starts (blocked once status is `UNDER_AI_REVIEW` or later).

Each document starts `verification = PENDING`; AI screening may move it to
`INCONSISTENT` ([05](05-ai-screening.md)).

## Step 4 — Submit for screening `[TENANT]`

`POST /tenant/applications/:id/submit`

| Check | Result |
| --- | --- |
| Status not `DOCS_PENDING` or `SUBMITTED` | `409` |
| Missing any of `ID_PROOF`, `ADDRESS_PROOF`, `INCOME_PROOF` | `400` — "Upload all required documents before screening. Missing: …" |

On success, the application records the actual PDF count in `plannedProofCount` for the screening report.

```
Application: DOCS_PENDING → UNDER_AI_REVIEW
runAiScreening(id)   ← workflow 05
Application: UNDER_AI_REVIEW → OWNER_REVIEW
```

Response includes the freshly created `eligibility`, `docVerification`, `summary`.
The owner is notified ("AI screening complete"). Audit: `application.submit_screening`.

## Edit / withdraw `[TENANT]`

| Endpoint | When allowed | Effect |
| --- | --- | --- |
| `PATCH /tenant/applications/:id` | status `DOCS_PENDING` or `SUBMITTED` | update applicant fields |
| `POST /tenant/applications/:id/withdraw` | any non-finalised status | `status → WITHDRAWN` |

## Tenant views

| Endpoint | Returns |
| --- | --- |
| `GET /tenant/applications?status=&page=` | list with room, eligibility summary, doc-verification summary, doc count |
| `GET /tenant/applications/:id` | full detail: room+property, documents, eligibility, docVerification, summary, assignment |

The detail page shows a progress tracker: **Applied → Documents → AI screening → Owner review → Decision**.

## Edge cases

| Situation | Result |
| --- | --- |
| Apply to a room that just closed | `409` |
| Apply twice to the same room | `409` (one active application) |
| Submit without income proof | `400`, lists what's missing |
| Upload a `.exe` / oversized file | `400` (MIME / size) |
| Remove a document after screening started | `409` |
| Owner rejects, tenant re-applies | allowed (previous is `REJECTED`, not active) |
| Tenant withdraws mid-screening | `WITHDRAWN`; owner sees it, cannot decide on it |
