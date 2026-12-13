import express from "express";

import {
  getMe,
  registerUser,
  loginUser,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
  logoutUser,
} from "../controllers/authController.js";
import protect from "../middleware/authMiddleware.js";
import { accountVerificationRateLimit, authRateLimit, loginEmailRateLimit, passwordResetRateLimit } from "../middleware/rateLimit.js";
import { issueCsrfCookie } from "../middleware/sessionCookies.js";

const router = express.Router();

router.get("/csrf", (req, res) => res.status(200).json({ token: issueCsrfCookie(res) }));
router.post("/register", authRateLimit, registerUser);
router.post("/login", authRateLimit, loginEmailRateLimit, loginUser);
router.post("/verify-email", accountVerificationRateLimit, verifyEmail);
router.post("/resend-verification", accountVerificationRateLimit, resendVerificationEmail);
router.post("/forgot-password", passwordResetRateLimit, requestPasswordReset);
router.post("/reset-password", passwordResetRateLimit, resetPassword);
router.post("/logout", logoutUser);
router.get("/me", protect, getMe);

export default router;
