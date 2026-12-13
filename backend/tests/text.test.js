import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { clampInt, escapeRegex, queryString, safeUrl, titleKey } from "../src/utils/text.js";

test("safeUrl only allows http(s) and rejects credentials / script schemes", () => {
  assert.equal(safeUrl("https://github.com/a/b"), "https://github.com/a/b");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html;base64,AAAA"), "");
  assert.equal(safeUrl("file:///etc/passwd"), "");
  assert.equal(safeUrl("https://user:pass@evil.example"), "");
  assert.equal(safeUrl("not a url"), "");
  assert.equal(safeUrl("https://x.example/" + "a".repeat(600)), "");
});

test("escapeRegex neutralises ReDoS / regex injection input", () => {
  const evil = "(a+)+$";
  const re = new RegExp(escapeRegex(evil), "i");
  assert.equal(re.test("(a+)+$"), true);
  assert.equal(re.test("aaaaaaaaaaaaaaaaaaaaaaaa!"), false);
  assert.doesNotThrow(() => new RegExp(escapeRegex("[unclosed")));
});

test("queryString rejects arrays and objects (NoSQL operator injection)", () => {
  assert.equal(queryString({ $ne: "x" }), "");
  assert.equal(queryString(["a", "b"]), "");
  assert.equal(queryString("  react  "), "react");
});

test("clampInt bounds and falls back", () => {
  assert.equal(clampInt("5000", { min: 1, max: 60, fallback: 24 }), 60);
  assert.equal(clampInt("abc", { min: 1, max: 60, fallback: 24 }), 24);
  assert.equal(clampInt("-3", { min: 1, max: 60, fallback: 24 }), 1);
});

test("titleKey normalises case and whitespace for duplicate detection", () => {
  assert.equal(titleKey("  My   Project "), titleKey("my project"));
});
