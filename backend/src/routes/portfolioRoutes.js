import express from "express";

import protect, { authorize } from "../middleware/authMiddleware.js";
import { validateObjectIdParams } from "../middleware/validateObjectId.js";
import {
  createPortfolio,
  getMyPortfolio,
  updatePortfolio,
  getPublicPortfolio,
} from "../controllers/portfolioController.js";

const router = express.Router();

// Only students own a portfolio. Other roles cannot create or edit one.
router.post("/", protect, authorize("student"), createPortfolio);
router.get("/me", protect, getMyPortfolio);
// Non-students may edit their own profile fields (bio, skills, image); only students get a portfolio document.
router.put("/", protect, updatePortfolio);

// Public, allow-listed views
router.get("/user/:userId", validateObjectIdParams("userId"), getPublicPortfolio);
router.get("/:id", validateObjectIdParams("id"), getPublicPortfolio);

export default router;
