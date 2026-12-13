import express from "express";
import protect, { authorize } from "../middleware/authMiddleware.js";
import { createRateLimit } from "../middleware/rateLimit.js";
import { validateObjectIdParams } from "../middleware/validateObjectId.js";
import {
  createRecruiterApplication,
  downloadRecruiterApplicationDocument,
  getMyRecruiterApplication,
  listRecruiterApplications,
  reviewRecruiterApplication,
  uploadRecruiterApplicationDocument,
} from "../controllers/recruiterApplicationController.js";

const router = express.Router();
const documentUploadRateLimit = createRateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: "Too many supporting document uploads. Please try again later.",
  keyFn: (req) => `recruiter-application-upload:${req.user?._id || req.ip}`,
});

router.get("/mine", protect, getMyRecruiterApplication);
router.post("/documents", protect, authorize("student"), documentUploadRateLimit, uploadRecruiterApplicationDocument);
router.post("/", protect, authorize("student"), createRecruiterApplication);
router.get("/", protect, authorize("admin"), listRecruiterApplications);
router.get("/:id/documents/:fileId", validateObjectIdParams("id", "fileId"), protect, downloadRecruiterApplicationDocument);
router.patch("/:id", validateObjectIdParams("id"), protect, authorize("admin"), reviewRecruiterApplication);

export default router;
