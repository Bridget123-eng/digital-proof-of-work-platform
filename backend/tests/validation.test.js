import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { validateProjectPayload } from "../src/utils/validation.js";

const goodDescription =
  "This project tracks student skill growth, recruiter feedback, and verified outcomes with a clear dashboard, audit trail, and actionable recommendations for reviewers and employers.";

test("rejects submissions without meaningful evidence", () => {
  const result = validateProjectPayload({ title: "App", description: "A short description", skills: ["React"] });
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /title/i);
  assert.match(result.errors.join(" "), /evidence/i);
});

test("accepts a well-formed project submission", () => {
  const result = validateProjectPayload({
    title: "Portfolio Analytics",
    description: goodDescription,
    skills: ["React", "Node.js", "MongoDB"],
    githubLink: "https://github.com/example/portfolio-analytics",
    liveLink: "https://demo.example.com",
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("javascript: and data: links are NOT accepted as evidence (stored-XSS guard)", () => {
  const result = validateProjectPayload({
    title: "Portfolio Analytics",
    description: goodDescription,
    skills: ["React", "Node.js", "MongoDB"],
    githubLink: "javascript:alert(1)",
    liveLink: "data:text/html,<script>alert(1)</script>",
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /evidence/i);
});

test("requires at least three skills and a 20-word description", () => {
  const result = validateProjectPayload({
    title: "Portfolio Analytics",
    description: "Too short to be useful",
    skills: ["React", "Node"],
    githubLink: "https://github.com/a/b",
  });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 2);
});
