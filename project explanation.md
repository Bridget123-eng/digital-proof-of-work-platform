# Digital Proof of Work Platform: Project Explanation

This document explains the repository as it is implemented: how a browser request travels through the React app and Express API, what each source file owns, and how the important functions fit together.

## 1. What the application does

Digital Proof of Work Platform (DPOW; the interface uses the WorkCreda name) lets students submit projects and credentials as evidence of their skills. A reviewer evaluates evidence and records a reasoned decision. Verified, public evidence can appear in a student's portfolio for recruiters to explore. Recruiters can also post skill requirements and match them to public verified work. Administrators manage accounts, recruiter access, badges, configuration, audit records, and demo data.

The implementation is a modular monolith: one React single-page application, one Express API, and one MongoDB database. External services are optional integrations for GitHub metadata, AI suggestions, SMTP email, and Cloudinary images. Recruiter application documents use MongoDB GridFS.

## 2. Start-up and request flow

```mermaid
flowchart LR
  Browser[React browser app] -->|Axios /api| Express[Express app]
  Express --> Middleware[request ID, security headers, CORS, JSON, CSRF, DB readiness]
  Middleware --> Routes[route modules]
  Routes --> Auth[authentication and role middleware]
  Auth --> Controllers[controllers]
  Controllers --> Helpers[validation, scoring, workflow, audit, notifications]
  Controllers --> Services[GitHub, AI, Cloudinary, SMTP]
  Controllers --> Mongo[(MongoDB models and GridFS)]
  Controllers --> Response[JSON response]
  Response --> Browser
```

1. `frontend/src/main.jsx` mounts React, global CSS, and `AuthProvider`.
2. `App.jsx` renders `AppRoutes.jsx`, which maps URL paths to public pages or role-protected dashboard pages.
3. A page calls the shared Axios client in `frontend/src/api/axios.js`. It uses `/api` by default (`VITE_API_URL` can override this), sends cookies, obtains a CSRF token before unsafe requests, and redirects an expired authenticated session to sign-in.
4. `backend/src/server.js` loads backend environment settings, checks the JWT secret, starts the HTTP listener, then connects MongoDB through `config/db.js`.
5. `backend/src/app.js` installs request IDs and security headers, CORS, JSON parsing, CSRF checks, health/readiness endpoints, and a database-availability guard. It mounts the route modules under `/api` and `/api/v1/dpow`.
6. A route applies authentication, role authorization, rate limiting, and object-ID validation before calling its controller.
7. The controller validates/normalizes input, reads or writes Mongoose models, calls utility/service functions, and returns JSON. Important changes also create audit events, notifications, review decisions, or badges.

The current React application calls the original `/api` routes. `/api/v1/dpow` exposes the same underlying functionality through a versioned route set and standardized response envelope.

## 3. Main user journeys

### Account and session

- Public sign-up always creates a `student`; sending a privileged role from a browser does not grant it.
- Registration sends a **Verify** button to the submitted email address. That button opens a confirmation page; only posting its one-use, expiring token marks the matching account verified. After success, the page offers **Go to login**. SMTP is required for real verification delivery.
- Login checks the password and verified/active account state, issues an HttpOnly session cookie, and records authentication activity. Unsafe browser requests include a signed double-submit CSRF token.
- Password-reset links are one-use and expire. Resetting a password revokes older sessions.
- Recruiter privileges come from an admin-approved recruiter application. Reviewer and admin access is granted administratively.

### Evidence review

1. A student submits a project/certificate/demo/case-study record. Validation requires meaningful description, skills, and a safe HTTP(S) evidence URL as appropriate.
2. The controller may inspect a GitHub repository, snapshot evidence, calculate deterministic scoring, and request optional advisory AI analysis.
3. New evidence enters `pending`; reviewers see it in the queue. A reviewer moves it to `in_review`, `verified`, `rejected`, or `changes_requested` according to the workflow rules. Rejection and change requests require an explanation.
4. A successful transition stores a `ReviewDecision` and `AuditEvent`; notifications and badge/certificate side effects are best effort. A compare-and-set update prevents two concurrent reviewers from silently overwriting one another.
5. Students can resubmit rejected or changes-requested work. Verified public evidence is exposed through allow-listed public views; private or unverified work stays out of public discovery.

Project submissions include an admin-configured academic category. Computing categories show an optional GitHub field; non-computing categories hide and clear it, and the API discards any GitHub value sent for those categories. General supporting evidence remains available to every project category: students can submit external URLs or upload up to ten PDF, Word, Excel, PowerPoint, image, ZIP, or video files (5 MB each). Uploaded files are stored in MongoDB GridFS and can be downloaded by the owner, review staff, or visitors viewing verified public work. Administrators edit categories in the Configuration workspace using one line per category: `Group | Course name | computing` or `Group | Course name | other`.

### Recruiter access

Students upload supporting company/affiliation documents and submit a recruiter application. Files are stored privately in GridFS and downloads are restricted to the applicant and admins. An admin approves/rejects the application. An approved recruiter can post a requirement and ask the platform to match it against public verified evidence.

## 4. Repository map

### Root files and documentation

| Path | Purpose |
|---|---|
| `README.md` | Product overview, quick start, environment requirements, checks, roles, and doc index. |
| `docker-compose.yml` | Local/staging MongoDB, backend, and frontend services; Mongo health gate and environment wiring. |
| `.gitignore`, `.gitattributes` | Git exclusions and line-ending policy. |
| `LICENSE` | Project license. |
| `docs/ARCHITECTURE.md` | Architecture, entities, verification lifecycle, scoring rationale. |
| `docs/API.md` | Versioned endpoint reference and security/session notes. |
| `docs/USER_MANUAL.md` | User-facing operating guide. |
| `docs/DEPLOYMENT.md` | Deployment setup and operational guidance. |
| `docs/SECURITY_AND_RISKS.md` | Security controls, assumptions, and risks. |
| `docs/AI_FEATURE_NOTE.md` | Advisory AI design and limits. |
| `docs/TEST_PLAN.md` | Test plan and expected coverage. |
| `docs/requirements-map.md` | Requirements mapped to implementation status. |
| `docs/DEMO_AND_VIVA.md` | Demonstration and defense notes. |
| `postman/`, `.postman/` | API workspace, environment, and health-check artifacts. |
| `.github/` | Repository automation/workflow configuration. |

### Backend entry points and configuration

| Path | Responsibility and connections |
|---|---|
| `backend/server.js` | Thin executable entry point importing `src/server.js`. |
| `backend/src/server.js` | Loads dotenv, validates `JWT_SECRET`, starts Express, connects Mongo, handles graceful shutdown and process errors. |
| `backend/src/app.js` | Builds the Express app, applies global middleware, registers health/readiness and API routes, handles 404 and safe centralized errors. `isDatabaseConnected()` gates API use on Mongo connectivity. |
| `backend/src/config/db.js` | Resolves Mongo URI and connects Mongoose. |
| `backend/src/config/smtp.js` | Reads/validates SMTP settings, exposes transporter/status, and can verify the connection. |

### Backend routes and middleware

Route modules translate HTTP paths into controller functions. They also declare which roles may call sensitive actions.

| Path | Route scope |
|---|---|
| `backend/src/routes/authRoutes.js` | Registration, login/logout, CSRF bootstrap, email verification/resend, password reset, current user. |
| `backend/src/routes/projectRoutes.js` | Evidence submission, certificate image, student project list, reviewer queue/decisions, analytics, public projects. |
| `backend/src/routes/portfolioRoutes.js` | Portfolio create/read/update and public profile views. |
| `backend/src/routes/systemRoutes.js` | Notifications, badges, admin audit/config/export/user management/demo seed. |
| `backend/src/routes/recruiterApplicationRoutes.js` | Application documents, application submission/status, admin review and private document download. |
| `backend/src/routes/recruiterRequirementRoutes.js` | Recruiter-only requirements and matches. |
| `backend/src/routes/v1Routes.js` | Versioned API mapping, `responseEnvelope`, and delegated controllers. |
| `backend/src/routes/systemRoutes.js` | Admin-facing system operations described above. |
| `backend/src/middleware/authMiddleware.js` | `protect` extracts/verifies session or legacy bearer token and loads a valid active user; `authorize(...roles)` gates roles and audits denials. |
| `backend/src/middleware/sessionCookies.js` | Session cookie issue/clear, CSRF cookie/signature generation, cookie parsing, constant-time comparison, unsafe-request CSRF verification, session token reading. |
| `backend/src/middleware/rateLimit.js` | `createRateLimit` applies keyed time-window limits; exported presets cover auth, login email, password reset, and verification. |
| `backend/src/middleware/requestContext.js` | Validates or creates a request ID and returns it in a response header. |
| `backend/src/middleware/envelope.js` | Wraps versioned responses as `{ data, meta, error }` and maps HTTP status to stable error codes. |
| `backend/src/middleware/validateObjectId.js` | Rejects malformed Mongo IDs before controller queries. |

### Backend controllers

| File and exported handlers | What the functions do |
|---|---|
| `controllers/authController.js`: `registerUser`, `loginUser`, `verifyEmail`, `resendVerificationEmail`, `requestPasswordReset`, `resetPassword`, `getMe`, `logoutUser`, `updateMe` | Implements student-only self-registration, credential checks and cookie sessions, email token verification, privacy-preserving resend/reset flow, password update/session revocation, current profile, logout, and allow-listed profile edits. Helpers normalize email, validate/hash tokens and passwords, assemble safe user output, and send verification mail. |
| `controllers/projectController.js`: `uploadCertificateImage`, `createProject`, `resubmitProject`, `getUserProjects`, `getProjectDecisions`, `getPublicProjects`, `getVerificationQueue`, `reviewProject`, `getReviewerAnalytics`, `getProjectAnalytics`, `listEvidenceItems`, `getEvidenceItem`, `updateEvidenceItem`, `getDashboard` | Owns evidence intake/editing, GitHub and score/AI analysis assembly, duplicate/idempotency handling, project lifecycle, reviewer queue and decisions, safe public views, role-specific dashboards, and recruiter/reviewer analytics. Helpers normalize certificate/proof files, select reviewable users, form public project output, build normalized evidence packages, read accepted input, and compute averages/time intervals. |
| `controllers/portfolioController.js`: `createPortfolio`, `getMyPortfolio`, `updatePortfolio`, `getPublicPortfolio` | Creates and edits the student's portfolio and role-appropriate profile fields; queues changed certificates for verification; returns an allow-listed profile with only verified public projects. Helpers normalize text/images/skills/certificates and compare/queue certificate changes. |
| `controllers/systemController.js`: `getNotifications`, `markNotificationRead`, `getMyBadges`, `getAuditEvents`, `listUsers`, `createAdminUser`, `updateUserRole`, `deleteUserAccount`, `resetUserAccount`, `getBadgeAwards`, `deleteBadgeAward`, `createBadgeAward`, `getSystemConfig`, `updateSystemConfig`, `getAdminOverview`, `getSystemExport`, `seedDemoData` | Implements notifications, audit browsing, admin account and role management, badges, singleton system settings, aggregate admin overview, exports, and guarded demo seeding. Internal helpers sanitize configuration and user-provided strings, serialize config, create defaults, build temporary passwords, and assemble overview statistics. |
| `controllers/recruiterApplicationController.js`: `uploadRecruiterApplicationDocument`, `createRecruiterApplication`, `getMyRecruiterApplication`, `listRecruiterApplications`, `reviewRecruiterApplication`, `downloadRecruiterApplicationDocument` | Validates and stores private proof files in GridFS, submits and serializes recruiter applications, provides applicant/admin views, records admin decisions, and streams authorized downloads. Helpers create the GridFS bucket and safe document names. |
| `controllers/recruiterRequirementController.js`: `createRequirement`, `getMyRequirements`, `getRequirementMatches` | Creates and lists a recruiter's role/skill requirements and queries/matches verified public student work. Helpers bound text, normalize skills, and escape search regex input. |

### Backend domain utilities and integrations

| Path | Functions / role |
|---|---|
| `utils/validation.js` | `validateProjectPayload` enforces evidence payload rules; `hasMeaningfulText` and `hasUrl` provide reusable checks. |
| `utils/text.js` | `normalizeText`, `normalizeStringList`, `escapeRegex`, `queryString`, `titleKey`, `clampInt`, `safeUrl` sanitize text, lists, search, pagination, duplicate keys, and URLs. |
| `utils/scoring.js` | `scoreEvidence` calculates versioned, weighted, explained evidence components; `analyzeProject` is a compatibility alias. The score assists a human reviewer and never decides verification. |
| `utils/completeness.js` | `portfolioCompleteness` evaluates profile setup checks and returns completion counts/missing tasks. |
| `utils/reviewWorkflow.js` | Defines statuses/transitions; `canReviewerTransition`, `noteRequiredFor`, `canStudentResubmit`, and `validateReviewInput` enforce workflow rules and explanatory notes. |
| `utils/evidenceSnapshot.js` | `createEvidenceSnapshot` canonicalizes and records the evidence version reviewed, so later edits/resubmissions are distinguishable. |
| `utils/publicView.js` | `toPublicAnalysis`, `toPublicCertificate`, `toPublicGithubData` build safe allow-listed public subdocuments. |
| `utils/redact.js` | `redactText` removes recognizable personal data/secrets before advisory AI content leaves the service. |
| `utils/roles.js` | Role aliases, valid roles, self-signup roles, `normalizeRole`, `isValidRole`, and `hasAnyRole`. |
| `utils/audit.js` | `createAuditEvent` writes an append-only security/business event. |
| `utils/notify.js` | `safeNotify` persists a notification without allowing notification failure to undo a completed primary operation. |
| `utils/http.js` | `sendServerError` emits a safe generic server error with request context. |
| `utils/generateToken.js` | Creates signed JWTs for supported token clients/session flow. |
| `utils/sendEmail.js` | `sendEmail` sends email via configured SMTP or returns a controlled configuration error. |
| `services/githubService.js` | Parses GitHub URLs and repository identity; fetches repository metadata, languages, and activity with bounded external requests; `analyzeGithubRepo` assembles the snapshot used in evidence scoring. |
| `services/aiService.js` | `isAiEnabled`, `validateAiOutput`, and `analyzeDescriptionWithAI` handle optional, time-bounded AI suggestions. Unsafe output is stripped/rejected, errors fall back safely, and provenance tracks model/prompt version. |
| `services/cloudinaryService.js` | `isCloudinaryConfigured` checks setup; `uploadCertificateImageToCloudinary` uploads certificate images when configured. |

### Backend models

| Model file | Stored concept and links |
|---|---|
| `models/user.js` | User identity, credentials, role, verification/account state, profile, and session/password-reset verification material. |
| `models/Project.js` | Evidence item, owner, type, source links, visibility, verification status, snapshots, score/analysis, and repository information. |
| `models/Portfolio.js` | Student portfolio/profile presentation and certificates. |
| `models/ReviewDecision.js` | Append-only reviewer decision and note history for an evidence item. |
| `models/Badge.js` | Badge definitions and user awards. |
| `models/Notification.js` | Per-user messages and read state. |
| `models/AuditEvent.js` | Append-only actor/action/outcome/request context for accountability. |
| `models/RecruiterApplication.js` | Recruiter access request, review state, and private document metadata. Binary content is in GridFS. |
| `models/RecruiterRequirement.js` | Recruiter-authored job/skill requirements. |
| `models/SystemConfig.js` | Singleton configurable platform settings. |
| `models/AdminBootstrap.js` | One-time administrator bootstrap coordination. |
| `models/RateLimitBucket.js` | Persistent rate-limit state where applicable. |

### Frontend files

| Path | Component/function and role |
|---|---|
| `frontend/src/main.jsx` | React root; loads global CSS and wraps the app in `AuthProvider` and `StrictMode`. |
| `frontend/src/App.jsx` | Root component delegating to `AppRoutes`. |
| `frontend/src/routes/AppRoutes.jsx` | `AppRoutes` maps URLs to public pages, role-protected pages, and fallback redirect. |
| `frontend/src/context/authContextValue.js` | Creates the shared `AuthContext`. |
| `frontend/src/context/AuthContext.jsx` | `AuthProvider` fetches `/auth/me` on startup, exposes `user`, `setUser`, `logout`, and loading state; logout clears local auth state. |
| `frontend/src/api/axios.js` | Shared API client, CSRF request interceptor, expired-session response interceptor, and `getApiErrorMessage`. |
| `frontend/src/components/ProtectedRoute.jsx` | Normalizes legacy role names, waits for auth initialization, redirects anonymous users, and blocks roles not allowed for a route. |
| `frontend/src/components/BackButton.jsx` | Reusable history/back navigation with a fallback route. |
| `pages/public/Home.jsx` | Public landing page and entry points into sign-up/discovery. |
| `pages/public/Explore.jsx` | Public verified-work search/list experience, backed by project discovery endpoints. |
| `pages/public/Profile.jsx` | Public portfolio route, loading an allow-listed portfolio by ID or user ID. |
| `pages/auth/Login.jsx` | Login form; calls `/auth/login`, updates auth context, and returns to requested or dashboard path. |
| `pages/auth/Register.jsx` | Student registration form; handles account creation and email-verification follow-up state. |
| `pages/auth/VerifyEmail.jsx` | Verifies the email token and offers/resends verification instructions. |
| `pages/auth/ResetPassword.jsx` | Requests a password-reset email. |
| `pages/auth/NewPassword.jsx` | Submits a reset token and new password. |
| `pages/dashboard/Dashboard.jsx` | Role-aware dashboard home, summary cards, navigation, and admin controls. Helpers normalize role/status, format initials, and select dashboard configuration. |
| `pages/dashboard/UploadProject.jsx` | Evidence submission form; collects project/certificate proof and submits to project APIs. |
| `pages/dashboard/Myprojects.jsx` | Student evidence list, `DecisionHistory` for review history, and `ResubmitPanel` for corrections/appeals. |
| `pages/dashboard/VerifiedWork.jsx` | Student's verified evidence view. |
| `pages/dashboard/EditPortfolio.jsx` | Portfolio/profile editor, including avatar fallback and profile/certificate updates. |
| `pages/dashboard/WorkspaceDetail.jsx` | Role-specific reviewer/recruiter/mentor/admin workspace views, requirement/config/analytics operations. Helpers normalize roles and statuses and initialize config forms. |
| `pages/dashboard/Notifications.jsx` | Lists and marks the current user's notifications as read. |
| `pages/dashboard/MyBadges.jsx` | Displays the current user's badges. |
| `pages/dashboard/RecruiterApplication.jsx` | Student application form; `readFile` converts supporting documents to the upload representation before submission. |
| `pages/dashboard/RecruiterApplicationReview.jsx` | Admin list/detail review controls for recruiter access applications and private supporting documents. |
| `pages/dashboard/RecruiterRequirements.jsx` | Recruiter requirement creation/list and verified-work match display. |
| `assets/dashboard-illustration.svg` | Dashboard decorative illustration. |
| `index.css` | Global Tailwind import and app-wide base styles. |
| `index.html` | Vite HTML shell and React mount node. |
| `vite.config.js`, `eslint.config.js` | Vite/React plugin setup and lint rules. |
| `Dockerfile`, `nginx.conf` | Frontend production image and static-site/API proxy configuration. |

### Tests and evaluation files

| Path | What it covers |
|---|---|
| `backend/tests/setup.js`, `helpers.js` | Test environment setup and reusable API/database helpers. |
| `backend/tests/api.test.js` | API envelopes, request context, auth/session/security behavior, route responses. |
| `backend/tests/roles.test.js` | Role aliases and public signup privilege boundaries. |
| `backend/tests/validation.test.js`, `text.test.js` | Payload, URL, text, search, and pagination validation. |
| `backend/tests/workflow.test.js` | Review transitions, required notes, resubmission, concurrent review effects. |
| `backend/tests/scoring.test.js` | Score weights, bounds, explanations, and trust signals. |
| `backend/tests/ai.test.js` | AI output validation, redaction, fallback behavior, and provenance. |
| `backend/eval/build-dataset.js`, `dataset.json`, `run-eval.js`, `results.json` | Builds/runs a repeatable scoring and AI-output evaluation corpus and records results. |

## 5. API mounts and response conventions

- `/api/auth`, `/api/projects`, `/api/portfolio`, `/api/system`, `/api/recruiter-applications`, `/api/recruiter-requirements` are the original routes used by the frontend. They retain their existing response shapes.
- `/api/v1/dpow` mounts `v1Routes.js` and adds the `{ data, meta, error }` envelope. It maps names such as `evidenceitem` to the same project controller functions.
- `/api/health` is process liveness. `/api/ready` checks the database and returns 503 when it is unavailable.
- Every request receives an `X-Request-Id`; server-side logs can use it to correlate errors without returning stack traces to the browser.

## 6. Data relationships and important constraints

- A `User` owns zero or one `Portfolio`, may own multiple `Project` records, and may receive notifications/badges.
- A `Project` has review-decision history. Each decision names its reviewer and is paired with an audit trail entry.
- Recruiter requirements belong to recruiter users. Recruiter applications belong to student applicants until approval changes their role.
- Public output is created through allow-listed serializers. A public profile should only include verified and public evidence; recruiter application documents remain private.
- `ShareLink` is not implemented. The current public profile URL is route-based, not a revocable share-token system.
- MongoDB cross-collection side effects are not transactionally rolled back. Notifications/badges/certificate synchronization are treated as best effort and logged if they fail.

## 7. Scoring and AI boundaries

`scoreEvidence` calculates a 0–100 deterministic score from completeness (15), core relevance (30), evidence strength (25), fit (20), and trust/recency (10). Each component stores its points and explanation. These are initial guide weights and should be recalibrated against real reviewer feedback. A reviewer alone decides status.

AI is disabled by default and is advisory. When enabled, text is redacted before leaving the system, responses are time-bounded and schema-checked, unsafe markup/links are removed, and provider failures fall back without blocking evidence workflows. Model and prompt version are recorded with successful output.

## 8. Local development and operational checks

Requirements and exact environment variables are listed in `README.md`, `docs/DEPLOYMENT.md`, and `docker-compose.yml`. For local development, start MongoDB, create `backend/.env`, run the backend from `backend/`, then run the Vite app from `frontend/`. Configure SMTP for account verification; Cloudinary and AI settings are optional. In Docker, the frontend is served on port 8080 and reverse-proxies API traffic to the backend.

The repository scripts are `backend`: `npm test`, `npm run eval`, `npm run eval:build`; `frontend`: `npm run lint`, `npm run build`. Keep `.env` files and real credentials out of Git.

## 9. Current verification result

At the time this explanation was prepared, `frontend` lint passed, the Vite production build passed, and the backend suite passed all 59 tests. The suite emits expected notices in an environment without SMTP configuration while checking that email-dependent flows fail safely.
