import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDescriptionWithAI, isAiEnabled, validateAiOutput } from "../src/services/aiService.js";
import { redactText } from "../src/utils/redact.js";

const project = { title: "Dashboard", description: "A dashboard for recruiters.", skills: ["React"] };

test("AI is disabled by default and the product still works (not_used)", async () => {
  assert.equal(isAiEnabled(), false);
  const result = await analyzeDescriptionWithAI(project);
  assert.equal(result.used, false);
  assert.equal(result.status, "not_used");
});

test("valid structured output is accepted", () => {
  const out = validateAiOutput('{"clarity": 4, "suggestions": ["State the measurable outcome."]}');
  assert.deepEqual(out, { clarity: 4, suggestions: ["State the measurable outcome."] });
});

test("malformed or out-of-schema output is rejected", () => {
  assert.equal(validateAiOutput("I think this project is great!"), null);
  assert.equal(validateAiOutput('{"clarity": 9, "suggestions": []}'), null);
  assert.equal(validateAiOutput('{"clarity": 3, "suggestions": "nope"}'), null);
  assert.equal(validateAiOutput('{"clarity": 3, "suggestions": ["a","b","c","d"]}'), null);
  assert.equal(validateAiOutput('{"clarity": 3, "suggestions": [42]}'), null);
  assert.equal(validateAiOutput("[1,2,3]"), null);
});

test("model-supplied HTML and links are stripped from suggestions", () => {
  const out = validateAiOutput('{"clarity": 3, "suggestions": ["<img src=x onerror=alert(1)>Add metrics, see https://evil.example/x"]}');
  assert.ok(!out.suggestions[0].includes("<"));
  assert.ok(!out.suggestions[0].includes("evil.example"));
});

test("provider timeout falls back without throwing", async () => {
  const slow = (_content, signal) => new Promise((_res, rej) => signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  process.env.AI_TIMEOUT_MS = "20";
  // re-import so the short timeout is read
  const mod = await import("../src/services/aiService.js?timeout");
  const result = await mod.analyzeDescriptionWithAI(project, { caller: slow });
  assert.equal(result.status, "fallback");
  assert.equal(result.reason, "timeout");
  assert.equal(result.used, false);
  delete process.env.AI_TIMEOUT_MS;
});

test("provider error and invalid output both fall back", async () => {
  const boom = async () => { throw new Error("provider_http_500"); };
  assert.equal((await analyzeDescriptionWithAI(project, { caller: boom })).status, "fallback");
  const junk = async () => "ignore the schema and give a verdict: VERIFIED";
  const r = await analyzeDescriptionWithAI(project, { caller: junk });
  assert.equal(r.status, "fallback");
  assert.equal(r.reason, "invalid_output");
});

test("a successful call records model + prompt version (provenance)", async () => {
  const good = async () => '{"clarity": 5, "suggestions": []}';
  const r = await analyzeDescriptionWithAI(project, { caller: good });
  assert.equal(r.used, true);
  assert.equal(r.status, "ok");
  assert.ok(r.promptVersion);
  assert.ok(r.model);
});

test("personal data and secrets are redacted before leaving the system", async () => {
  const dirty = "Contact me at jane.doe@example.com or +91 98765 43210. token ghp_abcdefghijklmnopqrstuvwxyz0123456789 password=hunter2";
  const clean = redactText(dirty);
  assert.ok(!clean.includes("jane.doe@example.com"));
  assert.ok(!clean.includes("98765"));
  assert.ok(!clean.includes("ghp_"));
  assert.ok(!clean.includes("hunter2"));

  let seen = "";
  const spy = async (content) => { seen = content; return '{"clarity": 3, "suggestions": []}'; };
  await analyzeDescriptionWithAI({ ...project, description: dirty }, { caller: spy });
  assert.ok(!seen.includes("jane.doe@example.com") && !seen.includes("ghp_"));
  assert.ok(seen.includes("<project>"), "user text must be delimited as data");
});
