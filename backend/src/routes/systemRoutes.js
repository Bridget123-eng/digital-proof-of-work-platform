import express from "express";
import protect, { authorize } from "../middleware/authMiddleware.js";
import { validateObjectIdParams } from "../middleware/validateObjectId.js";
import {
  createAdminUser,
  createBadgeAward,
  getAdminOverview,
  getAuditEvents,
  getBadgeAwards,
  getMyBadges,
  getNotifications,
  getAcademicCategories,
  getSystemConfig,
  getSystemExport,
  listUsers,
  markNotificationRead,
  resetUserAccount,
  seedDemoData,
  deleteBadgeAward,
  deleteUserAccount,
  updateUserRole,
  updateSystemConfig,
} from "../controllers/systemController.js";

const router = express.Router();

router.get("/notifications", protect, getNotifications);
router.get("/academic-categories", protect, authorize("student"), getAcademicCategories);
router.patch("/notifications/:id/read", validateObjectIdParams("id"), protect, markNotificationRead);
router.get("/badges/me", protect, getMyBadges);
router.get("/audit", protect, getAuditEvents);
router.get("/admin-overview", protect, authorize("admin"), getAdminOverview);
router.get("/config", protect, authorize("admin"), getSystemConfig);
router.put("/config", protect, authorize("admin"), updateSystemConfig);
router.get("/exports/:type", protect, authorize("admin"), getSystemExport);
router.get("/users", protect, authorize("admin"), listUsers);
router.post("/users", protect, authorize("admin"), createAdminUser);
router.patch("/users/:id", validateObjectIdParams("id"), protect, authorize("admin"), updateUserRole);
router.delete("/users/:id", validateObjectIdParams("id"), protect, authorize("admin"), deleteUserAccount);
router.post("/users/:id/reset-account", validateObjectIdParams("id"), protect, authorize("admin"), resetUserAccount);
router.get("/badges", protect, authorize("admin"), getBadgeAwards);
router.post("/badges", protect, authorize("admin"), createBadgeAward);
router.delete("/badges/:id", validateObjectIdParams("id"), protect, authorize("admin"), deleteBadgeAward);
router.post("/seed-demo", protect, authorize("admin"), seedDemoData);

export default router;
