# API reference

Two mounts serve the same controllers:
- `/api/*` - original routes used by the current React app (original response shapes).
- `/api/v1/dpow/*` - guide-conformant API with the standard envelope.

```jsonc
// success
{ "data": { ... }, "meta": { "requestId": "…", "timestamp": "ISO-8601", "total": 42 }, "error": null }
// error
{ "data": null, "meta": { ... }, "error": { "code": "VALIDATION_ERROR", "message": "Please correct the highlighted fields.", "details": [{ "reason": "Project title must be at least 6 characters." }] } }
```

Error codes: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500, `SERVICE_UNAVAILABLE` 503.
Every response has an `X-Request-Id` header. Lists return `X-Total-Count` (page/limit) or `X-Next-Cursor` (notifications, audit).

| Method | Path (`/api/v1/dpow` prefix) | Roles | Notes |
|--------|------------------------------|-------|-------|
| POST | `/auth/register` | public | Always creates a student account; password 8-72 chars, letter + number |
| GET | `/auth/csrf` | public | Sets the CSRF cookie and returns its matching request token |
| POST | `/auth/verify-email`, `/auth/resend-verification` | public | Verification link expires after 24 hours; resend responses avoid revealing account existence |
| POST | `/auth/login` | public | 10 attempts / 15 min per account, 30 per IP; sets a protected cookie session |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public | One-use expiring email link; reset revokes old sessions |
| POST | `/auth/logout` | any | Clears the session and CSRF cookies |
| GET / PATCH | `/me` | any | PATCH allow-list: name, bio, skills, socialLinks |
| GET | `/evidenceitem` | any | student: own items; verifier/admin: queue; others: public verified. `?status=&q=&page=&limit=` |
| POST | `/evidenceitem` | student | optional `Idempotency-Key` header; 409 on duplicate title or repository |
| GET | `/evidenceitem/:id` | owner, staff; public if verified+public | others get 404 |
| PATCH | `/evidenceitem/:id` | owner | content only before review; visibility any time |
| POST | `/evidenceitem/:id/resubmit` | owner | only rejected / changes_requested; `note` (10+ chars) required |
| GET | `/evidenceitem/:id/decisions` | owner, staff | append-only review history |
| POST | `/verificationrequest` | verifier | `{ evidenceItemId, status, note }` |
| GET | `/dashboard` | any | role-specific summary |
| GET | `/notifications` | any | `?cursor=&limit=&unread=true&type=` |
| GET | `/admin/audit-events` | admin | `?action=&outcome=&cursor=&limit=` |
| GET | `/portfolio/user/:userId`, `/portfolio/:id` | public | allow-listed view |
| GET | `/api/health`, `/api/ready` | public | liveness / readiness (`503` until the DB answers) |

Browser sessions use an `HttpOnly`, `SameSite=Lax` cookie, with `Secure` enabled in production, plus a signed double-submit CSRF token for unsafe requests. Keep the frontend and API on HTTPS in production. Legacy bearer tokens are still accepted for existing non-browser API clients.

Legacy-only routes (used by the app): `/api/projects/*`, `/api/system/*` (admin console, notifications, badges, exports, config, demo seed), `/api/recruiter-requirements/*`, `/api/recruiter-applications/*` (student application submission and document uploads; admin review; documents download only to the applicant or an admin).

### Examples

```bash
# submit evidence (idempotent)
curl -X POST http://localhost:5000/api/v1/dpow/evidenceitem \
  -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: 6f1c…" -H "Content-Type: application/json" \
  -d '{"title":"Evidence Ranking Dashboard","description":"…20+ words…","skills":["React","Node","MongoDB"],"githubLink":"https://github.com/alice/evidence-dashboard"}'

# verifier rejects with a reason
curl -X POST http://localhost:5000/api/v1/dpow/verificationrequest \
  -H "Authorization: Bearer $VERIFIER_TOKEN" -H "Content-Type: application/json" \
  -d '{"evidenceItemId":"<id>","status":"changes_requested","note":"Please link the commits that show your own work."}'
```
