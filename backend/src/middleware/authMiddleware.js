import jwt from "jsonwebtoken";
import User from "../models/user.js";
import { createAuditEvent } from "../utils/audit.js";
import { hasAnyRole, normalizeRole } from "../utils/roles.js";
import { readSessionToken } from "./sessionCookies.js";

const protect = async (req, res, next) => {
  const token = readSessionToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.purpose) return res.status(401).json({ message: "Session expired or invalid. Please sign in again." });
    const user = await User.findById(decoded.id).select("-password -passwordResetToken -passwordResetExpires -emailVerificationToken -emailVerificationExpires");

    if (!user || user.status === "suspended" || !user.emailVerified) {
      return res.status(401).json({ message: "Account is not allowed to perform this action" });
    }

    // Session revocation: a password change/reset invalidates older tokens.
    if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
      return res.status(401).json({ message: "Session expired or invalid. Please sign in again." });
    }

    // Always work with the canonical role (administrator -> admin, verifier -> reviewer).
    user.role = normalizeRole(user.role);
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: "Session expired or invalid. Please sign in again." });
  }
};

export const optionalProtect = async (req, res, next) => {
  const token = readSessionToken(req);
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.purpose) return next();
    const user = await User.findById(decoded.id).select("-password -passwordResetToken -passwordResetExpires -emailVerificationToken -emailVerificationExpires");
    if (!user || user.status === "suspended" || !user.emailVerified) return next();
    if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000) return next();
    user.role = normalizeRole(user.role);
    req.user = user;
  } catch {
    // An invalid optional session is treated as anonymous; private resources still return 404.
  }
  return next();
};

// Server-side authorisation. The frontend hides things for convenience; this is the authority.
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !hasAnyRole(req.user.role, roles)) {
      // Generic message to the client, security event for the audit trail (guide 3.7.2).
      createAuditEvent({
        actor: req.user?._id,
        action: "security.permission_denied",
        entityType: "Route",
        outcome: "denied",
        req,
        metadata: { method: req.method, path: req.originalUrl.split("?")[0], role: req.user?.role },
      });
      return res.status(403).json({ message: "You do not have permission to perform this action" });
    }
    return next();
  };

export default protect;
