import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { canReviewerTransition, canStudentResubmit, validateReviewInput } from "../src/utils/reviewWorkflow.js";

test("reviewer can move pending evidence to a decision", () => {
  for (const to of ["in_review", "verified", "rejected", "changes_requested"]) {
    assert.equal(canReviewerTransition("pending", to), true, to);
  }
});

test("a verified item cannot be silently flipped to rejected (must be reopened first)", () => {
  assert.equal(canReviewerTransition("verified", "rejected"), false);
  assert.equal(canReviewerTransition("verified", "in_review"), true);
  assert.equal(canReviewerTransition("rejected", "verified"), false);
});

test("rejecting or requesting changes requires a human-readable note", () => {
  assert.match(validateReviewInput({ from: "pending", to: "rejected", note: "" })[0], /note/i);
  assert.match(validateReviewInput({ from: "in_review", to: "changes_requested", note: "short" })[0], /note/i);
  assert.deepEqual(validateReviewInput({ from: "in_review", to: "rejected", note: "Repository is a copy of a tutorial." }), []);
  assert.deepEqual(validateReviewInput({ from: "pending", to: "verified", note: "" }), []);
});

test("invalid / no-op decisions are rejected", () => {
  assert.ok(validateReviewInput({ from: "pending", to: "banana", note: "" }).length);
  assert.ok(validateReviewInput({ from: "pending", to: "draft", note: "" }).length);
  assert.ok(validateReviewInput({ from: "verified", to: "verified", note: "" }).length);
});

test("students can only resubmit rejected / changes_requested evidence (correction path)", () => {
  assert.equal(canStudentResubmit("rejected"), true);
  assert.equal(canStudentResubmit("changes_requested"), true);
  assert.equal(canStudentResubmit("verified"), false);
  assert.equal(canStudentResubmit("pending"), false);
});
