# Architecture

Modular monolith (guide 3.9): one Express API, one MongoDB database, one React SPA.

```mermaid
flowchart LR
  B[React SPA] -->|/api/*  and  /api/v1/dpow/*| A[Express API]
  A --> MW[requestContext -> CORS -> JSON -> auth -> authorize]
  MW --> C[Controllers]
  C --> U[utils: scoring, reviewWorkflow, publicView, redact]
  C --> S[services: githubService, aiService]
  C --> M[(MongoDB)]
  S -->|HTTPS, 8s timeout| GH[GitHub API]
  S -.->|optional, 6s timeout, advisory| AI[AI provider]
  C --> AU[(AuditEvent - append only)]
```

## Data model

```mermaid
erDiagram
  USER ||--o| PORTFOLIO : owns
  USER ||--o{ PROJECT : submits
  PROJECT ||--o{ REVIEW_DECISION : "history"
  USER ||--o{ REVIEW_DECISION : "reviews"
  PROJECT ||--o{ BADGE : earns
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_EVENT : acts
  USER ||--o{ RECRUITER_REQUIREMENT : posts
  PROJECT { string verificationStatus string titleKey string repoKey array flags object analysis }
```

Guide entity -> collection: User -> `User`; Portfolio -> `Portfolio`; EvidenceItem / Repository / Certificate -> `Project` (`evidenceType` = repository / certificate / live_demo / case_study); VerificationRequest -> the `pending` state of a `Project`; ReviewDecision -> `ReviewDecision`; Badge -> `Badge`; AuditEvent -> `AuditEvent`. **ShareLink: not implemented.**

## Verification lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: student submits
  pending --> in_review
  pending --> verified
  pending --> rejected: note required
  pending --> changes_requested: note required
  in_review --> verified
  in_review --> rejected
  in_review --> changes_requested
  changes_requested --> pending: student resubmits
  rejected --> pending: student resubmits (appeal)
  verified --> in_review: reopened by verifier
  rejected --> in_review: reopened by verifier
```

Every transition writes a `ReviewDecision` (append-only history) and an `AuditEvent`. Concurrent reviews are resolved with a compare-and-set update (`409` for the loser).

## Scoring (guide 3.14)

`utils/scoring.js` - five weighted components stored with their explanation: completeness 15, core relevance 30, evidence strength 25, fit 20, trust & recency 10. The weights are the guide's *examples*; they must be revised from interviews/pilot data. The score only **assists** the verifier; it never approves or rejects.

## Design decisions worth defending

- *Why a modular monolith?* one deployable, easy to test and reason about; module boundaries (controllers / utils / services) allow later extraction.
- *Why deterministic scoring first?* explainable, testable, no external dependency; AI is optional and advisory.
- *Why MongoDB?* evidence items are document-shaped aggregates (links, files, analysis, GitHub snapshot). Trade-off: no multi-document transactions are used, so cross-collection side effects (badge, certificate sync, notification) are best-effort and logged on failure rather than rolled back.
