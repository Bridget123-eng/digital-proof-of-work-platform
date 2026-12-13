import express from "express";

import protect, { authorize, optionalProtect } from "../middleware/authMiddleware.js";
import { validateObjectIdParams } from "../middleware/validateObjectId.js";
import {
  createProject,
  getProjectAnalytics,
  getProjectDecisions,
  getReviewerAnalytics,
  getUserProjects,
  getPublicProjects,
  getVerificationQueue,
  resubmitProject,
  reviewProject,
  uploadCertificateImage,
  uploadEvidenceFile,
  downloadEvidenceFile,
} from "../controllers/projectController.js";
import { createRateLimit } from "../middleware/rateLimit.js";

const router = express.Router();

const certificateImageRateLimit = createRateLimit({
  windowMs: 60 * 60 * 1000,
  max: 12,
  message: "Too many certificate image uploads. Please try again later.",
  keyFn: (req) => `certificate-image:${req.user?._id || req.ip}`,
});
const evidenceFileRateLimit = createRateLimit({
  windowMs: 60 * 60 * 1000,
  max: 50,
  message: "Too many evidence file uploads. Please try again later.",
  keyFn: (req) => `evidence-file:${req.user?._id || req.ip}`,
});

router.get("/evidence-files/:fileId", optionalProtect, downloadEvidenceFile);
router.post("/evidence-files", protect, authorize("student"), evidenceFileRateLimit, uploadEvidenceFile);
router.post("/certificate-image", protect, authorize("student"), certificateImageRateLimit, uploadCertificateImage);
router.post("/", protect, authorize("student"), createProject);
router.get("/my-projects", protect, getUserProjects);
router.get("/queue", protect, authorize("reviewer", "mentor", "admin"), getVerificationQueue);
router.get("/analytics", protect, authorize("recruiter", "mentor", "admin"), getProjectAnalytics);
router.get("/reviewer-analytics", protect, authorize("reviewer", "mentor", "admin"), getReviewerAnalytics);

router.patch("/:id/review", validateObjectIdParams("id"), protect, authorize("reviewer"), reviewProject);
router.patch("/:id/resubmit", validateObjectIdParams("id"), protect, authorize("student"), resubmitProject);
router.get("/:id/decisions", validateObjectIdParams("id"), protect, getProjectDecisions);

router.get("/", getPublicProjects);

export default router;
