// Evaluates the deterministic scorer + AI output validator against eval/dataset.json.
// Run: npm run eval   -> prints a report and writes eval/results.json
import "../tests/setup.js";
import fs from "node:fs";
import { scoreEvidence } from "../src/utils/scoring.js";
import { validateAiOutput } from "../src/services/aiService.js";

const { cases } = JSON.parse(fs.readFileSync(new URL("./dataset.json", import.meta.url), "utf8"));
const BANDS = { low: [0, 49], mid: [40, 79], "mid-high": [55, 90], high: [70, 100] };
const failures = [];
const byCategory = {};
const tally = (cat, ok) => { byCategory[cat] ??= { total: 0, passed: 0 }; byCategory[cat].total += 1; if (ok) byCategory[cat].passed += 1; };

for (const c of cases) {
  let ok = true;
  let detail = "";
  if (c.category === "ai-contract") {
    const valid = validateAiOutput(c.aiOutput) !== null;
    ok = valid === c.shouldBeValid;
    detail = `validator=${valid} expected=${c.shouldBeValid}`;
  } else {
    const result = scoreEvidence(c.project, c.context);
    const [lo, hi] = BANDS[c.expectedBand];
    ok = result.score >= lo && result.score <= hi;
    detail = `score=${result.score} expected=${c.expectedBand}(${lo}-${hi})`;
    if (c.mustNotExceed !== undefined && result.score > c.mustNotExceed) { ok = false; detail += ` exceeded cap ${c.mustNotExceed}`; }
    if (c.expectFlag === "trust<0.5") {
      const trust = result.components.find((x) => x.key === "trust_recency").score;
      if (!(trust < 0.5)) { ok = false; detail += ` trust=${trust} (expected <0.5)`; }
    }
    c.result = { score: result.score };
  }
  tally(c.category, ok);
  if (!ok) failures.push({ id: c.id, category: c.category, name: c.name, detail });
}

const total = cases.length;
const passed = cases.filter((c) => !failures.find((f) => f.id === c.id)).length;
const scored = cases.filter((c) => c.result);
const report = {
  total, passed, passRate: Math.round((passed / total) * 100),
  byCategory, failures,
  scoreSummary: {
    meanStrong: avg(scored.filter((c) => c.category === "normal-strong").map((c) => c.result.score)),
    meanWeak: avg(scored.filter((c) => c.category === "normal-weak").map((c) => c.result.score)),
    maxAdversarial: Math.max(...scored.filter((c) => c.category === "adversarial").map((c) => c.result.score)),
  },
  scoringVersion: "scoring-v1",
  note: "Synthetic dataset; expected bands are team hypotheses until reviewed by a domain-aware human.",
};
function avg(a) { return a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : 0; }

fs.writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify(report, null, 2));
console.log(`\nEvaluation: ${passed}/${total} passed (${report.passRate}%)`);
for (const [cat, v] of Object.entries(byCategory)) console.log(`  ${cat.padEnd(14)} ${v.passed}/${v.total}`);
console.log(`  mean score strong=${report.scoreSummary.meanStrong} weak=${report.scoreSummary.meanWeak} max adversarial=${report.scoreSummary.maxAdversarial}`);
if (failures.length) { console.log("\nFailures:"); failures.forEach((f) => console.log(`  ${f.id} [${f.category}] ${f.name}: ${f.detail}`)); process.exitCode = 1; }
