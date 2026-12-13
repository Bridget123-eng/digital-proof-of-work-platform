import mongoose from "mongoose";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import RecruiterApplication from "../models/RecruiterApplication.js";
import User from "../models/user.js";
import { createAuditEvent } from "../utils/audit.js";
import { sendServerError } from "../utils/http.js";
import { safeUrl, normalizeText } from "../utils/text.js";

const bucketName = "recruiterApplicationDocuments";
const maxDocumentBytes = 4 * 1024 * 1024;
const allowedCategories = new Set(["company_proof", "employment_proof"]);
const mimeSignatures = {
  "application/pdf": (bytes) => bytes.length >= 5 && bytes.toString("ascii", 0, 5) === "%PDF-",
  "image/jpeg": (bytes) => bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes) => bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
};

const getBucket = () => {
  if (mongoose.connection.readyState !== 1) throw new Error("Database is unavailable");
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName });
};

const safeDocumentName = (name) => normalizeText(name, 180).replace(/[^a-zA-Z0-9._() -]/g, "_").replace(/\.+$/g, "") || "supporting-document";
const serializeApplication = (application) => {
  const value = application.toObject ? application.toObject() : application;
  return {
    ...value,
    documents: (value.documents || []).map((document) => ({ ...document, downloadPath: `/api/recruiter-applications/${value._id}/documents/${document.fileId}` })),
  };
};

export const uploadRecruiterApplicationDocument = async (req, res) => {
  try {
    const category = String(req.body?.category || "");
    const match = String(req.body?.fileData || "").match(/^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z\d+/]+=*)$/);
    if (!allowedCategories.has(category) || !match) return res.status(400).json({ message: "Choose a PDF, JPEG, or PNG and a valid document category." });
    const [, mimeType, encoded] = match;
    const bytes = Buffer.from(encoded, "base64");
    if (!bytes.length || bytes.length > maxDocumentBytes || !mimeSignatures[mimeType](bytes)) {
      return res.status(400).json({ message: "The document is invalid, over 4 MB, or does not match its file type." });
    }
    const name = safeDocumentName(req.body?.name);
    const bucket = getBucket();
    const upload = bucket.openUploadStream(name, {
      metadata: { owner: req.user._id, category, mimeType, uploadedAt: new Date() },
    });
    await pipeline(Readable.from([bytes]), upload);
    return res.status(201).json({ document: { fileId: upload.id, category, name, mimeType, size: bytes.length } });
  } catch (error) {
    sendServerError(req, res, error, "uploadRecruiterApplicationDocument");
  }
};

export const createRecruiterApplication = async (req, res) => {
  try {
    if (req.user.role !== "student") return res.status(403).json({ message: "Only student accounts can apply for recruiter access." });
    const existing = await RecruiterApplication.findOne({ applicant: req.user._id, status: "pending" });
    if (existing) return res.status(409).json({ message: "You already have a recruiter application awaiting review." });

    const companyName = normalizeText(req.body?.companyName, 160);
    const jobTitle = normalizeText(req.body?.jobTitle, 120);
    const workEmail = String(req.body?.workEmail || "").trim().toLowerCase().slice(0, 254);
    const companyWebsite = safeUrl(req.body?.companyWebsite);
    const reason = normalizeText(req.body?.reason, 2000);
    const documents = Array.isArray(req.body?.documents) ? req.body.documents : [];
    if (!companyName || !jobTitle || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail) || !companyWebsite || reason.length < 30) {
      return res.status(400).json({ message: "Provide your organization, role, work email, valid company website, and at least 30 characters about how you will use WorkCreda." });
    }
    if (documents.length > 5) return res.status(400).json({ message: "You can attach up to five supporting documents." });

    const normalizedDocuments = [];
    for (const document of documents) {
      if (!mongoose.isValidObjectId(document?.fileId) || !allowedCategories.has(document?.category)) {
        return res.status(400).json({ message: "One or more supporting documents are invalid." });
      }
      const [file] = await getBucket().find({ _id: new mongoose.Types.ObjectId(document.fileId), "metadata.owner": req.user._id, "metadata.category": document.category }).toArray();
      if (!file) return res.status(400).json({ message: "A supporting document is missing or does not belong to this account." });
      normalizedDocuments.push({
        fileId: file._id,
        category: file.metadata.category,
        name: safeDocumentName(file.filename),
        // The MongoDB GridFS driver stores custom file attributes under metadata;
        // contentType is not a standard GridFS file field in the installed driver.
        // `document.mimeType` supports uploads created before MIME was stored in metadata.
        mimeType: String(file.metadata?.mimeType || file.contentType || document.mimeType || "").toLowerCase(),
        size: Number(file.length),
      });
    }
    const malformedDocument = normalizedDocuments.find((document) =>
      !document.name ||
      !["application/pdf", "image/jpeg", "image/png"].includes(document.mimeType) ||
      !Number.isFinite(document.size) ||
      document.size <= 0 ||
      document.size > maxDocumentBytes
    );
    if (malformedDocument) return res.status(400).json({ message: "A supporting document has invalid file details. Please remove it, upload it again, and retry." });
    const categories = new Set(normalizedDocuments.map((document) => document.category));
    if (!categories.has("company_proof") || !categories.has("employment_proof")) {
      return res.status(400).json({ message: "Attach both proof of company identity and proof of your employment or affiliation." });
    }

    const application = await RecruiterApplication.create({
      applicant: req.user._id,
      companyName,
      jobTitle,
      workEmail,
      companyWebsite,
      reason,
      documents: normalizedDocuments,
    });
    await createAuditEvent({ actor: req.user._id, action: "recruiter.application_submitted", entityType: "RecruiterApplication", entityId: application._id, req, metadata: { owner: String(req.user._id) } });
    return res.status(201).json(serializeApplication(application));
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: "You already have a recruiter application awaiting review." });
    sendServerError(req, res, error, "createRecruiterApplication");
  }
};

export const getMyRecruiterApplication = async (req, res) => {
  try {
    const application = await RecruiterApplication.findOne({ applicant: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json(application ? serializeApplication(application) : null);
  } catch (error) {
    sendServerError(req, res, error, "getMyRecruiterApplication");
  }
};

export const listRecruiterApplications = async (req, res) => {
  try {
    const status = ["pending", "approved", "rejected", "all"].includes(req.query.status) ? req.query.status : "pending";
    const filter = status === "all" ? {} : { status };
    const applications = await RecruiterApplication.find(filter).populate("applicant", "name email role").sort({ createdAt: -1 }).limit(200);
    return res.status(200).json(applications.map(serializeApplication));
  } catch (error) {
    sendServerError(req, res, error, "listRecruiterApplications");
  }
};

export const reviewRecruiterApplication = async (req, res) => {
  try {
    if (req.user?.role !== "admin") return res.status(403).json({ message: "Only administrators can approve or reject recruiter applications." });
    const decision = String(req.body?.status || "");
    const reviewNote = normalizeText(req.body?.reviewNote, 1000);
    if (!["approved", "rejected"].includes(decision)) return res.status(400).json({ message: "Choose approve or reject." });
    if (decision === "rejected" && reviewNote.length < 10) return res.status(400).json({ message: "Add a reason of at least 10 characters when rejecting an application." });

    const application = await RecruiterApplication.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status: decision, reviewNote, reviewedBy: req.user._id, reviewedAt: new Date() } },
      { new: true }
    );
    if (!application) return res.status(404).json({ message: "Pending recruiter application not found." });
    if (decision === "approved") {
      await User.updateOne({ _id: application.applicant, role: "student" }, { $set: { role: "recruiter" } });
    }
    await createAuditEvent({ actor: req.user._id, action: `recruiter.application_${decision}`, entityType: "RecruiterApplication", entityId: application._id, req, metadata: { owner: String(application.applicant) } });
    return res.status(200).json(serializeApplication(application));
  } catch (error) {
    sendServerError(req, res, error, "reviewRecruiterApplication");
  }
};

export const downloadRecruiterApplicationDocument = async (req, res) => {
  try {
    const application = await RecruiterApplication.findById(req.params.id).select("applicant documents");
    if (!application) return res.status(404).json({ message: "Application not found." });
    if (String(application.applicant) !== String(req.user._id) && req.user.role !== "admin") return res.status(404).json({ message: "Document not found." });
    const document = application.documents.find((item) => String(item.fileId) === req.params.fileId);
    if (!document) return res.status(404).json({ message: "Document not found." });
    const [file] = await getBucket().find({ _id: document.fileId, "metadata.owner": application.applicant }).toArray();
    if (!file) return res.status(404).json({ message: "Document file not found." });
    res.setHeader("Content-Type", document.mimeType);
    res.setHeader("Content-Length", String(document.size));
    res.setHeader("Content-Disposition", `attachment; filename="${safeDocumentName(document.name)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    await pipeline(getBucket().openDownloadStream(document.fileId), res);
  } catch (error) {
    if (res.headersSent) return res.destroy(error);
    sendServerError(req, res, error, "downloadRecruiterApplicationDocument");
  }
};
