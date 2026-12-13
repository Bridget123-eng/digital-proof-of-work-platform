import { startApp, tokenFor, fakeUser } from "./helpers.js";
import test, { before, after, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/user.js";
import Project from "../src/models/Project.js";
import Notification from "../src/models/Notification.js";
import Badge from "../src/models/Badge.js";
import Portfolio from "../src/models/Portfolio.js";
import AuditEvent from "../src/models/AuditEvent.js";
import ReviewDecision from "../src/models/ReviewDecision.js";
import SystemConfig from "../src/models/SystemConfig.js";
import RecruiterApplication from "../src/models/RecruiterApplication.js";
import { DEFAULT_ACADEMIC_CATEGORIES } from "../src/utils/academicCategories.js";
import bcrypt from "bcryptjs";

let app;
const auditLog = [];

before(async () => {
  app = await startApp();
  mock.method(AuditEvent, "create", async (doc) => { auditLog.push(doc); return doc; });
});
after(async () => { mock.restoreAll(); await app.close(); });
afterEach(() => { auditLog.length = 0; });

const loginAs = (user) => {
  mock.method(User, "findById", () => ({ select: async () => user }));
  return tokenFor(String(user._id));
};

test("responses carry a request id and security headers", async () => {
  const res = await app.call("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("x-request-id"));
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("x-powered-by"), null);
});

test("an incoming X-Request-Id is propagated, unsafe ones are replaced", async () => {
  const ok = await app.call("GET", "/api/health", { headers: { "X-Request-Id": "trace-abc-12345" } });
  assert.equal(ok.headers.get("x-request-id"), "trace-abc-12345");
  const bad = await app.call("GET", "/api/health", { headers: { "X-Request-Id": "x\ty<script>" } });
  assert.notEqual(bad.headers.get("x-request-id"), "x\ty<script>");
});

test("v1 API uses the standard success/error envelope", async () => {
  const unauth = await app.call("GET", "/api/v1/dpow/me");
  assert.equal(unauth.status, 401);
  assert.equal(unauth.json.data, null);
  assert.equal(unauth.json.error.code, "UNAUTHENTICATED");
  assert.ok(unauth.json.meta.requestId);
  assert.ok(unauth.json.meta.timestamp);

  const student = fakeUser("student");
  const token = loginAs(student);
  const me = await app.call("GET", "/api/v1/dpow/me", { token });
  assert.equal(me.status, 200);
  assert.equal(me.json.error, null);
  assert.equal(me.json.data.email, student.email);
  assert.equal(me.json.data.role, "student");
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("v1 validation errors use VALIDATION_ERROR with details", async () => {
  const res = await app.call("POST", "/api/v1/dpow/auth/register", { body: { name: "A", email: "a@b.co", password: "weak" } });
  assert.equal(res.status, 400);
  assert.equal(res.json.error.code, "VALIDATION_ERROR");
  assert.match(res.json.error.message, /password/i);
});

test("malformed JSON returns 400, not a stack trace", async () => {
  const res = await app.call("POST", "/api/auth/login", { body: "{bad json" });
  assert.equal(res.status, 400);
  assert.match(res.json.message, /valid JSON/);
  assert.ok(!JSON.stringify(res.json).includes("at "));
});

test("TC-01 login success issues an HttpOnly session and audit; invalid credentials fail without a session", async () => {
  const password = "Correct-horse9";
  const user = fakeUser("student", { password: await bcrypt.hash(password, 4), emailVerified: true, username: "student@example.com" });
  mock.method(User, "findOne", async () => user);
  mock.method(User.collection, "updateOne", async () => ({ acknowledged: true }));
  const success = await app.call("POST", "/api/auth/login", { body: { email: " STUDENT@example.com ", password } });
  assert.equal(success.status, 200);
  assert.match(success.headers.get("set-cookie"), /workcreda_session=.*HttpOnly/i);
  assert.equal(success.json.token, undefined, "the session token must not be returned to JavaScript");
  assert.equal(auditLog.at(-1).action, "user.login");
  assert.equal(auditLog.at(-1).actor, user._id);

  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  mock.method(User, "findOne", async () => null);
  const failure = await app.call("POST", "/api/auth/login", { body: { email: "missing@example.com", password: "Wrong-password9" } });
  assert.equal(failure.status, 401);
  assert.equal(failure.headers.get("set-cookie"), null);
  assert.equal(auditLog.at(-1).action, "user.login_failed");
  assert.equal(auditLog.at(-1).outcome, "failure");
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });

  const csrfFailure = await app.call("POST", "/api/auth/login", {
    body: { email: "student@example.com", password },
    headers: { Cookie: "workcreda_session=missing-proof; workcreda_csrf=invalid", "X-CSRF-Token": "invalid" },
  });
  assert.equal(csrfFailure.status, 403);
});

test("invalid ObjectId is a 400 (not a 500 CastError)", async () => {
  const res = await app.call("GET", "/api/portfolio/user/not-an-id");
  assert.equal(res.status, 400);
  const res2 = await app.call("PATCH", "/api/projects/xyz/review", { body: { status: "verified" } });
  assert.equal(res2.status, 400);
});

test("SECURITY: requesting reviewer, recruiter, mentor, or admin access still creates only a student account", async () => {
  mock.method(User, "findOne", async () => null);
  const create = mock.method(User, "create", async (doc) => ({ ...doc, _id: new mongoose.Types.ObjectId(), save: async () => {} }));
  for (const requestedRole of ["reviewer", "verifier", "recruiter", "admin", "administrator", "mentor"]) {
    const res = await app.call("POST", "/api/auth/register", {
      body: { name: "Mallory", email: `m-${requestedRole}@example.com`, password: "Passw0rd-ok", role: requestedRole },
    });
    assert.equal(res.status, 503, requestedRole);
    assert.equal(res.json.accountCreated, true);
    assert.equal(create.mock.calls.at(-1).arguments[0].role, "student");
    assert.equal(create.mock.calls.at(-1).arguments[0].emailVerified, false);
  }
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("public registration ignores a requested recruiter role and gates access on verification", async () => {
  mock.method(User, "findOne", async () => null);
  const create = mock.method(User, "create", async (doc) => ({ ...doc, _id: new mongoose.Types.ObjectId(), save: async () => {} }));
  const res = await app.call("POST", "/api/auth/register", {
    body: { name: "Real Person", email: "ok-recruiter@example.com", password: "Passw0rd-ok", role: "recruiter" },
  });
  assert.equal(res.status, 503, "without SMTP, account creation succeeds but verification email reports unavailable");
  assert.equal(res.json.accountCreated, true);
  assert.equal(create.mock.calls.at(-1).arguments[0].role, "student");
  assert.equal(create.mock.calls.at(-1).arguments[0].emailVerified, false);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("weak passwords are rejected on register", async () => {
  const res = await app.call("POST", "/api/auth/register", { body: { name: "Bob", email: "bob@example.com", password: "123456" } });
  assert.equal(res.status, 400);
});

test("SECURITY: a student cannot review evidence; the denial is audited", async () => {
  const student = fakeUser("student");
  const token = loginAs(student);
  const res = await app.call("PATCH", `/api/projects/${new mongoose.Types.ObjectId()}/review`, { token, body: { status: "verified" } });
  assert.equal(res.status, 403);
  await new Promise((r) => setTimeout(r, 20));
  const denied = auditLog.find((e) => e.action === "security.permission_denied");
  assert.ok(denied, "permission denial should create a security audit event");
  assert.equal(denied.outcome, "denied");
  assert.ok(denied.requestId);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("SECURITY: recruiters/verifiers cannot submit evidence; students cannot read admin audit", async () => {
  for (const role of ["recruiter", "reviewer"]) {
    const token = loginAs(fakeUser(role));
    const res = await app.call("POST", "/api/projects", { token, body: {} });
    assert.equal(res.status, 403, role);
    mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  }
  const token = loginAs(fakeUser("student"));
  const res = await app.call("GET", "/api/v1/dpow/admin/audit-events", { token });
  assert.equal(res.status, 403);
  assert.equal(res.json.error.code, "FORBIDDEN");
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("SECURITY: only administrators can approve or reject recruiter access requests", async () => {
  const applicationId = new mongoose.Types.ObjectId();
  const applicantId = new mongoose.Types.ObjectId();
  const application = { _id: applicationId, applicant: applicantId, status: "approved", documents: [] };
  let reviewCalls = 0;
  let roleUpdates = 0;
  mock.method(RecruiterApplication, "findOneAndUpdate", async () => { reviewCalls += 1; return application; });
  mock.method(User, "updateOne", async () => { roleUpdates += 1; return { modifiedCount: 1 }; });

  let response = await app.call("PATCH", `/api/recruiter-applications/${applicationId}`, {
    token: loginAs(fakeUser("reviewer")),
    body: { status: "approved" },
  });
  assert.equal(response.status, 403);
  assert.equal(reviewCalls, 0);
  assert.equal(roleUpdates, 0);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  mock.method(RecruiterApplication, "findOneAndUpdate", async () => { reviewCalls += 1; return application; });
  mock.method(User, "updateOne", async () => { roleUpdates += 1; return { modifiedCount: 1 }; });

  response = await app.call("PATCH", `/api/recruiter-applications/${applicationId}`, {
    token: loginAs(fakeUser("admin")),
    body: { status: "approved" },
  });
  assert.equal(response.status, 200);
  assert.equal(reviewCalls, 1);
  assert.equal(roleUpdates, 1);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("a valid recruiter application with both supporting documents passes model validation", async () => {
  const student = fakeUser("student");
  const companyFileId = new mongoose.Types.ObjectId();
  const employmentFileId = new mongoose.Types.ObjectId();
  const files = [
    { _id: companyFileId, metadata: { owner: student._id, category: "company_proof", mimeType: "application/pdf" }, filename: "company-proof.pdf", length: 1024 },
    { _id: employmentFileId, metadata: { owner: student._id, category: "employment_proof", mimeType: "application/pdf" }, filename: "employment-proof.pdf", length: 2048 },
  ];
  const previousGridFsDescriptor = Object.getOwnPropertyDescriptor(mongoose.mongo, "GridFSBucket");
  class TestGridFSBucket {
    find(filter) {
      return { toArray: async () => files.filter((file) =>
        String(file._id) === String(filter._id) &&
        String(file.metadata.owner) === String(filter["metadata.owner"]) &&
        file.metadata.category === filter["metadata.category"]
      ) };
    }
  }
  Object.defineProperty(mongoose.mongo, "GridFSBucket", { configurable: true, value: TestGridFSBucket });
  mock.method(RecruiterApplication, "findOne", async () => null);
  mock.method(RecruiterApplication, "create", async (payload) => {
    const application = new RecruiterApplication(payload);
    await application.validate();
    application._id = new mongoose.Types.ObjectId();
    return application;
  });
  const response = await app.call("POST", "/api/recruiter-applications", {
    token: loginAs(student),
    body: {
      companyName: "Example Organization",
      jobTitle: "Talent Partner",
      workEmail: "talent@example.com",
      companyWebsite: "https://example.com",
      reason: "I will use the platform to review verified student work when evaluating applicants.",
      documents: [
        { fileId: String(companyFileId), category: "company_proof" },
        { fileId: String(employmentFileId), category: "employment_proof" },
      ],
    },
  });
  assert.equal(response.status, 201, JSON.stringify(response.json));
  assert.equal(response.json.documents.length, 2);
  assert.equal(response.json.documents[0].size, 1024);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  Object.defineProperty(mongoose.mongo, "GridFSBucket", previousGridFsDescriptor);
});

test("SECURITY: suspended accounts and tokens issued before a password change are rejected", async () => {
  const suspended = fakeUser("student", { status: "suspended" });
  let token = loginAs(suspended);
  assert.equal((await app.call("GET", "/api/auth/me", { token })).status, 401);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });

  const changed = fakeUser("student", { passwordChangedAt: new Date(Date.now() + 60_000) });
  token = loginAs(changed);
  assert.equal((await app.call("GET", "/api/auth/me", { token })).status, 401);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("public search treats user input as text (no ReDoS / operator injection)", async () => {
  let captured;
  mock.method(Project, "countDocuments", async (q) => { captured = q; return 0; });
  mock.method(Project, "find", () => ({ populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => [] }));
  const res = await app.call("GET", "/api/projects?search=" + encodeURIComponent("(a+)+$") + "&skill[$ne]=x&limit=9999");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-total-count"), "0");
  assert.equal(captured.visibility, "public");
  assert.equal(captured.verificationStatus, "verified");
  assert.equal(captured.skills, undefined, "object-valued skill param must be ignored");
  assert.ok(captured.$or[0].title instanceof RegExp);
  assert.equal(captured.$or[0].title.test("zzzzzzzzzzzzzzzzzzzzzzzz!"), false);
  // The search term must be matched LITERALLY (escaped), not interpreted as a regex.
  assert.equal(captured.$or[0].title.test("my (a+)+$ project"), true);
  assert.equal(captured.$or[0].title.source, "\\(a\\+\\)\\+\\$");
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("TC-04 private evidence is visible to its owner and concealed from other students", async () => {
  const owner = fakeUser("student");
  const other = fakeUser("student");
  const projectId = new mongoose.Types.ObjectId();
  const project = { _id: projectId, user: { _id: owner._id }, visibility: "private", verificationStatus: "pending", title: "Private proof" };
  mock.method(Project, "findById", () => ({ populate() { return this; }, lean: async () => project }));
  let res = await app.call("GET", `/api/v1/dpow/evidenceitem/${projectId}`, { token: loginAs(owner) });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.title, project.title);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  mock.method(Project, "findById", () => ({ populate() { return this; }, lean: async () => project }));
  res = await app.call("GET", `/api/v1/dpow/evidenceitem/${projectId}`, { token: loginAs(other) });
  assert.equal(res.status, 404);
  assert.match(res.json.error.message, /not found/i);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("TC-05 duplicate retries are idempotent and new duplicate titles create no side effects", async () => {
  const student = fakeUser("student");
  mock.method(SystemConfig, "findOne", () => ({ lean: async () => ({ academicCategories: DEFAULT_ACADEMIC_CATEGORIES }) }));
  const existing = { _id: new mongoose.Types.ObjectId(), title: "Existing proof", verificationStatus: "pending" };
  const body = { title: "Existing proof", description: "This project explains the problem, describes the implementation, shows the tools used, and reports an outcome that reviewers can inspect using supporting evidence and repeatable steps.", skills: ["React", "Node", "MongoDB"], academicCategory: "B.Tech Computer Science and Engineering (CSE)", certificates: [{ title: "Course certificate", fileUrl: "https://coursera.org/verify/example" }] };
  const create = mock.method(Project, "create", async () => { throw new Error("must not create a duplicate"); });
  mock.method(Project, "findOne", async () => existing);
  let res = await app.call("POST", "/api/projects", { token: loginAs(student), headers: { "Idempotency-Key": "retry-key-123" }, body });
  assert.equal(res.status, 200);
  assert.equal(res.json._id, String(existing._id));
  assert.equal(create.mock.callCount(), 0);

  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  mock.method(SystemConfig, "findOne", () => ({ lean: async () => ({ academicCategories: DEFAULT_ACADEMIC_CATEGORIES }) }));
  const token = tokenFor(String(student._id));
  const userQuery = {
    select() { return this; },
    lean: async () => student,
    then(resolve, reject) { return Promise.resolve(student).then(resolve, reject); },
  };
  mock.method(User, "findById", () => userQuery);
  mock.method(Project, "findOne", async () => null);
  mock.method(Project, "exists", async (query) => Boolean(query.titleKey));
  const duplicateCreate = mock.method(Project, "create", async () => { throw new Error("must not create a duplicate title"); });
  res = await app.call("POST", "/api/projects", { token, body });
  assert.equal(res.status, 409);
  assert.equal(duplicateCreate.mock.callCount(), 0);
  assert.equal(auditLog.some((event) => event.action === "project.submitted"), false);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("project submission conditionally ignores GitHub by academic category and keeps it optional for computing", async () => {
  const student = fakeUser("student");
  const createdProjects = [];
  mock.method(SystemConfig, "findOne", () => ({ lean: async () => ({ academicCategories: DEFAULT_ACADEMIC_CATEGORIES }) }));
  mock.method(Project, "exists", async () => false);
  mock.method(Project, "create", async (project) => {
    const saved = { ...project, _id: new mongoose.Types.ObjectId() };
    createdProjects.push(saved);
    return saved;
  });
  mock.method(Portfolio, "findOne", () => ({ select() { return this; }, lean: async () => null }));
  mock.method(Portfolio, "findOneAndUpdate", async () => ({}));
  mock.method(Notification, "create", async (notification) => notification);
  const token = tokenFor(String(student._id));
  const userQuery = {
    select() { return this; },
    lean: async () => student,
    then(resolve, reject) { return Promise.resolve(student).then(resolve, reject); },
  };
  mock.method(User, "findById", () => userQuery);
  const description = "This course project explains the challenge, research approach, design decisions, implementation steps, supporting materials, and outcomes so a reviewer can independently inspect the submitted evidence.";
  const shared = { description, skills: ["Research", "Analysis", "Presentation"], proofFiles: [{ url: "https://example.com/report.pdf", type: "document", title: "Project report" }] };

  let response = await app.call("POST", "/api/projects", { token, body: {
    ...shared,
    title: "Business Strategy Project",
    evidenceType: "repository",
    academicCategory: "BBA",
    githubLink: "not-a-valid-github-url",
  } });
  assert.equal(response.status, 201);
  assert.equal(createdProjects.at(-1).academicCategory, "BBA");
  assert.equal(createdProjects.at(-1).githubLink, "", "a hidden non-computing GitHub value is discarded server-side");

  response = await app.call("POST", "/api/projects", { token, body: {
    ...shared,
    title: "Computing Research Project",
    evidenceType: "repository",
    academicCategory: "B.Tech Computer Science and Engineering (CSE)",
    githubLink: "",
  } });
  assert.equal(response.status, 201, "a computing project with another proof link must not require GitHub");
  assert.equal(createdProjects.at(-1).githubLink, "");

  response = await app.call("POST", "/api/projects", { token, body: { ...shared, title: "Missing Course Project", evidenceType: "repository" } });
  assert.equal(response.status, 400);
  assert.match(response.json.errors.join(" "), /academic category/i);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("TC-07 evidence pagination clamps inputs and uses a stable sort tiebreaker", async () => {
  const student = fakeUser("student");
  let captured;
  mock.method(Project, "countDocuments", async (query) => { captured = { query }; return 31; });
  mock.method(Project, "find", (query) => ({
    sort(value) { captured.sort = value; return this; },
    skip(value) { captured.skip = value; return this; },
    limit(value) { captured.limit = value; return this; },
    lean: async () => [],
  }));
  const res = await app.call("GET", "/api/v1/dpow/evidenceitem?page=2&limit=999", { token: loginAs(student) });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-total-count"), "31");
  assert.equal(String(captured.query.user), String(student._id));
  assert.deepEqual(captured.sort, { createdAt: -1, _id: -1 });
  assert.equal(captured.skip, 100);
  assert.equal(captured.limit, 100);
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

test("TC-08 certificate uploads accept matching image bytes and reject mismatched content", async () => {
  const student = fakeUser("student");
  const oldConfig = [process.env.CLOUDINARY_CLOUD_NAME, process.env.CLOUDINARY_API_KEY, process.env.CLOUDINARY_API_SECRET];
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
  const realFetch = globalThis.fetch;
  const upload = mock.method(globalThis, "fetch", async (url, options) => (
    String(url).startsWith("https://api.cloudinary.com/")
      ? new Response(JSON.stringify({ secure_url: "https://cdn.example/certificate.png" }), { status: 200, headers: { "Content-Type": "application/json" } })
      : realFetch(url, options)
  ));
  const validPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]).toString("base64");
  let res = await app.call("POST", "/api/projects/certificate-image", { token: loginAs(student), body: { image: `data:image/png;base64,${validPng}` } });
  assert.equal(res.status, 201);
  assert.equal(res.json.imageUrl, "https://cdn.example/certificate.png");
  assert.equal(upload.mock.calls.filter((call) => String(call.arguments[0]).startsWith("https://api.cloudinary.com/")).length, 1);

  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
  mock.method(globalThis, "fetch", async (url, options) => (
    String(url).startsWith("https://api.cloudinary.com/")
      ? new Response(JSON.stringify({ secure_url: "https://cdn.example/certificate.png" }), { status: 200, headers: { "Content-Type": "application/json" } })
      : realFetch(url, options)
  ));
  const token = loginAs(student);
  const fakePng = Buffer.from("not an image").toString("base64");
  res = await app.call("POST", "/api/projects/certificate-image", { token, body: { image: `data:image/png;base64,${fakePng}` } });
  assert.equal(res.status, 400);
  assert.match(res.json.message, /contents do not match/i);
  for (const [key, value] of [["CLOUDINARY_CLOUD_NAME", oldConfig[0]], ["CLOUDINARY_API_KEY", oldConfig[1]], ["CLOUDINARY_API_SECRET", oldConfig[2]]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; });
});

// ---------------------------------------------------------------- review workflow
const reviewSetup = (project, { updated, notifyFails = false } = {}) => {
  const reviewer = fakeUser("reviewer");
  const token = loginAs(reviewer);
  mock.method(Project, "findById", async () => project);
  mock.method(User, "findOne", () => ({ select: async () => ({ assignedVerifier: null }) }));
  const cas = mock.method(Project, "findOneAndUpdate", async () => updated ?? null);
  const decision = mock.method(ReviewDecision, "create", async (d) => d);
  const notification = mock.method(Notification, "create", async (d) => { if (notifyFails) throw new Error("smtp down"); return d; });
  mock.method(Badge, "findOneAndUpdate", async () => ({}));
  mock.method(Portfolio, "findOneAndUpdate", async () => ({ certificates: [], save: async () => {} }));
  return { reviewer, token, cas, decision, notification };
};
const baseProject = () => ({ _id: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId(), title: "Proof", verificationStatus: "pending", analysis: { score: 80 }, certificates: [] });
const restore = () => { mock.restoreAll(); mock.method(AuditEvent, "create", async (d) => { auditLog.push(d); return d; }); };

test("review: rejecting without a note is refused", async () => {
  const p = baseProject();
  const { token, cas } = reviewSetup(p);
  const res = await app.call("PATCH", `/api/projects/${p._id}/review`, { token, body: { status: "rejected", note: "no" } });
  assert.equal(res.status, 400);
  assert.match(res.json.message, /note/i);
  assert.equal(cas.mock.callCount(), 0);
  restore();
});

test("review: illegal transition (verified -> rejected) is refused", async () => {
  const p = { ...baseProject(), verificationStatus: "verified" };
  const { token } = reviewSetup(p);
  const res = await app.call("PATCH", `/api/projects/${p._id}/review`, { token, body: { status: "rejected", note: "Changed my mind about this one." } });
  assert.equal(res.status, 400);
  restore();
});

test("review: concurrent update loses cleanly with 409 (compare-and-set)", async () => {
  const p = baseProject();
  const { token, decision } = reviewSetup(p, { updated: null });
  const res = await app.call("PATCH", `/api/projects/${p._id}/review`, { token, body: { status: "verified" } });
  assert.equal(res.status, 409);
  assert.equal(decision.mock.callCount(), 0);
  restore();
});

test("review: success stores decision history, audit event and badge; notification failure does NOT roll it back", async () => {
  const p = baseProject();
  const updated = { ...p, verificationStatus: "verified", reviewNote: "", certificates: [] };
  const { token, decision, cas } = reviewSetup(p, { updated, notifyFails: true });
  const res = await app.call("PATCH", `/api/projects/${p._id}/review`, { token, body: { status: "verified", note: "" } });
  assert.equal(res.status, 200);
  assert.equal(res.json.verificationStatus, "verified");
  assert.equal(cas.mock.calls[0].arguments[0].verificationStatus, "pending", "CAS must compare against the status that was read");
  assert.equal(decision.mock.callCount(), 1);
  const d = decision.mock.calls[0].arguments[0];
  assert.equal(d.fromStatus, "pending");
  assert.equal(d.toStatus, "verified");
  assert.ok(d.requestId);
  await new Promise((r) => setTimeout(r, 20));
  const audit = auditLog.find((e) => e.action === "project.reviewed");
  assert.ok(audit);
  assert.equal(audit.metadata.from, "pending");
  assert.equal(audit.metadata.status, "verified");
  restore();
});

test("TC-09 successful review creates a student notification alongside its persisted decision", async () => {
  const p = baseProject();
  const updated = { ...p, verificationStatus: "verified", reviewNote: "", certificates: [] };
  const { token, decision, notification } = reviewSetup(p, { updated });
  const res = await app.call("PATCH", `/api/projects/${p._id}/review`, { token, body: { status: "verified" } });
  assert.equal(res.status, 200);
  assert.equal(decision.mock.callCount(), 1);
  assert.equal(notification.mock.callCount(), 1);
  assert.equal(notification.mock.calls[0].arguments[0].user, p.user);
  assert.equal(notification.mock.calls[0].arguments[0].type, "review");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(auditLog.some((event) => event.action === "project.reviewed"));
  restore();
});

test("v1 verificationrequest endpoint drives the same review workflow", async () => {
  const p = baseProject();
  const updated = { ...p, verificationStatus: "in_review", certificates: [] };
  const { token } = reviewSetup(p, { updated });
  const res = await app.call("POST", "/api/v1/dpow/verificationrequest", { token, body: { evidenceItemId: String(p._id), status: "in_review" } });
  assert.equal(res.status, 200);
  assert.equal(res.json.error, null);
  assert.equal(res.json.data.verificationStatus, "in_review");
  const bad = await app.call("POST", "/api/v1/dpow/verificationrequest", { token, body: { evidenceItemId: "nope", status: "in_review" } });
  assert.equal(bad.status, 400);
  restore();
});

test("server errors never leak internal messages", async () => {
  const student = fakeUser("student");
  const token = loginAs(student);
  mock.method(Project, "find", () => ({ sort() { return this; }, limit: async () => { throw new Error("E11000 secret mongo internals at /srv/app/db.js"); } }));
  const res = await app.call("GET", "/api/projects/my-projects", { token });
  assert.equal(res.status, 500);
  assert.ok(!JSON.stringify(res.json).includes("mongo internals"));
  assert.ok(res.json.requestId);
  restore();
});
