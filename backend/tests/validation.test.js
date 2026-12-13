import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { validateProjectPayload } from "../src/utils/validation.js";
import { DEFAULT_ACADEMIC_CATEGORIES } from "../src/utils/academicCategories.js";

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

test("non-computing courses ignore a hidden GitHub value when another proof file is attached", () => {
  const result = validateProjectPayload({
    title: "Business Process Redesign",
    description: goodDescription,
    skills: ["Research", "Communication", "Planning"],
    academicCategory: "BBA",
    githubLink: "not-a-valid-github-url",
    proofFiles: [{ fileId: "uploaded-proof-id", type: "document" }],
  }, { academicCategories: DEFAULT_ACADEMIC_CATEGORIES, requireAcademicCategory: true });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("a computing student may omit GitHub and submit an external evidence link", () => {
  const result = validateProjectPayload({
    title: "Computing Project",
    description: goodDescription,
    skills: ["Python", "Data Science", "Research"],
    academicCategory: "B.Tech Computer Science and Engineering (CSE)",
    githubLink: "",
    proofFiles: [{ url: "https://example.com/project-report.pdf" }],
  }, { academicCategories: DEFAULT_ACADEMIC_CATEGORIES, requireAcademicCategory: true });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("new project submissions must choose a configured academic category", () => {
  const result = validateProjectPayload({
    title: "Course Project",
    description: goodDescription,
    skills: ["Research", "Writing", "Planning"],
    proofFiles: [{ url: "https://example.com/report.pdf" }],
  }, { academicCategories: DEFAULT_ACADEMIC_CATEGORIES, requireAcademicCategory: true });
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /academic category/i);
});
