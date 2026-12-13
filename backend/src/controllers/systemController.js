import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import AuditEvent from "../models/AuditEvent.js";
import Badge from "../models/Badge.js";
import Notification from "../models/Notification.js";
import Portfolio from "../models/Portfolio.js";
import Project from "../models/Project.js";
import SystemConfig from "../models/SystemConfig.js";
import User from "../models/user.js";
import RecruiterApplication from "../models/RecruiterApplication.js";
import crypto from "node:crypto";
import { scoreEvidence as analyzeProject } from "../utils/scoring.js";
import { sendServerError } from "../utils/http.js";
import { validatePassword } from "./authController.js";
import { normalizeRole } from "../utils/roles.js";
import { clampInt, queryString } from "../utils/text.js";
import { createAuditEvent } from "../utils/audit.js";
import { DEFAULT_ACADEMIC_CATEGORIES, normalizeAcademicCategories } from "../utils/academicCategories.js";

const allowedRoles = new Set(["student", "verifier", "reviewer", "recruiter", "mentor", "admin", "administrator"]);
const allowedStatuses = new Set(["active", "suspended"]);
const privateUserFields = "-password -passwordResetToken -passwordResetExpires -emailVerificationToken -emailVerificationExpires";
const criticalAuditActions = new Set([
  "user.login",
  "user.admin_updated",
  "user.admin_created",
  "user.admin_bootstrapped",
  "user.account_reset",
  "recruiter.application_submitted",
  "recruiter.application_approved",
  "recruiter.application_rejected",
  "project.reviewed",
  "badge.created",
  "badge.deleted",
  "config.updated",
  "data.exported",
  "demo.seeded",
  "notification.read",
]);
const defaultSystemConfig = {
  academicCategories: DEFAULT_ACADEMIC_CATEGORIES,
  badgeRules: ["Verified Proof of Work", "Top Contributor", "AI Developer", "Research Scholar"],
  verificationCriteria: [
    "Repository and description consistency",
    "Evidence link validity",
    "Reviewer decision with audit record",
  ],
  aiSettings: {
    mode: "deterministic fallback",
    humanReviewRequired: true,
  },
  notificationTemplates: ["status", "review", "system"],
};

const cleanEmail = (email) => String(email || "").trim().toLowerCase();
const trimText = (value, maxLength = 500) => String(value || "").trim().slice(0, maxLength);
// Cryptographically secure one-time password (Math.random is predictable).
const buildTempPassword = () => `Reset-${crypto.randomBytes(9).toString("base64url")}-42a`;
const normalizeStringList = (value, maxItems = 20, maxLength = 120) => {
  const source = Array.isArray(value)
    ? value
    : String(value || "")
        .split("\n")
        .map((item) => item.trim());

  return [...new Set(source.filter(Boolean).map((item) => item.slice(0, maxLength)))].slice(0, maxItems);
};
const normalizeConfigPayload = (payload = {}) => ({
  academicCategories: normalizeAcademicCategories(payload.academicCategories ?? defaultSystemConfig.academicCategories),
  badgeRules: normalizeStringList(payload.badgeRules ?? defaultSystemConfig.badgeRules, 20, 120),
  verificationCriteria: normalizeStringList(payload.verificationCriteria ?? defaultSystemConfig.verificationCriteria, 20, 160),
  aiSettings: {
    mode: trimText(payload.aiSettings?.mode || defaultSystemConfig.aiSettings.mode, 120),
    humanReviewRequired: payload.aiSettings?.humanReviewRequired !== false,
  },
  notificationTemplates: normalizeStringList(payload.notificationTemplates ?? defaultSystemConfig.notificationTemplates, 20, 80),
});
const serializeConfig = (config) => ({
  academicCategories: normalizeAcademicCategories(config.academicCategories),
  badgeRules: config.badgeRules || [],
  verificationCriteria: config.verificationCriteria || [],
  aiSettings: {
    mode: config.aiSettings?.mode || defaultSystemConfig.aiSettings.mode,
    humanReviewRequired: config.aiSettings?.humanReviewRequired !== false,
  },
  notificationTemplates: config.notificationTemplates || [],
  updatedAt: config.updatedAt,
});
const getOrCreateSystemConfig = async () =>
  SystemConfig.findOneAndUpdate(
    { key: "platform" },
    { $setOnInsert: { key: "platform", ...normalizeConfigPayload(defaultSystemConfig) } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

export const getNotifications = async (req, res) => {
  try {
    const limit = clampInt(req.query.limit, { min: 1, max: 100, fallback: 30 });
    const cursor = queryString(req.query.cursor, 24);
    const filter = { user: req.user._id };
    if (/^[a-f\d]{24}$/i.test(cursor)) filter._id = { $lt: cursor }; // cursor pagination (newest first)
    const type = queryString(req.query.type, 20);
    if (["status", "review", "system"].includes(type)) filter.type = type;
    if (req.query.unread === "true") filter.read = false;

    const notifications = await Notification.find(filter).sort({ _id: -1 }).limit(limit);
    if (notifications.length === limit) res.set("X-Next-Cursor", String(notifications[notifications.length - 1]._id));
    res.status(200).json(notifications);
  } catch (error) {
    sendServerError(req, res, error, "getNotifications");
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true },
      { returnDocument: "after" }
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    await createAuditEvent({
      actor: req.user._id,
      action: "notification.read",
      entityType: "Notification",
      entityId: notification._id,
      metadata: { owner: String(req.user._id) },
    });

    res.status(200).json(notification);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const getMyBadges = async (req, res) => {
  try {
    const badges = await Badge.find({ user: req.user._id })
      .populate("project", "title")
      .sort({ createdAt: -1 });

    res.status(200).json(badges);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const getAuditEvents = async (req, res) => {
  try {
    const limit = clampInt(req.query.limit, { min: 1, max: 200, fallback: 100 });
    const query =
      req.user.role === "admin"
        ? {}
        : { $or: [{ actor: req.user._id }, { "metadata.owner": String(req.user._id) }] };

    const action = queryString(req.query.action, 60);
    if (action) query.action = action;
    const outcome = queryString(req.query.outcome, 20);
    if (["success", "denied", "failure"].includes(outcome)) query.outcome = outcome;
    const cursor = queryString(req.query.cursor, 24);
    if (/^[a-f\d]{24}$/i.test(cursor)) query._id = { $lt: cursor };

    const events = await AuditEvent.find(query)
      .populate("actor", "name email role")
      .sort({ _id: -1 })
      .limit(limit);

    if (events.length === limit) res.set("X-Next-Cursor", String(events[events.length - 1]._id));
    res.status(200).json(events);
  } catch (error) {
    sendServerError(req, res, error, "getAuditEvents");
  }
};

export const listUsers = async (req, res) => {
  try {
    const users = await User.find().select(privateUserFields).sort({ createdAt: -1 });
    res.status(200).json(users);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const createAdminUser = async (req, res) => {
  try {
    const { name, email, role = "student", password } = req.body;
    const normalizedEmail = cleanEmail(email);
    const normalizedRole = normalizeRole(role);
    if (normalizedRole === "recruiter") {
      return res.status(400).json({ message: "Recruiter accounts must come from an approved recruiter application." });
    }
    const nextPassword = trimText(password, 120) || buildTempPassword();

    if (!trimText(name, 120) || !normalizedEmail) {
      return res.status(400).json({ message: "Name and email are required" });
    }

    if (!allowedRoles.has(role) && !allowedRoles.has(normalizedRole)) {
      return res.status(400).json({ message: "Invalid role selected" });
    }

    const passwordError = validatePassword(nextPassword);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(400).json({ message: "A user with that email already exists" });
    }

    const hashedPassword = await bcrypt.hash(nextPassword, 10);

    const user = await User.create({
      name: trimText(name, 120),
      email: normalizedEmail,
      username: normalizedEmail,
      password: hashedPassword,
      role: normalizedRole,
      status: "active",
      createdBy: req.user._id,
    });

    await createAuditEvent({
      actor: req.user._id,
      action: "user.admin_created",
      entityType: "User",
      entityId: user._id,
      metadata: { owner: String(user._id), role: normalizedRole, email: normalizedEmail },
    });

    res.status(201).json({
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
      },
      temporaryPassword: nextPassword,
    });
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const updateUserRole = async (req, res) => {
  try {
    const { role, status, assignedVerifier } = req.body;
    const updates = {};

    if (role) {
      if (!allowedRoles.has(role)) {
        return res.status(400).json({ message: "Invalid role selected" });
      }

      updates.role = normalizeRole(role);
    }

    if (status) {
      if (!allowedStatuses.has(status)) {
        return res.status(400).json({ message: "Invalid account status" });
      }

      updates.status = status;
    }

    if (assignedVerifier !== undefined) {
      if (!assignedVerifier) {
        updates.$unset = { assignedVerifier: "" };
      } else {
        const verifier = await User.findOne({
          _id: assignedVerifier,
          role: "reviewer",
          status: "active",
        });

        if (!verifier) {
          return res.status(400).json({ message: "Assigned reviewer must be an active reviewer account" });
        }

        updates.assignedVerifier = verifier._id;
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid updates provided" });
    }

    if (String(req.user._id) === String(req.params.id) && updates.status === "suspended") {
      return res.status(400).json({ message: "Administrators cannot suspend their own account" });
    }

    // Never allow the platform to be left without an active administrator.
    const target = await User.findById(req.params.id).select("role status");
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }
    if (updates.role === "recruiter" && normalizeRole(target.role) !== "recruiter") {
      const approvedApplication = await RecruiterApplication.exists({ applicant: target._id, status: "approved" });
      if (!approvedApplication) return res.status(400).json({ message: "Approve a recruiter application before granting recruiter access." });
    }
    const losesAdmin =
      normalizeRole(target.role) === "admin" &&
      ((updates.role && updates.role !== "admin") || updates.status === "suspended");
    if (losesAdmin) {
      const otherAdmins = await User.countDocuments({
        _id: { $ne: target._id },
        role: { $in: ["admin", "administrator"] },
        status: "active",
      });
      if (!otherAdmins) {
        return res.status(400).json({ message: "At least one active administrator must remain." });
      }
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      returnDocument: "after",
    }).select(privateUserFields);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    await createAuditEvent({
      actor: req.user._id,
      action: "user.admin_updated",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { ...updates, previousRole: normalizeRole(target.role), previousStatus: target.status, owner: String(user._id) },
    });

    res.status(200).json(user);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const deleteUserAccount = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("name email role");
    if (!user) return res.status(404).json({ message: "User not found." });
    const role = normalizeRole(user.role);
    if (role === "admin") {
      return res.status(400).json({ message: "Administrator accounts cannot be deleted here." });
    }
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot delete your own account." });
    }

    const applications = await RecruiterApplication.find({ applicant: user._id }).select("documents.fileId");
    if (mongoose.connection.readyState === 1) {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "recruiterApplicationDocuments" });
      for (const application of applications) {
        for (const document of application.documents || []) {
          try { await bucket.delete(document.fileId); } catch (error) {
            if (error?.code !== "ENOENT") throw error;
          }
        }
      }
    }

    const projects = await Project.find({ user: user._id }).select("_id");
    const projectIds = projects.map((project) => project._id);
    await Promise.all([
      Portfolio.deleteMany({ studentId: user._id }),
      Project.deleteMany({ user: user._id }),
      Badge.deleteMany({ $or: [{ user: user._id }, { project: { $in: projectIds } }] }),
      Notification.deleteMany({ user: user._id }),
      RecruiterApplication.deleteMany({ applicant: user._id }),
      User.updateMany({ assignedVerifier: user._id }, { $unset: { assignedVerifier: "" } }),
    ]);
    await createAuditEvent({
      actor: req.user._id,
      action: "user.account_deleted",
      entityType: "User",
      entityId: user._id,
      req,
      metadata: { owner: String(user._id), deletedRole: role, deletedEmail: user.email, deletedName: user.name },
    });
    await User.deleteOne({ _id: user._id });
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);
    return res.status(200).json({ message: `${roleLabel} account and associated workspace data deleted.` });
  } catch (error) {
    sendServerError(req, res, error, "deleteUserAccount");
  }
};

export const resetUserAccount = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const temporaryPassword = buildTempPassword();
    user.password = await bcrypt.hash(temporaryPassword, 10);
    user.status = "active";
    user.username = user.username || user.email;
    user.passwordChangedAt = new Date(); // revoke every existing session
    user.passwordResetToken = "";
    user.passwordResetExpires = undefined;
    await user.save();

    await createAuditEvent({
      actor: req.user._id,
      action: "user.account_reset",
      entityType: "User",
      entityId: user._id,
      metadata: { owner: String(user._id), status: user.status },
    });

    res.status(200).json({
      message: "Account reset successfully",
      temporaryPassword,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    });
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const getBadgeAwards = async (req, res) => {
  try {
    const badges = await Badge.find()
      .populate("user", "name email role")
      .populate("project", "title")
      .populate("awardedBy", "name email")
      .sort({ createdAt: -1 })
      .limit(100);

    res.status(200).json(badges);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const deleteBadgeAward = async (req, res) => {
  try {
    const badge = await Badge.findById(req.params.id);

    if (!badge) {
      return res.status(404).json({ message: "Badge not found" });
    }

    await Badge.findByIdAndDelete(badge._id);

    await createAuditEvent({
      actor: req.user._id,
      action: "badge.deleted",
      entityType: "Badge",
      entityId: badge._id,
      metadata: { owner: String(badge.user), name: badge.name },
    });

    res.status(200).json({ message: "Badge removed successfully" });
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const createBadgeAward = async (req, res) => {
  try {
    const { userId, name, description = "", level = "bronze" } = req.body;

    if (!userId || !trimText(name, 120)) {
      return res.status(400).json({ message: "Target user and badge name are required" });
    }

    if (!["bronze", "silver", "gold"].includes(level)) {
      return res.status(400).json({ message: "Invalid badge level" });
    }

    const targetUser = await User.findById(userId);

    if (!targetUser) {
      return res.status(404).json({ message: "Target user not found" });
    }

    const badge = await Badge.create({
      user: targetUser._id,
      name: trimText(name, 120),
      description: trimText(description, 300),
      level,
      awardedBy: req.user._id,
    });

    await Notification.create({
      user: targetUser._id,
      title: "New badge awarded",
      message: `You received the "${badge.name}" badge.`,
      type: "status",
    });

    await createAuditEvent({
      actor: req.user._id,
      action: "badge.created",
      entityType: "Badge",
      entityId: badge._id,
      metadata: { owner: String(targetUser._id), level: badge.level, name: badge.name },
    });

    const populatedBadge = await badge.populate("user", "name email role");

    res.status(201).json(populatedBadge);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "A badge with that name already exists for this project scope" });
    }

    sendServerError(req, res, error, "systemController");
  }
};

export const getSystemConfig = async (req, res) => {
  try {
    const config = await getOrCreateSystemConfig();
    res.status(200).json(serializeConfig(config));
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const getAcademicCategories = async (req, res) => {
  try {
    const config = await getOrCreateSystemConfig();
    res.status(200).json(normalizeAcademicCategories(config.academicCategories));
  } catch (error) {
    sendServerError(req, res, error, "getAcademicCategories");
  }
};

export const updateSystemConfig = async (req, res) => {
  try {
    const normalizedConfig = normalizeConfigPayload(req.body);
    const config = await SystemConfig.findOneAndUpdate(
      { key: "platform" },
      normalizedConfig,
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    await createAuditEvent({
      actor: req.user._id,
      action: "config.updated",
      entityType: "SystemConfig",
      entityId: config._id,
      metadata: { owner: "platform" },
    });

    res.status(200).json(serializeConfig(config));
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

const getAdminOverviewPayload = async () => {
  const [
    totalUsers,
    totalProjects,
    pendingVerifications,
    rejectedSubmissions,
    verifiedProjects,
    activeRecruiters,
    totalRecruiters,
    usersByRole,
    suspendedUsers,
    recentAuditEvents,
    recentBadges,
    recentNotifications,
    pendingQueue,
    verifiedProjectsWithDates,
    config,
    portfolioCount,
    badgeCount,
    notificationCount,
  ] = await Promise.all([
    User.countDocuments(),
    Project.countDocuments(),
    Project.countDocuments({ verificationStatus: "pending" }),
    Project.countDocuments({ verificationStatus: "rejected" }),
    Project.countDocuments({ verificationStatus: "verified" }),
    User.countDocuments({ role: "recruiter", status: "active" }),
    User.countDocuments({ role: "recruiter" }),
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    User.countDocuments({ status: "suspended" }),
    AuditEvent.find()
      .populate("actor", "name email role")
      .sort({ createdAt: -1 })
      .limit(60)
      .lean(),
    Badge.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(12)
      .lean(),
    Notification.find().sort({ createdAt: -1 }).limit(12).lean(),
    Project.find({ verificationStatus: "pending" })
      .populate("user", "name email")
      .sort({ createdAt: 1 })
      .limit(20)
      .lean(),
    Project.find({
      verificationStatus: "verified",
      reviewedAt: { $exists: true },
    })
      .select("createdAt reviewedAt")
      .lean(),
    getOrCreateSystemConfig(),
    Portfolio.countDocuments(),
    Badge.countDocuments(),
    Notification.countDocuments(),
  ]);

  const approvalRate = totalProjects ? Math.round((verifiedProjects / totalProjects) * 100) : 0;
  const turnaroundHours = verifiedProjectsWithDates
    .map((project) => {
      const createdAt = new Date(project.createdAt).getTime();
      const reviewedAt = new Date(project.reviewedAt).getTime();
      return reviewedAt > createdAt ? (reviewedAt - createdAt) / (1000 * 60 * 60) : null;
    })
    .filter((value) => value !== null);
  const averageTurnaroundHours = turnaroundHours.length
    ? Number((turnaroundHours.reduce((sum, value) => sum + value, 0) / turnaroundHours.length).toFixed(1))
    : 0;

  const verificationBottlenecks = pendingQueue
    .filter((project) => Date.now() - new Date(project.createdAt).getTime() > 1000 * 60 * 60 * 24)
    .map((project) => ({
      _id: project._id,
      title: project.title,
      owner: project.user?.name || "Unknown",
      waitingHours: Math.round((Date.now() - new Date(project.createdAt).getTime()) / (1000 * 60 * 60)),
    }));

  const criticalActivities = recentAuditEvents
    .filter((event) => criticalAuditActions.has(event.action))
    .slice(0, 20);

  return {
    metrics: {
      totalUsers,
      totalProjects,
      pendingVerifications,
      rejectedSubmissions,
      approvalRate,
      averageTurnaroundHours,
      activeRecruiters,
      totalRecruiters,
      suspendedUsers,
    },
    userBreakdown: usersByRole.map((entry) => ({
      role: normalizeRole(entry._id),
      count: entry.count,
    })),
    verificationManagement: {
      pendingVerifications,
      rejectedSubmissions,
      reviewBottlenecks: verificationBottlenecks,
      queueSample: pendingQueue.slice(0, 8),
    },
    badges: recentBadges,
    auditTrail: criticalActivities,
    monitoring: {
      api: "ok",
      database: "connected",
      aiService: "deterministic analyzer active",
      storageUsage: {
        projects: totalProjects,
        portfolios: portfolioCount,
        badges: badgeCount,
        notifications: notificationCount,
      },
      backgroundJobs: "inline processing",
    },
    configuration: serializeConfig(config),
    recentNotifications,
  };
};

export const getAdminOverview = async (req, res) => {
  try {
    const overview = await getAdminOverviewPayload();
    res.status(200).json(overview);
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const getSystemExport = async (req, res) => {
  try {
    const { type } = req.params;
    let payload;

    if (type === "users") {
      payload = await User.find().select(privateUserFields).sort({ createdAt: -1 }).lean();
    } else if (type === "audit") {
      payload = await AuditEvent.find()
        .populate("actor", "name email role")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();
    } else if (type === "analytics") {
      payload = await getAdminOverviewPayload();
    } else {
      return res.status(400).json({ message: "Unsupported export type" });
    }

    await createAuditEvent({
      actor: req.user._id,
      action: "data.exported",
      entityType: "SystemExport",
      metadata: { owner: "platform", type },
    });

    res.status(200).json({
      type,
      exportedAt: new Date().toISOString(),
      payload,
    });
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};

export const seedDemoData = async (req, res) => {
  try {
    // The demo seed creates accounts with a publicly known password (incl. an admin).
    // It must never run in production unless explicitly enabled for a demo environment.
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
      return res.status(403).json({ message: "Demo data is disabled in production." });
    }
    const password = await bcrypt.hash("Password123!", 10);
    const demoUsers = [
      { name: "Asha Student", email: "student@dpow.demo", role: "student" },
      { name: "Vikram Reviewer", email: "reviewer@dpow.demo", role: "reviewer" },
      { name: "Riya Recruiter", email: "recruiter@dpow.demo", role: "recruiter" },
      { name: "Admin User", email: "admin@dpow.demo", role: "admin" },
    ];

    const users = {};

    for (const demoUser of demoUsers) {
      users[demoUser.role] = await User.findOneAndUpdate(
        { email: demoUser.email },
        { ...demoUser, password },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
      );
    }

    const analysis = analyzeProject({
      title: "Campus Placement Analytics",
      description:
        "A full stack dashboard that tracks placement readiness, student skills, interview rounds, recruiter feedback, and verified outcomes for a college training cell.",
      skills: ["React", "Node.js", "MongoDB", "Analytics"],
      githubLink: "https://github.com/demo/campus-placement-analytics",
      liveLink: "https://demo.example.com",
    });

    const project = await Project.findOneAndUpdate(
      { user: users.student._id, title: "Campus Placement Analytics" },
      {
        user: users.student._id,
        title: "Campus Placement Analytics",
        description:
          "A full stack dashboard that tracks placement readiness, student skills, interview rounds, recruiter feedback, and verified outcomes for a college training cell.",
        skills: ["React", "Node.js", "MongoDB", "Analytics"],
        githubLink: "https://github.com/demo/campus-placement-analytics",
        liveLink: "https://demo.example.com",
        visibility: "public",
        evidenceType: "repository",
        verificationStatus: "verified",
        reviewedBy: users.reviewer._id,
        reviewedAt: new Date(),
        reviewNote: "Repository, live demo, and description are consistent.",
        analysis,
      },
      { upsert: true, returnDocument: "after" }
    );

    await Portfolio.findOneAndUpdate(
      { studentId: users.student._id },
      {
        studentId: users.student._id,
        bio: "Full-stack student focused on employability tools and practical analytics.",
        skills: ["React", "Node.js", "MongoDB", "Analytics"],
        githubLink: "https://github.com/demo-student",
        projects: [project._id],
      },
      { upsert: true, returnDocument: "after" }
    );

    await Badge.findOneAndUpdate(
      { user: users.student._id, project: project._id, name: "Verified Proof of Work" },
      {
        user: users.student._id,
        project: project._id,
        name: "Verified Proof of Work",
        description: "Demo badge awarded for verified repository evidence.",
        level: "gold",
        awardedBy: users.reviewer._id,
      },
      { upsert: true, returnDocument: "after" }
    );

    await Notification.create({
      user: users.student._id,
      title: "Demo data ready",
      message: "Your verified proof-of-work demo profile is ready to present.",
      type: "system",
    });

    await createAuditEvent({
      actor: req.user._id,
      action: "demo.seeded",
      entityType: "Project",
      entityId: project._id,
    });

    res.status(200).json({
      message: "Demo data seeded",
      credentials: demoUsers.map(({ email, role }) => ({
        email,
        role,
        password: "Password123!",
      })),
    });
  } catch (error) {
    sendServerError(req, res, error, "systemController");
  }
};
