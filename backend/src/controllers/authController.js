import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import User from "../models/user.js";
import AdminBootstrap from "../models/AdminBootstrap.js";
import { createAuditEvent } from "../utils/audit.js";
import { EMAIL_NOT_CONFIGURED_MESSAGE, EmailServiceError, sendEmail } from "../utils/sendEmail.js";
import { normalizeRole } from "../utils/roles.js";
import { sendServerError } from "../utils/http.js";
import { normalizeStringList, normalizeText, safeUrl } from "../utils/text.js";
import { clearSessionCookie, issueSessionCookie } from "../middleware/sessionCookies.js";

export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72; // bcrypt ignores anything after 72 bytes
// Compared against when the account does not exist, so response time doesn't reveal it.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export const validatePassword = (password) => {
  if (typeof password !== "string") return "Password is required";
  if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (password.length > PASSWORD_MAX_LENGTH) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password must contain at least one letter and one number";
  return null;
};

const cleanEmail = (email) => String(email ?? "").trim().toLowerCase().slice(0, 254);
const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isProduction = () => process.env.NODE_ENV === "production";
const emailFingerprint = (email) => crypto.createHash("sha256").update(email).digest("hex").slice(0, 12);
const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const createResetToken = () => crypto.randomBytes(32).toString("hex");
const createVerificationToken = () => crypto.randomBytes(32).toString("hex");
const hashResetToken = (token) => crypto.createHash("sha256").update(String(token || "")).digest("hex");
const getResetLinkExpiryMinutes = () => {
  const minutes = Number(process.env.PASSWORD_RESET_LINK_EXPIRES_IN_MINUTES || process.env.OTP_EXPIRES_IN_MINUTES || 10);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 10;
};
const buildUserResponse = (user) => ({
  _id: user._id,
  id: user._id,
  name: user.name,
  email: user.email,
  username: user.username || user.email,
  role: normalizeRole(user.role),
  status: user.status,
  profileImage: user.profileImage || "",
  bio: user.bio || "",
  skills: user.skills || [],
  socialLinks: user.socialLinks || {},
  emailVerified: Boolean(user.emailVerified),
});

const getFrontendUrl = () => String(process.env.FRONTEND_URL || "http://localhost:5173").trim().replace(/\/$/, "");

const sendVerificationEmail = async (user) => {
  const token = createVerificationToken();
  user.emailVerificationToken = hashResetToken(token);
  user.emailVerificationExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);
  await user.save();

  const verifyUrl = new URL("/verify-email", getFrontendUrl());
  verifyUrl.searchParams.set("token", token);
  const safeName = escapeHtml(user.name);
  const safeUrl = escapeHtml(verifyUrl.toString());
  await sendEmail({
    to: user.email,
    subject: "Verify your WorkCreda email",
    text: `Hello ${user.name},\n\nClick the verification link to confirm that you can receive email at this address and activate your WorkCreda account: ${verifyUrl}\n\nThis link expires in 24 hours. If you did not create this account, you can ignore this email.`,
    html: `<p>Hello ${safeName},</p><p>Click below to confirm that you can receive email at this address and activate your WorkCreda account:</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#0891b2;color:#07111f;text-decoration:none;font-weight:600;border-radius:10px;">Verify</a></p><p>If the button does not work, open this link:<br><a href="${safeUrl}">${safeUrl}</a></p><p>This link expires in 24 hours. If you did not create this account, you can ignore this email.</p>`,
  });
};

export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    const normalizedEmail = cleanEmail(email);
    const normalizedName = normalizeText(name, 100);

    if (!normalizedName || !normalizedEmail || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (!isEmail(normalizedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ message: passwordError });

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      if (!existingUser.emailVerified && existingUser.status === "active") {
        try { await sendVerificationEmail(existingUser); } catch (error) {
          console.error(JSON.stringify({ level: "error", requestId: req.id, context: "email-verification-resend", message: error.message }));
        }
      }
      return res.status(200).json({ message: "If this account needs verification, a link has been sent. If you already registered, you can sign in." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      username: normalizedEmail,
      password: hashedPassword,
      role: "student",
      emailVerified: false,
    });

    try {
      await sendVerificationEmail(user);
    } catch (emailError) {
      console.error(JSON.stringify({ level: "error", requestId: req.id, context: "email-verification", message: emailError.message }));
      return res.status(503).json({
        success: false,
        accountCreated: true,
        message: "Your account was created, but we could not send the verification email. Use resend verification to try again.",
      });
    }

    await createAuditEvent({
      actor: user._id,
      action: "user.registered",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { owner: String(user._id), role: user.role, emailVerified: false },
    });

    res.status(201).json({ message: "Account created. Check your email for a verification link before signing in." });
  } catch (error) {
    sendServerError(req, res, error, "registerUser");
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = cleanEmail(email);

    if (!normalizedEmail || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: normalizedEmail });
    // Always run a bcrypt comparison so timing doesn't reveal whether the account exists.
    const isMatch = await bcrypt.compare(password, user?.password || DUMMY_HASH);

    if (!user || !isMatch) {
      await createAuditEvent({
        actor: user?._id,
        action: "user.login_failed",
        entityType: "User",
        entityId: user?._id,
        outcome: "failure",
        req,
        metadata: { emailFingerprint: emailFingerprint(normalizedEmail) },
      });
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.emailVerified) {
      return res.status(403).json({ message: "Verify your email address before signing in. You can request a new verification link if needed." });
    }

    if (user.status === "suspended") {
      return res.status(403).json({ message: "Account is suspended" });
    }

    const normalizedRole = normalizeRole(user.role);
    const normalizedUsername = user.username || normalizedEmail;
    if (user.role !== normalizedRole || user.username !== normalizedUsername) {
      user.role = normalizedRole;
      user.username = normalizedUsername;
      await user.save();
    }

    // Clear dormant authenticator data from older account records as they sign in.
    await User.collection.updateOne({ _id: user._id }, { $unset: {
      mfaEnabled: "",
      mfaSecretEncrypted: "",
      mfaPendingSecretEncrypted: "",
      mfaPendingExpires: "",
      mfaLoginChallenge: "",
      mfaLoginChallengeExpires: "",
    } });

    await createAuditEvent({
      actor: user._id,
      action: "user.login",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { owner: String(user._id), role: normalizedRole },
    });

    issueSessionCookie(res, user);
    res.status(200).json(buildUserResponse(user));
  } catch (error) {
    sendServerError(req, res, error, "loginUser");
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const token = String(req.body?.token || "");
    if (!/^[a-f\d]{64}$/i.test(token)) return res.status(400).json({ message: "Verification link is invalid or has expired." });

    const user = await User.findOneAndUpdate(
      { emailVerificationToken: hashResetToken(token), emailVerificationExpires: { $gt: new Date() }, emailVerified: false, status: "active" },
      { $set: { emailVerified: true, emailVerificationToken: "" }, $unset: { emailVerificationExpires: 1 } },
      { returnDocument: "after" }
    );
    if (!user) return res.status(400).json({ message: "Verification link is invalid or has expired. Request a new link if needed." });

    const adminEmails = String(process.env.ADMIN_EMAILS || "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (adminEmails.includes(user.email) && !(await User.exists({ role: { $in: ["admin", "administrator"] }, status: "active" }))) {
      try {
        // Mongo's built-in unique _id serializes simultaneous claims, even before secondary indexes build.
        await AdminBootstrap.create({ _id: "initial-admin", user: user._id });
        const promoted = await User.findOneAndUpdate(
          { _id: user._id, emailVerified: true, status: "active" },
          { $set: { role: "admin", initialAdmin: true } },
          { returnDocument: "after" }
        );
        if (promoted) await createAuditEvent({ actor: user._id, action: "user.admin_bootstrapped", entityType: "User", entityId: user._id, req, metadata: { owner: String(user._id), bootstrap: "verified_allow_list" } });
      } catch (error) {
        if (error?.code !== 11000) throw error;
      }
    }

    await createAuditEvent({ actor: user._id, action: "user.email_verified", entityType: "User", entityId: user._id, req, metadata: { owner: String(user._id) } });
    res.status(200).json({ message: "Email verified. You can now sign in." });
  } catch (error) {
    sendServerError(req, res, error, "verifyEmail");
  }
};

export const resendVerificationEmail = async (req, res) => {
  try {
    const normalizedEmail = cleanEmail(req.body?.email);
    if (normalizedEmail && isEmail(normalizedEmail)) {
      const user = await User.findOne({ email: normalizedEmail, emailVerified: false, status: "active" });
      if (user) {
        try {
          await sendVerificationEmail(user);
          await createAuditEvent({ actor: user._id, action: "user.email_verification_resent", entityType: "User", entityId: user._id, req, metadata: { owner: String(user._id) } });
        } catch (error) {
          console.error(JSON.stringify({ level: "error", requestId: req.id, context: "email-verification-resend", message: error.message }));
        }
      }
    }
    res.status(200).json({ message: "If the account needs verification, a new link has been sent." });
  } catch (error) {
    sendServerError(req, res, error, "resendVerificationEmail");
  }
};

const GENERIC_RESET_MESSAGE = "If that email is registered, a password reset link has been sent.";

export const requestPasswordReset = async (req, res) => {
  try {
    const normalizedEmail = cleanEmail(req.body?.email);
    if (!normalizedEmail) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email: normalizedEmail });

    // Same answer for unknown and suspended accounts: no account enumeration.
    if (!user || user.status === "suspended") {
      return res.status(200).json({ message: GENERIC_RESET_MESSAGE });
    }

    const resetToken = createResetToken();
    const frontendUrl = String(process.env.FRONTEND_URL || "http://localhost:5173").trim().replace(/\/$/, "");
    const resetUrl = new URL("/reset-password/new", frontendUrl);
    resetUrl.searchParams.set("token", resetToken);

    user.passwordResetToken = hashResetToken(resetToken);
    user.passwordResetExpires = new Date(Date.now() + 1000 * 60 * getResetLinkExpiryMinutes());
    await user.save();

    try {
      const safeName = escapeHtml(user.name);
      const safeResetUrl = escapeHtml(resetUrl.toString());
      await sendEmail({
        to: user.email,
        subject: "Reset your WorkCreda password",
        text: `Hello ${user.name},\n\nUse this link to reset your password: ${resetUrl.toString()}\n\nThis link will expire in ${getResetLinkExpiryMinutes()} minutes and can only be used once.\n\nIf you did not request this, you can ignore this email.`,
        html: `
          <p>Hello ${safeName},</p>
          <p>Use the link below to reset your WorkCreda password:</p>
          <p><a href="${safeResetUrl}" style="display:inline-block;padding:12px 20px;background:#0e7490;color:#fff;text-decoration:none;border-radius:8px;">Reset password</a></p>
          <p>This link will expire in ${getResetLinkExpiryMinutes()} minutes and can only be used once.</p>
          <p>If you did not request this, you can ignore this email.</p>
        `,
      });
    } catch (emailError) {
      console.error(JSON.stringify({ level: "error", requestId: req.id, context: "password-reset-email", message: emailError.message }));

      user.passwordResetToken = "";
      user.passwordResetExpires = undefined;
      await user.save();

      await createAuditEvent({
        actor: user._id,
        action: "user.password_reset_requested",
        entityType: "User",
        entityId: user._id,
        outcome: "failure",
        req,
        metadata: { owner: String(user._id), emailDelivery: "failed" },
      });

      // In production answer generically (a 503 only for real accounts would reveal them).
      if (isProduction()) return res.status(200).json({ message: GENERIC_RESET_MESSAGE });

      const notConfigured = emailError instanceof EmailServiceError && emailError.message === EMAIL_NOT_CONFIGURED_MESSAGE;
      return res.status(503).json({
        success: false,
        message: notConfigured
          ? "Email service is not configured. A reset link cannot be sent."
          : "Unable to send the reset link. Please check email configuration and try again.",
      });
    }

    await createAuditEvent({
      actor: user._id,
      action: "user.password_reset_requested",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { owner: String(user._id) },
    });

    res.status(200).json({ message: GENERIC_RESET_MESSAGE });
  } catch (error) {
    sendServerError(req, res, error, "requestPasswordReset");
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (!password || !token) {
      return res.status(400).json({ message: "A reset link and new password are required" });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ message: passwordError });
    if (!/^[a-f\d]{64}$/i.test(String(token))) return res.status(400).json({ message: "Reset link is invalid or has expired" });

    const user = await User.findOneAndUpdate(
      { passwordResetToken: hashResetToken(token), passwordResetExpires: { $gt: new Date() } },
      { $set: { password: await bcrypt.hash(password, 10), passwordResetToken: "", passwordChangedAt: new Date() }, $unset: { passwordResetExpires: 1 } },
      { returnDocument: "after" }
    );
    if (!user) return res.status(400).json({ message: "Reset link is invalid or has expired" });

    await createAuditEvent({
      actor: user._id,
      action: "user.password_reset",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { owner: String(user._id) },
    });

    res.status(200).json({ message: "Password reset successful" });
  } catch (error) {
    sendServerError(req, res, error, "resetPassword");
  }
};

export const getMe = async (req, res) => {
  res.status(200).json(buildUserResponse(req.user));
};

export const logoutUser = async (req, res) => {
  clearSessionCookie(res);
  res.status(200).json({ message: "Signed out successfully." });
};

// PATCH /me — allow-listed profile fields only (no role / status / email changes here).
export const updateMe = async (req, res) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) {
      const name = normalizeText(req.body.name, 100);
      if (!name) return res.status(400).json({ message: "Name cannot be empty" });
      updates.name = name;
    }
    if (req.body.bio !== undefined) updates.bio = normalizeText(req.body.bio, 2000);
    if (req.body.skills !== undefined) updates.skills = normalizeStringList(req.body.skills, 30, 80);
    for (const key of ["github", "linkedin", "portfolio"]) {
      const value = req.body.socialLinks?.[key];
      if (value !== undefined) {
        const url = safeUrl(value);
        if (value && !url) return res.status(400).json({ message: `The ${key} link must be a valid http(s) URL` });
        updates[`socialLinks.${key}`] = url;
      }
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { returnDocument: "after", runValidators: true });
    await createAuditEvent({
      actor: req.user._id,
      action: "user.profile_updated",
      entityType: "User",
      entityId: req.user._id,
      req,
      metadata: { owner: String(req.user._id), fields: Object.keys(updates) },
    });
    res.status(200).json(buildUserResponse(user));
  } catch (error) {
    sendServerError(req, res, error, "updateMe");
  }
};
