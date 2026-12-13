# Requirements traceability (guide chapter 3 -> this repository)

Status key: **Done** = implemented and covered by a test or a documented manual check, **Partial** = works but below the guide's bar, **Not done** = not implemented. Nothing below is claimed beyond that.

## Functional requirements

| ID | Requirement | Status | Where / evidence |
|----|-------------|--------|------------------|
| FR-01 | Portfolio profile | Done | `portfolioController`, `EditPortfolio.jsx`; completeness metric in `utils/completeness.js` (tested) |
| FR-02 | Evidence submission | Done | `createProject`; validation, idempotency key, duplicate title/repo protection, safe URLs (`api.test.js`, `validation.test.js`) |
| FR-03 | Repository analysis | Partial | GitHub metadata/commits/languages + owner & duplicate-repo provenance flags (`buildEvidencePackage`). Runs **inside the request** (8 s timeout), not in a background queue |
| FR-04 | Verification queue | Done | `getVerificationQueue`: status filter, text search, stable pagination, oldest-first |
| FR-05 | Reviewer workspace | Done | `reviewProject`: transition rules, required written reason for reject/changes, compare-and-set, decision history (`workflow.test.js`, `api.test.js`) |
| FR-06 | Public portfolio | Done | allow-listed view models (`utils/publicView.js`); reviewer notes / risks / flags never exposed |
| FR-07 | Badges | Done | auto-award on verification + admin management (pre-existing) |
| FR-08 | Audit trail | Done | append-only model, request id, outcome, security events for denied access and failed logins, admin endpoint with filters/cursor |

Every module validates server-side, records actor/timestamps, and audits important state changes. UI states: loading / empty / error handled on the pages touched (MyProjects, Explore, Upload); the very large `Dashboard.jsx` was **not** audited state-by-state.

## Roles and authorization (3.4)

| Rule | Status |
|------|--------|
| Student / Verifier / Recruiter / Administrator | Done (public signup creates students only; recruiter access requires admin approval of supporting documents; Verifier stored as `reviewer`, Administrator as `admin`; `mentor` is an extra read-only role) |
| Ownership or role grant for private records | Done (`getEvidenceItem`, `getProjectDecisions` return 404 to non-owners) |
| Server-side admin checks + audit | Done (`authorize()` audits every denial) |
| Public pages use allow-listed view models | Done |
| Signed / permission-checked file URLs | **Not done** - evidence is stored as external links; there is no file upload or object storage |
| Role changes, decisions, exports, destructive actions audited | Done |
| Suspended users keep history, cannot act | Partial - suspended users are blocked entirely (cannot sign in or read their own history) |

## API (3.13) - versioned alias at `/api/v1/dpow`

| Guide endpoint | Status |
|----------------|--------|
| POST `/auth/register`, `/auth/login` | Done |
| GET / PATCH `/me` | Done (PATCH allow-lists name, bio, skills, social links) |
| GET / POST `/evidenceitem`, GET / PATCH `/evidenceitem/:id` | Done (+ `/resubmit`, `/decisions`) |
| POST `/verificationrequest` | Done (drives the review workflow) |
| GET `/dashboard` | Done (role specific) |
| GET `/notifications` | Done (cursor pagination via `X-Next-Cursor`) |
| GET `/admin/audit-events` | Done |
| Standard `{data, meta, error}` envelope | Done on `/api/v1/dpow`. The existing React app still uses the legacy `/api/*` routes with their original response shapes |

## Non-functional (3.6)

| Attribute | Status | Notes |
|-----------|--------|-------|
| Security | Done / Partial | see `SECURITY_AND_RISKS.md`; signup email verification, cookie sessions with CSRF checks, and Mongo-backed shared rate limits are implemented; production HTTPS still needs deployment configuration; privileged MFA is not enabled |
| Privacy | Partial | redaction before AI; no self-service export/delete of personal data |
| Performance | Partial | indexes added; **no load test run**, no `explain()` check |
| Scalability | Partial | stateless API; no Redis, queue, or object storage |
| Reliability | Partial | idempotency keys, compare-and-set, readiness probe, graceful shutdown; **no backup/restore rehearsal done** |
| Accessibility | Partial | not audited with tooling; keyboard flow not tested |
| Observability | Partial | structured JSON request logs with request ids; no metrics/alerts |

## Analytics (3.17)

| Metric | Status |
|--------|--------|
| verification turnaround | Done (`submittedAt` -> latest `reviewedAt`, definition + denominator returned) |
| approval rate | Done |
| portfolio completeness | Done (6 checks, numerator/denominator) |
| disputed verification rate | Done (resubmissions / review decisions) |
| recruiter views | **Not done** (no view tracking) |

## Not implemented (be ready to say so in the viva)

Background job queue (Redis/BullMQ); actual file upload + signed URLs (current evidence records are external links with timestamped fingerprints); recruiter export / ShareLink; recruiter-view tracking; notification preferences; automated accessibility, E2E and load tests; production HTTPS proxy setup.
