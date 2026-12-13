# AI feature note (model card)

**Feature:** project description analysis. **Status:** optional, **off by default** (`AI_ENABLED=false`).

## What it does
Reads the student's title, skills and description (after redaction) and returns `{clarity: 1-5, suggestions: [<=3 short strings]}` to help the student explain the problem, approach and outcome. Shown to the student as *advisory writing suggestions*.

## What it must never do
Change the score, change a status, approve/reject, or judge honesty. The evidence **score is deterministic** (`utils/scoring.js`); a verifier makes every decision. This satisfies the guide's "no fully autonomous high-impact decisions".

## Safeguards (guide 3.15.2)
| Step | Implementation |
|------|---------------|
| Permission to process | only the submitting student's own text, sent on their submit |
| Remove personal / secret data | `utils/redact.js` (emails, phones, tokens, passwords, credentialed URLs) |
| Versioned prompt | `PROMPT_VERSION = desc-analysis-v1`; user text wrapped in `<project>` tags and declared untrusted |
| Timeouts / limits / cost | 6 s timeout, `max_tokens` 300, 2000-char input cap, single call per submission |
| Strict schema validation | `validateAiOutput` rejects anything but the exact shape; strips HTML and links |
| Domain rules after the model | AI output never feeds scoring or status |
| Provenance | `analysis.aiAssist` + `analysis.model`, prompt version, timestamp |
| Limitations + fallback | UI says "advisory only"; any failure -> `status: fallback`, product continues |

## Evaluation (`npm run eval`)
60 **synthetic** cases (20 strong, 10 weak, 6 edge incl. Hindi text, 8 prompt-injection, 6 provenance/copied-work, 10 AI-output-contract). Result when generated: 60/60.

**Read this result critically:** the expected bands were written by the same author as the scorer, from the same rubric, so a pass shows the code matches the rubric - it is *not* independent validation that the score matches what verifiers would decide. Before the pilot: (1) have a domain-aware reviewer re-label the cases, (2) add real anonymised examples, (3) compare scores with actual verifier decisions, (4) check results across student groups.

The live AI call (`aiService.js`) is unit-tested with injected providers only. It has **not** been run against a real provider in this build.

## Known failure modes
Short but excellent work scores low; heavily commented tutorials score high; private repositories cannot be verified (flagged, not penalised heavily); the model may suggest generic advice.
