import Project from "../models/Project.js";
import SystemConfig from "../models/SystemConfig.js";
import mongoose from "mongoose";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import Portfolio from "../models/Portfolio.js";
import User from "../models/user.js";
import Badge from "../models/Badge.js";
import ReviewDecision from "../models/ReviewDecision.js";
import { scoreEvidence } from "../utils/scoring.js";
import { analyzeGithubRepo, githubUsernameFromUrl, parseGithubUrl, repoKeyFromUrl } from "../services/githubService.js";
import { analyzeDescriptionWithAI } from "../services/aiService.js";
import { createAuditEvent } from "../utils/audit.js";
import { validateProjectPayload } from "../utils/validation.js";
import { safeNotify } from "../utils/notify.js";
import { sendServerError } from "../utils/http.js";
import { canStudentResubmit, noteRequiredFor, validateReviewInput } from "../utils/reviewWorkflow.js";
import { toPublicAnalysis, toPublicGithubData } from "../utils/publicView.js";
import { portfolioCompleteness } from "../utils/completeness.js";
import { createEvidenceSnapshot } from "../utils/evidenceSnapshot.js";
import { uploadCertificateImageToCloudinary } from "../services/cloudinaryService.js";
import { clampInt, escapeRegex, normalizeStringList, normalizeText, queryString, safeUrl, titleKey } from "../utils/text.js";
import { DEFAULT_ACADEMIC_CATEGORIES, categoryForName, normalizeAcademicCategories } from "../utils/academicCategories.js";

const allowedEvidenceTypes = new Set(["repository", "certificate", "live_demo", "case_study"]);
const allowedVisibility = new Set(["private", "public"]);
const allowedQueueStatuses = new Set(["pending", "in_review", "verified", "rejected", "changes_requested", "draft", "all"]);
const reviewRoles = new Set(["reviewer"]);
const evidenceBucketName = "projectEvidenceFiles";
const MAX_EVIDENCE_FILE_BYTES = 5 * 1024 * 1024;
const evidenceFileTypes = {
  pdf: { contentType: "application/pdf", kind: "document", matches: (b) => b.subarray(0, 5).toString("ascii") === "%PDF-" },
  doc: { contentType: "application/msword", kind: "document", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  docx: { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "document", matches: (b) => b.subarray(0, 4).toString("ascii") === "PK\u0003\u0004" && b.includes(Buffer.from("word/")) },
  xls: { contentType: "application/vnd.ms-excel", kind: "document", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  xlsx: { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "document", matches: (b) => b.subarray(0, 4).toString("ascii") === "PK\u0003\u0004" && b.includes(Buffer.from("xl/")) },
  ppt: { contentType: "application/vnd.ms-powerpoint", kind: "document", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  pptx: { contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "document", matches: (b) => b.subarray(0, 4).toString("ascii") === "PK\u0003\u0004" && b.includes(Buffer.from("ppt/")) },
  zip: { contentType: "application/zip", kind: "document", matches: (b) => b.subarray(0, 2).toString("ascii") === "PK" },
  jpg: { contentType: "image/jpeg", kind: "image", matches: (b) => b.length > 2 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpeg: { contentType: "image/jpeg", kind: "image", matches: (b) => b.length > 2 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { contentType: "image/png", kind: "image", matches: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  gif: { contentType: "image/gif", kind: "image", matches: (b) => ["GIF87a", "GIF89a"].includes(b.subarray(0, 6).toString("ascii")) },
  webp: { contentType: "image/webp", kind: "image", matches: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
  mp4: { contentType: "video/mp4", kind: "video", matches: (b) => b.length > 8 && b.subarray(4, 8).toString("ascii") === "ftyp" },
  mov: { contentType: "video/quicktime", kind: "video", matches: (b) => b.length > 8 && b.subarray(4, 8).toString("ascii") === "ftyp" },
  webm: { contentType: "video/webm", kind: "video", matches: (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
};

const getEvidenceBucket = () => {
  if (mongoose.connection.readyState !== 1) throw new Error("Database is unavailable");
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: evidenceBucketName });
};
const getAcademicCategories = async () => {
  const config = await SystemConfig.findOne({ key: "platform" }).lean();
  return normalizeAcademicCategories(config?.academicCategories || DEFAULT_ACADEMIC_CATEGORIES);
};

const resolveUploadedProofFiles = async (proofFiles, ownerId) => {
  const uploads = proofFiles.filter((file) => file.fileId);
  if (!uploads.length) return proofFiles;
  if (uploads.length > 10 || uploads.some((file) => !mongoose.isValidObjectId(file.fileId))) {
    throw Object.assign(new Error("Choose up to ten valid uploaded evidence files."), { status: 400 });
  }
  const fileIds = [...new Set(uploads.map((file) => String(file.fileId)))].map((id) => new mongoose.Types.ObjectId(id));
  const storedFiles = await getEvidenceBucket().find({ _id: { $in: fileIds }, "metadata.owner": ownerId }).toArray();
  if (storedFiles.length !== fileIds.length) {
    throw Object.assign(new Error("An uploaded evidence file is missing or does not belong to your account."), { status: 400 });
  }
  const byId = new Map(storedFiles.map((file) => [String(file._id), file]));
  return proofFiles.map((proof) => {
    if (!proof.fileId) return proof;
    const file = byId.get(String(proof.fileId));
    return {
      ...proof,
      fileId: file._id,
      url: `/api/projects/evidence-files/${file._id}`,
      type: file.metadata.kind,
      title: proof.title || file.filename,
      contentType: file.contentType,
      size: file.length,
    };
  });
};

const normalizeCertificates = (certificates) =>
  (Array.isArray(certificates) ? certificates : [])
    .map((certificate) => ({
      title: normalizeText(certificate?.title, 120),
      fileUrl: safeUrl(certificate?.fileUrl),
      imageUrl: safeUrl(certificate?.imageUrl),
      issuedBy: normalizeText(certificate?.issuedBy, 120),
      issuedDate: certificate?.issuedDate && !Number.isNaN(Date.parse(certificate.issuedDate)) ? certificate.issuedDate : undefined,
    }))
      .filter((certificate) => certificate.title || certificate.fileUrl || certificate.imageUrl)
    .slice(0, 10);

const normalizeProofFiles = (proofFiles) =>
  (Array.isArray(proofFiles) ? proofFiles : [])
    .map((file) => ({
      url: safeUrl(typeof file === "string" ? file : file?.url),
      type: ["image", "video", "document", "link"].includes(file?.type) ? file.type : "link",
      title: normalizeText(file?.title, 120),
      fileId: mongoose.isValidObjectId(file?.fileId) ? String(file.fileId) : "",
    }))
    .filter((file) => file.url || file.fileId)
    .slice(0, 10);

const getReviewableStudentIds = async (reviewerId) =>
  User.find({
    role: "student",
    status: "active",
    $or: [{ assignedVerifier: reviewerId }, { assignedVerifier: null }],
  }).distinct("_id");

const toPublicProject = (project, verifiedProjectCounts = new Map()) => {
  const plainProject = typeof project.toObject === "function" ? project.toObject() : project;
  const userId = String(plainProject.user?._id || plainProject.user || "");

  return {
    _id: plainProject._id,
    title: plainProject.title,
    description: plainProject.description,
    academicCategory: plainProject.academicCategory || "",
    skills: plainProject.skills || [],
    githubLink: plainProject.githubLink || "",
    liveLink: plainProject.liveLink || "",
    proofFiles: (plainProject.proofFiles || []).map(({ url, type, title }) => ({ url, type, title })),
    certificates: (plainProject.certificates || []).map(({ title, issuedBy, issuedDate, fileUrl, imageUrl }) => ({ title, issuedBy, issuedDate, fileUrl, imageUrl })),
    githubData: toPublicGithubData(plainProject.githubData),
    evidenceManifest: plainProject.evidenceHistory?.length
      ? { version: plainProject.evidenceHistory.at(-1).version, digest: plainProject.evidenceHistory.at(-1).digest, capturedAt: plainProject.evidenceHistory.at(-1).capturedAt }
      : null,
    analysis: toPublicAnalysis(plainProject.analysis),
    evidenceType: plainProject.evidenceType,
    verificationStatus: "verified",
    createdAt: plainProject.createdAt,
    updatedAt: plainProject.updatedAt,
    user: plainProject.user
      ? { _id: plainProject.user._id, name: plainProject.user.name, profileImage: plainProject.user.profileImage || "" }
      : null,
    candidate: {
      name: plainProject.user?.name || "",
      skills: plainProject.skills || [],
      verifiedProjects: verifiedProjectCounts.get(userId) || 1,
      verificationStatus: "Verified",
    },
  };
};

/**
 * Build everything derived from the submitted evidence: provenance checks, deterministic score
 * (with stored components), and optional advisory AI feedback. Shared by submit + resubmit.
 */
const buildEvidencePackage = async ({ input, userId, excludeProjectId }) => {
  const repoKey = repoKeyFromUrl(input.githubLink);
  const parsedRepo = parseGithubUrl(input.githubLink);
  const flags = [];

  let githubData = null;
  if (parsedRepo) githubData = await analyzeGithubRepo(input.githubLink);

  // Duplicate / copied-repository detection across students.
  let duplicateRepoByOthers = 0;
  if (repoKey) {
    const notThis = excludeProjectId ? { _id: { $ne: excludeProjectId } } : {};
    duplicateRepoByOthers = await Project.countDocuments({ repoKey, user: { $ne: userId }, ...notThis });
    if (duplicateRepoByOthers > 0) flags.push("duplicate_repo_other_user");
  }

  // Authorship signal: repository owner vs the GitHub profile the student declared.
  const [portfolio, user] = await Promise.all([
    Portfolio.findOne({ studentId: userId }).select("githubLink").lean(),
    User.findById(userId).select("socialLinks.github").lean(),
  ]);
  const declared = githubUsernameFromUrl(portfolio?.githubLink || user?.socialLinks?.github || "");
  const repoOwner = String(githubData?.metadata?.owner || parsedRepo?.owner || "").toLowerCase();
  let ownerMatches = null;
  if (declared && repoOwner) ownerMatches = declared === repoOwner;
  if (ownerMatches === false) flags.push("owner_mismatch");
  if (parsedRepo && !githubData) flags.push("github_unverified");
  if (githubData?.metadata?.fork) flags.push("forked_repository");

  const analysis = scoreEvidence(input, { githubData, ownerMatches, duplicateRepoByOthers });

  // Optional advisory AI feedback. Never changes score/status; falls back silently.
  const ai = await analyzeDescriptionWithAI(input);
  analysis.aiAssist = { used: ai.used, status: ai.status, suggestions: ai.suggestions || [] };
  if (ai.used) {
    analysis.model = ai.model;
    analysis.fallbackUsed = false;
  }

  return { analysis, githubData, flags, repoKey };
};

const readEvidenceInput = (body = {}, academicCategories = DEFAULT_ACADEMIC_CATEGORIES, { allowLegacyGithub = false } = {}) => {
  const academicCategory = normalizeText(body.academicCategory, 120);
  const selectedCategory = categoryForName(academicCategory, academicCategories);
  const acceptsGithub = selectedCategory?.isComputing === true || (!academicCategory && allowLegacyGithub);
  const rawGithub = acceptsGithub ? normalizeText(body.githubLink, 500) : "";
  const rawLive = normalizeText(body.liveLink, 500);
  const input = {
    title: normalizeText(body.title, 160),
    description: normalizeText(body.description, 4000),
    academicCategory,
    skills: normalizeStringList(body.skills),
    githubLink: safeUrl(rawGithub),
    liveLink: safeUrl(rawLive),
    proofFiles: normalizeProofFiles(body.proofFiles),
    certificates: normalizeCertificates(body.certificates),
    evidenceType: allowedEvidenceTypes.has(body.evidenceType) ? body.evidenceType : "repository",
    visibility: allowedVisibility.has(body.visibility) ? body.visibility : "public",
  };
  const linkErrors = [];
  if (rawGithub && !input.githubLink) linkErrors.push("The repository link must be a valid http(s) URL.");
  if (rawLive && !input.liveLink) linkErrors.push("The live demo link must be a valid http(s) URL.");
  return { input, linkErrors, selectedCategory };
};

const certificateImageTypes = new Map([
  ["image/jpeg", (bytes) => bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff],
  ["image/png", (bytes) => bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))],
  ["image/webp", (bytes) => bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"],
]);

export const uploadCertificateImage = async (req, res) => {
  try {
    const dataUrl = String(req.body?.image || "");
    const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z\d+/]+=*)$/);
    if (!match) return res.status(400).json({ message: "Choose a JPEG, PNG, or WebP certificate image." });
    const [, mimeType, encoded] = match;
    const bytes = Buffer.from(encoded, "base64");
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) {
      return res.status(400).json({ message: "Certificate images must be 2 MB or smaller." });
    }
    if (!certificateImageTypes.get(mimeType)(bytes)) {
      return res.status(400).json({ message: "The image contents do not match the selected file type." });
    }
    const imageUrl = await uploadCertificateImageToCloudinary(bytes, mimeType);
    return res.status(201).json({ imageUrl });
  } catch (error) {
    if (error.message?.includes("not configured")) return res.status(503).json({ message: error.message });
    sendServerError(req, res, error, "uploadCertificateImage");
  }
};

export const uploadEvidenceFile = async (req, res) => {
  try {
    const data = String(req.body?.fileData || "");
    const match = data.match(/^data:[^;,]+;base64,([A-Za-z\d+/]+=*)$/);
    const extension = normalizeText(req.body?.name, 180).split(".").pop()?.toLowerCase();
    const fileType = evidenceFileTypes[extension];
    if (!match || !fileType) {
      return res.status(400).json({ message: "Choose a supported PDF, Office document, image, ZIP, or video file." });
    }
    const bytes = Buffer.from(match[1], "base64");
    if (!bytes.length || bytes.length > MAX_EVIDENCE_FILE_BYTES || !fileType.matches(bytes)) {
      return res.status(400).json({ message: "The file is empty, over 5 MB, or its contents do not match its file type." });
    }
    const originalName = normalizeText(req.body?.name, 180).replace(/[^a-zA-Z0-9._() -]/g, "_").replace(/\.+$/g, "") || `evidence.${extension}`;
    const bucket = getEvidenceBucket();
    const upload = bucket.openUploadStream(originalName, {
      contentType: fileType.contentType,
      metadata: { owner: req.user._id, kind: fileType.kind, uploadedAt: new Date() },
    });
    await pipeline(Readable.from([bytes]), upload);
    return res.status(201).json({
      file: {
        fileId: String(upload.id),
        url: `/api/projects/evidence-files/${upload.id}`,
        title: originalName,
        type: fileType.kind,
        contentType: fileType.contentType,
        size: bytes.length,
      },
    });
  } catch (error) {
    sendServerError(req, res, error, "uploadEvidenceFile");
  }
};

export const downloadEvidenceFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.fileId)) return res.status(404).json({ message: "Evidence file not found." });
    const fileId = new mongoose.Types.ObjectId(req.params.fileId);
    const bucket = getEvidenceBucket();
    const [file] = await bucket.find({ _id: fileId }).toArray();
    if (!file) return res.status(404).json({ message: "Evidence file not found." });
    const project = await Project.findOne({ "proofFiles.fileId": fileId }).select("user visibility verificationStatus").lean();
    if (!project) return res.status(404).json({ message: "Evidence file not found." });
    const isOwner = req.user && String(project.user) === String(req.user._id);
    const isStaff = req.user && ["reviewer", "mentor", "admin"].includes(req.user.role);
    const isPublic = project.visibility === "public" && project.verificationStatus === "verified";
    if (!isOwner && !isStaff && !isPublic) return res.status(404).json({ message: "Evidence file not found." });

    const safeName = file.filename.replace(/[^a-zA-Z0-9._() -]/g, "_").replace(/["\\]/g, "_");
    res.setHeader("Content-Type", file.contentType || "application/octet-stream");
    res.setHeader("Content-Length", String(file.length));
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("Cache-Control", isPublic ? "public, max-age=300" : "private, no-store");
    await pipeline(bucket.openDownloadStream(fileId), res);
  } catch (error) {
    if (res.headersSent) return res.destroy(error);
    sendServerError(req, res, error, "downloadEvidenceFile");
  }
};

// CREATE PROJECT (evidence submission)
export const createProject = async (req, res) => {
  try {
    const academicCategories = await getAcademicCategories();
    const { input, linkErrors } = readEvidenceInput(req.body, academicCategories);

    const validation = validateProjectPayload(input, {
      academicCategories,
      requireAcademicCategory: input.evidenceType !== "certificate",
    });
    const errors = [...linkErrors, ...validation.errors];
    if (errors.length) {
      return res.status(400).json({ message: "Please correct the submission details.", errors });
    }
    input.proofFiles = await resolveUploadedProofFiles(input.proofFiles, req.user._id);

    // Idempotency: a retried request with the same key returns the original record.
    const idempotencyKey = normalizeText(req.get("Idempotency-Key"), 64) || undefined;
    if (idempotencyKey) {
      const existing = await Project.findOne({ user: req.user._id, idempotencyKey });
      if (existing) return res.status(200).json(existing);
    }

    const key = titleKey(input.title);
    if (await Project.exists({ user: req.user._id, titleKey: key })) {
      return res.status(409).json({ message: "A submission with this title already exists for your account." });
    }
    // Legacy rows created before titleKey existed:
    if (await Project.exists({ user: req.user._id, title: new RegExp(`^${escapeRegex(input.title)}$`, "i") })) {
      return res.status(409).json({ message: "A submission with this title already exists for your account." });
    }

    const repoKey = repoKeyFromUrl(input.githubLink);
    if (repoKey && (await Project.exists({ user: req.user._id, repoKey }))) {
      return res.status(409).json({ message: "You have already submitted this repository." });
    }

    const { analysis, githubData, flags } = await buildEvidencePackage({ input, userId: req.user._id });

    const projectData = {
      user: req.user._id,
      ...input,
      titleKey: key,
      repoKey,
      idempotencyKey,
      flags,
      analysis,
      githubData,
      verificationStatus: "pending",
      submittedAt: new Date(),
      updatedBy: req.user._id,
    };
    projectData.evidenceHistory = [createEvidenceSnapshot({ project: projectData, input, githubData, version: 1 })];
    const project = await Project.create(projectData);

    await Portfolio.findOneAndUpdate(
      { studentId: req.user._id },
      {
        $setOnInsert: { studentId: req.user._id },
        $addToSet: { projects: project._id, skills: { $each: input.skills }, certificates: { $each: input.certificates } },
      },
      { upsert: true, returnDocument: "after" }
    );

    await createAuditEvent({
      actor: req.user._id,
      action: "project.submitted",
      entityType: "Project",
      entityId: project._id,
      req,
      metadata: { owner: String(req.user._id), score: analysis.score, flags, aiStatus: analysis.aiAssist?.status },
    });
    await safeNotify({
      user: req.user._id,
      title: "Evidence submitted",
      message: `"${project.title}" was submitted and is waiting for a verifier.`,
      type: "status",
    });

    res.status(201).json(project);
  } catch (error) {
    sendServerError(req, res, error, "createProject");
  }
};

// STUDENT CORRECTION / APPEAL PATH: update the evidence and send it back to the queue.
export const resubmitProject = async (req, res) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, user: req.user._id });
    if (!project) return res.status(404).json({ message: "Project not found" });

    if (!canStudentResubmit(project.verificationStatus)) {
      return res.status(409).json({ message: "Only rejected or changes-requested evidence can be resubmitted." });
    }

    const studentNote = normalizeText(req.body.note, 1000);
    if (studentNote.length < 10) {
      return res.status(400).json({
        message: "Please explain what you changed or why the decision should be reconsidered (at least 10 characters).",
      });
    }

    const academicCategories = await getAcademicCategories();
    const merged = {
      title: project.title,
      description: req.body.description !== undefined ? req.body.description : project.description,
      skills: req.body.skills !== undefined ? req.body.skills : project.skills,
      academicCategory: project.academicCategory || "",
      githubLink: req.body.githubLink !== undefined ? req.body.githubLink : project.githubLink,
      liveLink: req.body.liveLink !== undefined ? req.body.liveLink : project.liveLink,
      proofFiles: req.body.proofFiles !== undefined ? req.body.proofFiles : project.proofFiles,
      certificates: req.body.certificates !== undefined ? req.body.certificates : project.certificates,
      evidenceType: project.evidenceType,
      visibility: project.visibility,
    };
    const { input, linkErrors } = readEvidenceInput(merged, academicCategories, { allowLegacyGithub: !project.academicCategory });
    const validation = validateProjectPayload(input, { academicCategories, requireAcademicCategory: Boolean(project.academicCategory) });
    const errors = [...linkErrors, ...validation.errors];
    if (errors.length) return res.status(400).json({ message: "Please correct the submission details.", errors });
    input.proofFiles = await resolveUploadedProofFiles(input.proofFiles, req.user._id);

    const nextRepoKey = repoKeyFromUrl(input.githubLink);
    if (nextRepoKey && nextRepoKey !== project.repoKey && (await Project.exists({ user: req.user._id, repoKey: nextRepoKey, _id: { $ne: project._id } }))) {
      return res.status(409).json({ message: "You have already submitted this repository." });
    }

    const { analysis, githubData, flags } = await buildEvidencePackage({
      input,
      userId: req.user._id,
      excludeProjectId: project._id,
    });
    const fromStatus = project.verificationStatus;
    const snapshot = createEvidenceSnapshot({ project, input, githubData, version: (project.evidenceHistory?.at(-1)?.version || 0) + 1 });

    const updated = await Project.findOneAndUpdate(
      { _id: project._id, user: req.user._id, verificationStatus: fromStatus },
      {
        $set: {
          description: input.description,
          skills: input.skills,
          githubLink: input.githubLink,
          liveLink: input.liveLink,
          proofFiles: input.proofFiles,
          certificates: input.certificates,
          repoKey: nextRepoKey,
          flags,
          analysis,
          githubData,
          verificationStatus: "pending",
          submittedAt: new Date(),
          updatedBy: req.user._id,
        },
        $inc: { resubmissionCount: 1 },
        $push: { evidenceHistory: snapshot },
      },
      { returnDocument: "after" }
    );
    if (!updated) return res.status(409).json({ message: "This submission changed while you were editing. Reload and try again." });

    await ReviewDecision.create({
      project: project._id,
      student: req.user._id,
      reviewer: updated.reviewedBy,
      kind: "resubmission",
      fromStatus,
      toStatus: "pending",
      note: studentNote,
      scoreAtDecision: analysis.score,
      requestId: req.id,
    });
    await createAuditEvent({
      actor: req.user._id,
      action: "project.resubmitted",
      entityType: "Project",
      entityId: project._id,
      req,
      metadata: { owner: String(req.user._id), fromStatus, score: analysis.score, flags },
    });
    if (updated.reviewedBy) {
      await safeNotify({
        user: updated.reviewedBy,
        title: "Evidence resubmitted",
        message: `"${updated.title}" was updated by the student and is back in the queue.`,
        type: "review",
      });
    }

    res.status(200).json(updated);
  } catch (error) {
    sendServerError(req, res, error, "resubmitProject");
  }
};

// GET USER PROJECTS
export const getUserProjects = async (req, res) => {
  try {
    const projects = await Project.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(200);
    res.status(200).json(projects);
  } catch (error) {
    sendServerError(req, res, error, "getUserProjects");
  }
};

// DECISION HISTORY (kept even after status changes)
export const getProjectDecisions = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id).select("user");
    if (!project) return res.status(404).json({ message: "Project not found" });

    const isOwner = String(project.user) === String(req.user._id);
    const isStaff = ["reviewer", "mentor", "admin"].includes(req.user.role);
    if (!isOwner && !isStaff) return res.status(404).json({ message: "Project not found" });

    const decisions = await ReviewDecision.find({ project: project._id })
      .populate("reviewer", "name")
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .lean();
    res.status(200).json(decisions);
  } catch (error) {
    sendServerError(req, res, error, "getProjectDecisions");
  }
};

// GET PUBLIC PROJECTS (search, filter, stable pagination)
export const getPublicProjects = async (req, res) => {
  try {
    const skill = queryString(req.query.skill);
    const tech = queryString(req.query.tech);
    const lang = queryString(req.query.lang, 60);
    const search = queryString(req.query.search);
    const limit = clampInt(req.query.limit, { min: 1, max: 60, fallback: 24 });
    const page = clampInt(req.query.page, { min: 1, max: 10000, fallback: 1 });

    const query = { visibility: "public", verificationStatus: "verified" };

    const skillTerms = [...skill.split(","), ...tech.split(",")].map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (skillTerms.length) query.skills = { $in: skillTerms.map((s) => new RegExp(escapeRegex(s), "i")) };
    if (lang) query["githubData.metadata.language"] = new RegExp(escapeRegex(lang), "i");
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      query.$or = [{ title: pattern }, { description: pattern }, { skills: pattern }];
    }

    const [total, projects] = await Promise.all([
      Project.countDocuments(query),
      Project.find(query)
        .populate("user", "name profileImage")
        .sort({ updatedAt: -1, _id: -1 }) // _id tiebreaker = stable pagination
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const verifiedProjectCounts = new Map();
    projects.forEach((project) => {
      const userId = String(project.user?._id || "");
      if (userId) verifiedProjectCounts.set(userId, (verifiedProjectCounts.get(userId) || 0) + 1);
    });

    res.set("X-Total-Count", String(total));
    res.status(200).json(projects.map((project) => toPublicProject(project, verifiedProjectCounts)));
  } catch (error) {
    sendServerError(req, res, error, "getPublicProjects");
  }
};

export const getVerificationQueue = async (req, res) => {
  try {
    const status = queryString(req.query.status) || "pending";
    const q = queryString(req.query.q);
    const assigned = queryString(req.query.assigned) || "all";
    const age = queryString(req.query.age) || "all";
    const limit = clampInt(req.query.limit, { min: 1, max: 100, fallback: 50 });
    const page = clampInt(req.query.page, { min: 1, max: 10000, fallback: 1 });
    const query = {};

    if (!allowedQueueStatuses.has(status)) return res.status(400).json({ message: "Invalid verification status" });
    if (!["all", "mine", "unassigned"].includes(assigned)) return res.status(400).json({ message: "Invalid assignment filter" });
    const ageWindows = { "24h": 24, "72h": 72, "7d": 168 };
    if (age !== "all" && !ageWindows[age]) return res.status(400).json({ message: "Invalid age filter" });

    if (status !== "all") query.verificationStatus = status;
    if (q) query.$text = { $search: q };
    if (req.user.role === "reviewer" || req.user.role === "mentor") {
      if (assigned === "mine") {
        query.user = { $in: await User.find({ role: "student", status: "active", assignedVerifier: req.user._id }).distinct("_id") };
      } else if (assigned === "unassigned") {
        query.user = { $in: await User.find({ role: "student", status: "active", assignedVerifier: null }).distinct("_id") };
      } else {
        query.user = { $in: await getReviewableStudentIds(req.user._id) };
      }
    } else if (req.user.role === "admin" && assigned !== "all") {
      const assignmentQuery = assigned === "mine" ? { assignedVerifier: req.user._id } : { assignedVerifier: null };
      query.user = { $in: await User.find({ role: "student", status: "active", ...assignmentQuery }).distinct("_id") };
    }
    if (age !== "all") {
      const cutoff = new Date(Date.now() - ageWindows[age] * 60 * 60 * 1000);
      query.$and = [...(query.$and || []), { $or: [{ submittedAt: { $lte: cutoff } }, { submittedAt: { $exists: false }, createdAt: { $lte: cutoff } }] }];
    }

    const [total, projects] = await Promise.all([
      Project.countDocuments(query),
      Project.find(query)
        .populate("user", "name profileImage assignedVerifier")
        .populate("reviewedBy", "name")
        .sort({ createdAt: 1, _id: 1 }) // oldest first = fair queue, stable ordering
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const portfolios = await Portfolio.find({ studentId: { $in: projects.map((p) => p.user?._id).filter(Boolean) } })
      .populate("studentId", "name profileImage assignedVerifier")
      .lean();
    const portfolioMap = new Map(portfolios.map((p) => [String(p.studentId?._id), p]));

    res.set("X-Total-Count", String(total));
    res.status(200).json(projects.map((project) => ({ ...project, studentPortfolio: portfolioMap.get(String(project.user?._id)) || null })));
  } catch (error) {
    sendServerError(req, res, error, "getVerificationQueue");
  }
};

export const reviewProject = async (req, res) => {
  try {
    const status = queryString(req.body.status, 40);
    const normalizedNote = normalizeText(req.body.note, 1000);

    if (!reviewRoles.has(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to review this submission" });
    }

    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });

    const student = await User.findOne({ _id: project.user, role: "student", status: "active" }).select("assignedVerifier");
    if (!student || (student.assignedVerifier && String(student.assignedVerifier) !== String(req.user._id))) {
      return res.status(403).json({ message: "This submission is not assigned to you for review" });
    }

    const fromStatus = project.verificationStatus;
    const errors = validateReviewInput({ from: fromStatus, to: status, note: normalizedNote });
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    // Compare-and-set: if two verifiers act at once, only the first wins (no lost updates).
    const reviewedAt = new Date();
    const updated = await Project.findOneAndUpdate(
      { _id: project._id, verificationStatus: fromStatus },
      {
        $set: {
          verificationStatus: status,
          reviewNote: normalizedNote,
          reviewedBy: req.user._id,
          reviewedAt,
          updatedBy: req.user._id,
        },
      },
      { returnDocument: "after" }
    );
    if (!updated) {
      return res.status(409).json({ message: "This submission was just updated by someone else. Reload the queue and try again." });
    }

    await ReviewDecision.create({
      project: updated._id,
      student: updated.user,
      reviewer: req.user._id,
      kind: "review",
      fromStatus,
      toStatus: status,
      note: normalizedNote,
      scoreAtDecision: updated.analysis?.score || 0,
      requestId: req.id,
    });

    await createAuditEvent({
      actor: req.user._id,
      action: "project.reviewed",
      entityType: "Project",
      entityId: updated._id,
      req,
      metadata: { from: fromStatus, status, note: normalizedNote, owner: String(updated.user) },
    });

    // Side effects below must not undo a completed review if they fail.
    await safeNotify({
      user: updated.user,
      title: "Evidence review updated",
      message: `Your project "${updated.title}" is now ${status.replace("_", " ")}.${noteRequiredFor(status) ? ` Reviewer note: ${normalizedNote}` : ""}`,
      type: "review",
    });

    try {
      if (status === "verified") {
        await Badge.findOneAndUpdate(
          { user: updated.user, project: updated._id, name: "Verified Proof of Work" },
          {
            user: updated.user,
            project: updated._id,
            name: "Verified Proof of Work",
            description: "Awarded after a human reviewer approved the submitted evidence.",
            level: updated.analysis?.score >= 85 ? "gold" : "silver",
            awardedBy: req.user._id,
          },
          { upsert: true, returnDocument: "after" }
        );
      }

      if (updated.certificates?.length) {
        const portfolio = await Portfolio.findOneAndUpdate(
          { studentId: updated.user },
          { $setOnInsert: { studentId: updated.user } },
          { upsert: true, returnDocument: "after" }
        );
        updated.certificates.forEach((projectCertificate) => {
          const projectFileUrl = normalizeText(projectCertificate.fileUrl || projectCertificate.imageUrl, 500).toLowerCase();
          const projectTitle = normalizeText(projectCertificate.title, 120).toLowerCase();
          const existing = portfolio.certificates.find((certificate) => {
            const fileUrl = normalizeText(certificate.fileUrl || certificate.imageUrl, 500).toLowerCase();
            const title = normalizeText(certificate.title, 120).toLowerCase();
            return (projectFileUrl && fileUrl === projectFileUrl) || (projectTitle && title === projectTitle);
          });
          if (existing) {
            existing.verificationStatus = status;
            existing.reviewNote = normalizedNote;
            existing.reviewedAt = reviewedAt;
          } else {
            portfolio.certificates.push({
              title: projectCertificate.title,
              fileUrl: projectCertificate.fileUrl,
              imageUrl: projectCertificate.imageUrl,
              issuedBy: projectCertificate.issuedBy,
              issuedDate: projectCertificate.issuedDate,
              verificationStatus: status,
              reviewNote: normalizedNote,
              reviewedAt,
            });
          }
        });
        await portfolio.save();
      }
    } catch (sideEffectError) {
      console.error(JSON.stringify({ level: "warn", requestId: req.id, context: "review-side-effects", message: sideEffectError.message }));
    }

    res.status(200).json(updated);
  } catch (error) {
    sendServerError(req, res, error, "reviewProject");
  }
};

const hoursBetween = (from, to) => {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  return b > a ? (b - a) / 36e5 : null;
};
const average = (values) => (values.length ? Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(1)) : 0);

export const getReviewerAnalytics = async (req, res) => {
  try {
    const isAdmin = req.user.role === "admin";
    const reviewerFilter = isAdmin ? {} : { reviewedBy: req.user._id };
    const completedFilter = { ...reviewerFilter, reviewedAt: { $exists: true } };
    const assignedStudentIds = isAdmin ? null : await getReviewableStudentIds(req.user._id);

    const [reviewsCompleted, pendingReviews, approvedReviews, reviewedProjects] = await Promise.all([
      Project.countDocuments(completedFilter),
      Project.countDocuments(isAdmin ? { verificationStatus: "pending" } : { verificationStatus: "pending", user: { $in: assignedStudentIds } }),
      Project.countDocuments({ ...completedFilter, verificationStatus: "verified" }),
      Project.find(completedFilter).select("createdAt submittedAt reviewedAt verificationStatus").limit(2000).lean(),
    ]);

    const durations = reviewedProjects.map((p) => hoursBetween(p.submittedAt || p.createdAt, p.reviewedAt)).filter((d) => d !== null);

    res.status(200).json({
      reviewsCompleted,
      averageReviewTimeHours: average(durations),
      pendingReviews,
      approvalPercentage: reviewsCompleted ? Math.round((approvedReviews / reviewsCompleted) * 100) : 0,
    });
  } catch (error) {
    sendServerError(req, res, error, "getReviewerAnalytics");
  }
};

export const getProjectAnalytics = async (req, res) => {
  try {
    const isRecruiterOrMentor = ["recruiter", "mentor"].includes(req.user.role);
    const baseFilter = isRecruiterOrMentor ? { visibility: "public", verificationStatus: "verified" } : {};

    const [total, pending, verified, rejected, inReview] = await Promise.all([
      Project.countDocuments(baseFilter),
      isRecruiterOrMentor ? 0 : Project.countDocuments({ verificationStatus: "pending" }),
      Project.countDocuments({ ...baseFilter, verificationStatus: "verified" }),
      isRecruiterOrMentor ? 0 : Project.countDocuments({ verificationStatus: "rejected" }),
      isRecruiterOrMentor ? 0 : Project.countDocuments({ verificationStatus: "in_review" }),
    ]);

    const recent = await Project.find(baseFilter)
      .populate("user", isRecruiterOrMentor ? "name profileImage" : "name email")
      .sort({ updatedAt: -1, _id: -1 })
      .limit(8)
      .lean();

    // Guide 3.17 metrics with explicit numerator/denominator (admin only).
    let metrics;
    if (req.user.role === "admin") {
      const [decisions, resubmissions, reviewed] = await Promise.all([
        ReviewDecision.countDocuments({ kind: "review" }),
        ReviewDecision.countDocuments({ kind: "resubmission" }),
        Project.find({ reviewedAt: { $exists: true } }).select("createdAt submittedAt reviewedAt verificationStatus").limit(5000).lean(),
      ]);
      const finalDecisions = reviewed.filter((p) => ["verified", "rejected", "changes_requested"].includes(p.verificationStatus));
      metrics = {
        verificationTurnaroundHours: {
          value: average(reviewed.map((p) => hoursBetween(p.submittedAt || p.createdAt, p.reviewedAt)).filter((d) => d !== null)),
          definition: "mean hours from submission to latest review decision, over projects with a decision",
          denominator: reviewed.length,
        },
        approvalRate: {
          value: finalDecisions.length ? Math.round((finalDecisions.filter((p) => p.verificationStatus === "verified").length / finalDecisions.length) * 100) : 0,
          definition: "verified / (verified + rejected + changes_requested), percent",
          denominator: finalDecisions.length,
        },
        disputedVerificationRate: {
          value: decisions ? Math.round((resubmissions / decisions) * 100) : 0,
          definition: "student resubmissions / review decisions, percent",
          denominator: decisions,
        },
      };
    }

    res.status(200).json({
      total,
      pending,
      verified,
      rejected,
      inReview,
      verificationRate: total ? Math.round((verified / total) * 100) : 0,
      metrics,
      recent: isRecruiterOrMentor ? recent.map((project) => toPublicProject(project)) : recent,
    });
  } catch (error) {
    sendServerError(req, res, error, "getProjectAnalytics");
  }
};


// ---------------------------------------------------------------------------
// Versioned API (/api/v1/dpow) handlers that don't exist in the legacy routes
// ---------------------------------------------------------------------------

// GET /evidenceitem — role-aware list: students see their own, verifiers the queue, others verified public items.
export const listEvidenceItems = (req, res) => {
  const role = req.user.role;
  if (["reviewer", "mentor", "admin"].includes(role)) return getVerificationQueue(req, res);
  if (role === "student") return listOwnEvidenceItems(req, res);
  return getPublicProjects(req, res);
};

const listOwnEvidenceItems = async (req, res) => {
  try {
    const status = queryString(req.query.status);
    const search = queryString(req.query.q);
    const limit = clampInt(req.query.limit, { min: 1, max: 100, fallback: 25 });
    const page = clampInt(req.query.page, { min: 1, max: 10000, fallback: 1 });
    const query = { user: req.user._id };
    if (status && allowedQueueStatuses.has(status) && status !== "all") query.verificationStatus = status;
    if (search) query.title = new RegExp(escapeRegex(search), "i");

    const [total, items] = await Promise.all([
      Project.countDocuments(query),
      Project.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ]);
    res.set("X-Total-Count", String(total));
    res.status(200).json(items);
  } catch (error) {
    sendServerError(req, res, error, "listOwnEvidenceItems");
  }
};

// GET /evidenceitem/:id — owner, staff, or (for verified public items) anyone signed in.
export const getEvidenceItem = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id).populate("user", "name profileImage").populate("reviewedBy", "name").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });

    const isOwner = String(project.user?._id) === String(req.user._id);
    const isStaff = ["reviewer", "mentor", "admin"].includes(req.user.role);
    const isPublic = project.visibility === "public" && project.verificationStatus === "verified";

    if (isOwner || isStaff) return res.status(200).json(project);
    if (isPublic) return res.status(200).json(toPublicProject(project));
    return res.status(404).json({ message: "Project not found" }); // don't reveal that it exists
  } catch (error) {
    sendServerError(req, res, error, "getEvidenceItem");
  }
};

// PATCH /evidenceitem/:id — mutable fields only, owner only, never status/score/review fields.
export const updateEvidenceItem = async (req, res) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, user: req.user._id });
    if (!project) return res.status(404).json({ message: "Project not found" });

    const changes = {};
    if (req.body.visibility !== undefined) {
      if (!allowedVisibility.has(req.body.visibility)) return res.status(400).json({ message: "Visibility must be public or private." });
      changes.visibility = req.body.visibility;
    }

    const contentFields = ["description", "skills", "liveLink"].filter((key) => req.body[key] !== undefined);
    if (contentFields.length) {
      // Content may only be edited before a verifier has acted; afterwards use the resubmit flow.
      if (!["pending", "draft"].includes(project.verificationStatus)) {
        return res.status(409).json({ message: "This evidence is already under review. Use resubmit to change it." });
      }
      const academicCategories = await getAcademicCategories();
      const merged = {
        title: project.title,
        description: req.body.description !== undefined ? req.body.description : project.description,
        skills: req.body.skills !== undefined ? req.body.skills : project.skills,
        academicCategory: project.academicCategory || "",
        githubLink: project.githubLink,
        liveLink: req.body.liveLink !== undefined ? req.body.liveLink : project.liveLink,
        proofFiles: project.proofFiles,
        certificates: project.certificates,
        evidenceType: project.evidenceType,
        visibility: project.visibility,
      };
      const { input, linkErrors } = readEvidenceInput(merged, academicCategories, { allowLegacyGithub: !project.academicCategory });
      const validation = validateProjectPayload(input, { academicCategories, requireAcademicCategory: Boolean(project.academicCategory) });
      const errors = [...linkErrors, ...validation.errors];
      if (errors.length) return res.status(400).json({ message: "Please correct the submission details.", errors });

      const { analysis, githubData, flags } = await buildEvidencePackage({ input, userId: req.user._id, excludeProjectId: project._id });
      Object.assign(changes, { description: input.description, skills: input.skills, liveLink: input.liveLink, analysis, githubData, flags });
    }

    if (!Object.keys(changes).length) return res.status(400).json({ message: "No editable fields were provided." });

    const updates = { $set: { ...changes, updatedBy: req.user._id } };
    if (contentFields.length) {
      const snapshotInput = {
        description: changes.description,
        academicCategory: project.academicCategory || "",
        skills: changes.skills,
        githubLink: project.githubLink,
        liveLink: changes.liveLink,
        proofFiles: project.proofFiles,
        certificates: project.certificates,
        evidenceType: project.evidenceType,
        visibility: changes.visibility || project.visibility,
      };
      updates.$push = { evidenceHistory: createEvidenceSnapshot({ project, input: snapshotInput, githubData: changes.githubData || project.githubData, version: (project.evidenceHistory?.at(-1)?.version || 0) + 1 }) };
    }

    const updated = await Project.findOneAndUpdate(
      { _id: project._id, user: req.user._id, verificationStatus: project.verificationStatus },
      updates,
      { returnDocument: "after" }
    );
    if (!updated) return res.status(409).json({ message: "This submission changed while you were editing. Reload and try again." });

    await createAuditEvent({
      actor: req.user._id,
      action: "project.updated",
      entityType: "Project",
      entityId: project._id,
      req,
      metadata: { owner: String(req.user._id), fields: Object.keys(changes) },
    });
    res.status(200).json(updated);
  } catch (error) {
    sendServerError(req, res, error, "updateEvidenceItem");
  }
};

// GET /dashboard — role-specific summaries incl. verification turnaround + portfolio completeness.
export const getDashboard = async (req, res) => {
  try {
    const role = req.user.role;
    if (role === "reviewer") return getReviewerAnalytics(req, res);
    if (["recruiter", "mentor", "admin"].includes(role)) return getProjectAnalytics(req, res);

    const [projects, portfolio] = await Promise.all([
      Project.find({ user: req.user._id }).select("verificationStatus createdAt submittedAt reviewedAt analysis.score").lean(),
      Portfolio.findOne({ studentId: req.user._id }).lean(),
    ]);
    const byStatus = projects.reduce((acc, p) => ({ ...acc, [p.verificationStatus]: (acc[p.verificationStatus] || 0) + 1 }), {});
    const reviewed = projects.filter((p) => p.reviewedAt);
    const turnaround = average(reviewed.map((p) => hoursBetween(p.submittedAt || p.createdAt, p.reviewedAt)).filter((d) => d !== null));
    const completeness = portfolioCompleteness(portfolio, { projectCount: projects.length });

    const nextAction = completeness.missing[0]
      ? completeness.missing[0]
      : byStatus.changes_requested || byStatus.rejected
        ? "Respond to reviewer feedback and resubmit."
        : "Share your public portfolio with recruiters.";

    res.status(200).json({
      role,
      total: projects.length,
      byStatus,
      verificationTurnaroundHours: turnaround,
      portfolioCompleteness: completeness,
      recommendedNextAction: nextAction,
    });
  } catch (error) {
    sendServerError(req, res, error, "getDashboard");
  }
};
