import mongoose from "mongoose";
import { DEFAULT_ACADEMIC_CATEGORIES } from "../utils/academicCategories.js";

const systemConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "platform",
    },
    badgeRules: {
      type: [String],
      default: [],
    },
    verificationCriteria: {
      type: [String],
      default: [],
    },
    academicCategories: {
      type: [{ group: String, name: String, isComputing: Boolean }],
      default: () => DEFAULT_ACADEMIC_CATEGORIES,
    },
    aiSettings: {
      mode: {
        type: String,
        default: "deterministic fallback",
      },
      humanReviewRequired: {
        type: Boolean,
        default: true,
      },
    },
    notificationTemplates: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model("SystemConfig", systemConfigSchema);
