import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { SELF_SIGNUP_ROLES, hasAnyRole, isValidRole, normalizeRole } from "../src/utils/roles.js";
import { validatePassword } from "../src/controllers/authController.js";

test("verifier and administrator aliases map to stored roles", () => {
  assert.equal(normalizeRole("verifier"), "reviewer");
  assert.equal(normalizeRole("Administrator"), "admin");
  assert.equal(hasAnyRole("verifier", ["reviewer"]), true);
  assert.equal(hasAnyRole("administrator", ["admin"]), true);
});

test("public self-signup creates student accounts only; recruiter, verifier, admin and mentor access is gated", () => {
  assert.deepEqual([...SELF_SIGNUP_ROLES].sort(), ["student"]);
  for (const role of ["recruiter", "reviewer", "verifier", "admin", "administrator", "mentor"]) {
    assert.equal(SELF_SIGNUP_ROLES.includes(normalizeRole(role)), false, role);
  }
});

test("unknown roles are invalid", () => {
  assert.equal(isValidRole("superuser"), false);
  assert.equal(isValidRole("student"), true);
});

test("password policy: length, letter+number, bcrypt 72-byte cap", () => {
  assert.ok(validatePassword("short1"));
  assert.ok(validatePassword("allletters"));
  assert.ok(validatePassword("12345678"));
  assert.ok(validatePassword("a1".repeat(40)));
  assert.ok(validatePassword(["array"]));
  assert.equal(validatePassword("Correct-horse9"), null);
});
