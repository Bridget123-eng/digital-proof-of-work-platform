// Versioned API matching guide section 3.13:  /api/v1/dpow/...
// All responses use the standard envelope { data, meta: { requestId, timestamp }, error }.
import express from "express";

import protect, { authorize } from "../middleware/authMiddleware.js";
import { responseEnvelope } from "../middleware/envelope.js";
import { validateObjectIdParams } from "../middleware/validateObjectId.js";
import { accountVerificationRateLimit, authRateLimit, loginEmailRateLimit, passwordResetRateLimit } from "../middleware/rateLimit.js";
import {
  getMe,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPassword,
  updateMe,
  verifyEmail,
  resendVerificationEmail,
  logoutUser,
} from "../controllers/authController.js";
import { issueCsrfCookie } from "../middleware/sessionCookies.js";
import {
  createProject,
  getDashboard,
  getEvidenceItem,
  listEvidenceItems,
  resubmitProject,
  reviewProject,
  updateEvidenceItem,
  getProjectDecisions,
} from "../controllers/projectController.js";
import { getAuditEvents, getNotifications } from "../controllers/systemController.js";
import portfolioRoutes from "./portfolioRoutes.js";

const router = express.Router();
router.use(responseEnvelope);

// Auth
router.get("/auth/csrf", (req, res) => res.status(200).json({ token: issueCsrfCookie(res) }));
router.post("/auth/register", authRateLimit, registerUser);
router.post("/auth/login", authRateLimit, loginEmailRateLimit, loginUser);
router.post("/auth/verify-email", accountVerificationRateLimit, verifyEmail);
router.post("/auth/resend-verification", accountVerificationRateLimit, resendVerificationEmail);
router.post("/auth/forgot-password", passwordResetRateLimit, requestPasswordReset);
router.post("/auth/reset-password", passwordResetRateLimit, resetPassword);
router.post("/auth/logout", logoutUser);

// Profile
router.get("/me", protect, getMe);
router.patch("/me", protect, updateMe);

// Evidence items
router.get("/evidenceitem", protect, listEvidenceItems);
router.post("/evidenceitem", protect, authorize("student"), createProject);
router.get("/evidenceitem/:id", validateObjectIdParams("id"), protect, getEvidenceItem);
router.patch("/evidenceitem/:id", validateObjectIdParams("id"), protect, authorize("student"), updateEvidenceItem);
router.post("/evidenceitem/:id/resubmit", validateObjectIdParams("id"), protect, authorize("student"), resubmitProject);
router.get("/evidenceitem/:id/decisions", validateObjectIdParams("id"), protect, getProjectDecisions);

// Verification workflow: body { evidenceItemId, status, note }
router.post(
  "/verificationrequest",
  protect,
  authorize("reviewer"),
  (req, res, next) => {
    req.params.id = String(req.body?.evidenceItemId || "");
    return validateObjectIdParams("id")(req, res, next);
  },
  reviewProject
);

// Dashboards, notifications, audit
router.get("/dashboard", protect, getDashboard);
router.get("/notifications", protect, getNotifications);
router.get("/admin/audit-events", protect, authorize("admin"), getAuditEvents);

// Public portfolio (allow-listed view model)
router.use("/portfolio", portfolioRoutes);

export default router;
