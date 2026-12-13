# Security, privacy and risk register

## Defects found in the original code and how they were fixed

| # | Severity | Problem | Fix |
|---|----------|---------|-----|
| 1 | **Critical** | Privileged-role self-registration could allow self-approval | Public signup always creates students; reviewer/admin roles are admin-controlled, and recruiter role requires an approved, audited document application |
| 2 | **High** | Recruiter access could be granted without organization or employment evidence | Applications require organization details, company identity proof, and employment/affiliation proof; only an admin can approve |
| 3 | High | Bootstrap admin: an unverified `ADMIN_EMAILS` address could be claimed during signup | Public signup creates a student only; promotion happens after mailbox verification and a Mongo `_id` lock allows one bootstrap claim |
| 4 | High | Stored XSS: any string accepted as `githubLink` / `liveLink` / certificate URL, rendered in `href` (`javascript:`) | `safeUrl()` allows only http(s), no credentials; applied to projects, certificates, portfolio, profile |
| 5 | High | Demo seed creates accounts (incl. admin) with a published password | blocked in production unless `ALLOW_DEMO_SEED=true` |
| 6 | High | Regex built from raw query input (ReDoS + `?skill[$ne]=x` operator injection) in public search | `escapeRegex`, `queryString` (strings only), length caps |
| 7 | High | Password reset relied on short numeric codes | 256-bit random, single-use reset links are stored hashed and expire; reset revokes existing sessions |
| 8 | Medium | Account enumeration (suspended -> 403, mail failure -> 503 for real accounts, timing on login) | generic responses, dummy bcrypt compare |
| 9 | Medium | Every 500 returned `error.message` (Mongo internals, paths) | `sendServerError` returns a generic message + request id; details only in server log |
| 10 | Medium | Weak temp passwords from `Math.random()`; password min 6 | `crypto.randomBytes`; policy 8-72 chars, letter + number |
| 11 | Medium | Public portfolio leaked reviewer notes and internal analysis risks | allow-listed public views |
| 12 | Medium | Any logged-in user could create a Portfolio document; `reviewer-analytics` had no role check | role guards |
| 13 | Medium | Review had no lifecycle rules (verified -> rejected silently), no required reason, lost-update race, UI auto-filled the "reason" | transition table, required note, compare-and-set, `ReviewDecision` history, UI requires a typed reason |
| 14 | Medium | Rejected evidence was a dead end (no correction/appeal path) | `/resubmit` + history UI |
| 15 | Medium | Notification / badge failure could break the review response | side effects isolated and logged |
| 16 | Low | Invalid ids returned 500; malformed JSON returned a stack-style error | 400 with clear message |
| 17 | Low | Audit trail editable; no request id; denied access not recorded | append-only hooks, request id, `security.permission_denied` events |
| 18 | Low | Admin could demote/suspend the last admin | guard |
| 19 | Low | `Explore` showed `metadata.commits` (field never existed) | uses `activity.length` |
| 20 | Low | `JWT_SECRET` could be missing/weak, port auto-hop in production, no graceful shutdown | startup validation, fixed port in production, SIGTERM handling |

## Residual risks (not fixed)

- Recruiter documents are stored in MongoDB GridFS and only exposed by authenticated owner/admin downloads; production MongoDB access controls and encryption-at-rest remain deployment responsibilities.
- Administrator and reviewer accounts currently use password-only sign-in; authenticator MFA is not enabled.
- Evidence manifests fingerprint the submitted fields and captured GitHub metadata; they do not prove authorship or freeze the linked repository. Evidence is still external links rather than uploaded files.
- The Docker sample exposes the frontend over HTTP. Production needs HTTPS termination at a reverse proxy or hosting layer.
- The shared rate-limit buckets are stored in MongoDB. Monitor their TTL index and database availability; requests fail closed in production if the shared limiter is unavailable.
- The email allow-list bootstrap remains a sensitive one-time mechanism. Protect the mailbox and remove `ADMIN_EMAILS` after the initial admin is established.
- Dependencies were not audited offline here; CI runs `npm audit`.

## Project-specific risk register (guide 3.16.1)

| Risk | Likelihood / impact | Preventive control | Detection signal (owner) | Correction / appeal path |
|------|--------------------|--------------------|--------------------------|--------------------------|
| Automated checks cannot prove authorship | High / High | repo-owner vs declared GitHub profile, duplicate-repo detection, fork flag; score only assists a human | `flags` on the project (`owner_mismatch`, `duplicate_repo_other_user`) shown in the queue (Quality lead) | verifier asks for commit evidence with `changes_requested`; student resubmits with an explanation |
| Uploaded evidence may expose private data | Medium / High | external links only (no stored files); redaction before AI; public view allow-list; reviewer notes never public | audit `project.updated`, manual review of public items (Admin) | student sets visibility to private at any time (PATCH) |
| Reviewers apply inconsistent standards | Medium / Medium | required written reason; criteria listed in system config; decision history | disputed-verification rate and approval-rate per reviewer (Admin dashboard) | student resubmission re-opens review; admin can reassign verifier |
| Account takeover | Medium / High | bcrypt, 8+ char policy, per-account + per-IP rate limits, reset-attempt cap, session revocation | `user.login_failed` audit events | admin account reset (revokes sessions) |
| AI misuse / prompt injection | Medium / Medium | advisory only, redaction, delimited input, strict schema, timeout + fallback | evaluation set + `aiAssist.status` | fallback to deterministic analysis |
