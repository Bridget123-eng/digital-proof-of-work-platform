# Demonstration script and viva preparation

## 10-minute demo (guide 3.24)
1. **Problem (1 min):** recruiters cannot tell real student work from unsupported claims or copied repos.
2. **Student:** register -> complete profile (show the completeness bar).
3. **Submit evidence** with a real GitHub repo. Show the score breakdown and a flag if the repo owner differs from the profile.
4. **Show a validation error:** submit with `javascript:alert(1)` as the link, or a weak description.
5. **Verifier (admin-created account):** open the queue; try to reject with no reason (blocked); reject with a reason.
6. **Back to the student:** notification, status, decision history; "Fix and resubmit".
7. **Verifier approves**; open **Explore** as a visitor: the project appears with "why this score?".
8. **Permission boundary:** as the student call `PATCH /api/projects/<id>/review` (403) then show `security.permission_denied` in the admin audit trail.
9. **Analytics:** admin dashboard - turnaround, approval rate, disputed rate.
10. **AI limitation:** AI is optional and advisory; kill the provider -> product unchanged. State the limits honestly (see below).

## Viva answers (grounded in this code)
1. **Evidence the problem is real?** Only what *you* collect: interview 5 users from 2 roles (recruiters, mentors) and record the baseline turnaround. The repository does not contain research evidence - bring it.
2. **Modular monolith vs microservices?** One deployable, easy to test/debug; modules (controllers, utils, services) are separable later. No proven scaling limit yet.
3. **How is turnaround computed?** Mean hours from `submittedAt` (or `createdAt`) to latest `reviewedAt` over projects with a decision (`getProjectAnalytics`; definition and denominator are returned with the number).
4. **EvidenceItem fields?** `Project`: owner, title, description, skills, links, proof files, certificates, evidenceType, visibility, analysis (score + components), verificationStatus, review fields, provenance (`repoKey`, `flags`), `submittedAt`, `resubmissionCount`. Each exists to support a rule or metric.
5. **Role and ownership enforcement?** `protect` (JWT + DB user, suspended/revoked rejected) then `authorize(roles)`; ownership checks in controllers (`getEvidenceItem` returns 404 to non-owners); every denial is audited; frontend guards are convenience only.
6. **AI provider down / invalid output?** `analyzeDescriptionWithAI` never throws; timeout, HTTP error or schema failure -> `status: fallback`; deterministic analysis is unaffected.
7. **How was AI evaluated?** 60 synthetic cases incl. prompt injection (see `AI_FEATURE_NOTE.md`). Be honest: expected labels were self-authored, not independent; AI is only advisory and not live-tested.
8. **Indexes?** `{visibility, verificationStatus, updatedAt}` (public list), `{verificationStatus, createdAt}` (queue), unique partial `{user,titleKey}` and `{user,idempotencyKey}`, `{repoKey}`, text index for queue search. `explain()` has not been run - do it before the demo.
9. **Duplicate writes / inconsistent state?** Idempotency key + unique partial indexes; compare-and-set on status changes; side effects (notification, badge) isolated so they cannot undo a decision. Not using Mongo transactions.
10. **Sensitive data and corrections?** Passwords (bcrypt), email/reset tokens (hashed), cookie sessions, emails, evidence links, and private recruiter application documents. Students can edit/resubmit/hide evidence; there is no self-service deletion/export yet. Admin and reviewer accounts currently use password-only sign-in.
11. **Tests protecting the main workflow?** 53 automated tests (authorization, review rules, scoring, AI boundary, input safety). Not covered: real-DB integration, browser E2E, accessibility, load.
12. **Largest limitation?** Authorship cannot be proven automatically (owner/duplicate checks and evidence fingerprints are signals only); no file storage/signed URLs; GitHub analysis runs inside the request; production HTTPS must be configured at the hosting edge.
