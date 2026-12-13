import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      required: true,
    },

    academicCategory: {
      type: String,
      default: "",
      trim: true,
    },

    skills: {
      type: [String],
      default: [],
    },

    githubLink: {
      type: String,
      default: "",
    },

    liveLink: {
      type: String,
      default: "",
    },

    proofFiles: [
      {
        url: String,
        type: {
          type: String,
          enum: ["image", "video", "document", "link"],
        },
        title: String,
        fileId: mongoose.Schema.Types.ObjectId,
        contentType: String,
        size: Number,
      },
    ],

    certificates: [
      {
        title: {
          type: String,
          default: "",
          trim: true,
        },
        fileUrl: {
          type: String,
          default: "",
          trim: true,
        },
        imageUrl: {
          type: String,
          default: "",
          trim: true,
        },
        issuedBy: {
          type: String,
          default: "",
          trim: true,
        },
        issuedDate: {
          type: Date,
        },
      },
    ],

    evidenceType: {
      type: String,
      enum: ["repository", "certificate", "live_demo", "case_study"],
      default: "repository",
    },

    visibility: {
      type: String,
      enum: ["private", "public"],
      default: "public",
    },

    analysis: {
      score: {
        type: Number,
        default: 0,
      },
      strengths: {
        type: [String],
        default: [],
      },
      risks: {
        type: [String],
        default: [],
      },
      summary: {
        type: String,
        default: "",
      },
      fallbackUsed: {
        type: Boolean,
        default: true,
      },
      // Transparent, stored component scores (guide 3.14): users and reviewers can see WHY.
      components: [
        {
          key: String,
          label: String,
          weight: Number,
          score: Number, // 0..1 raw component score
          points: Number, // score * weight
          explanation: String,
          _id: false,
        },
      ],
      method: { type: String, default: "deterministic" },
      version: { type: String, default: "scoring-v1" },
      model: { type: String, default: "" }, // AI model name when AI assist was used
      aiAssist: {
        used: { type: Boolean, default: false },
        status: { type: String, default: "not_used" }, // not_used | ok | fallback
        suggestions: { type: [String], default: [] },
      },
      analyzedAt: {
        type: Date,
      },
    },

    verificationStatus: {
      type: String,
      enum: ["draft", "pending", "in_review", "verified", "rejected", "changes_requested"],
      default: "pending",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    reviewNote: {
      type: String,
      default: "",
    },

    reviewedAt: {
      type: Date,
    },
    githubData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Provenance / duplicate detection (guide risk: "automated checks cannot prove authorship")
    titleKey: { type: String, default: undefined },
    repoKey: { type: String, default: undefined }, // owner/repo, lower-case
    flags: {
      type: [String],
      default: [],
    },
    idempotencyKey: { type: String, default: undefined },
    submittedAt: { type: Date },
    resubmissionCount: { type: Number, default: 0 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    evidenceHistory: [{
      version: Number,
      digest: String,
      capturedAt: Date,
      snapshot: mongoose.Schema.Types.Mixed,
      _id: false,
    }],
  },
  { timestamps: true }
);

projectSchema.index({ user: 1, verificationStatus: 1, createdAt: -1 });
projectSchema.index({ verificationStatus: 1, createdAt: 1 });
projectSchema.index({ visibility: 1, verificationStatus: 1, updatedAt: -1 });
projectSchema.index({ verificationStatus: 1, reviewedBy: 1, reviewedAt: -1 });
projectSchema.index({ title: "text", description: "text", skills: "text" });
// A student cannot submit the same title twice (race-safe duplicate protection).
projectSchema.index(
  { user: 1, titleKey: 1 },
  { unique: true, partialFilterExpression: { titleKey: { $type: "string" } } }
);
// Idempotency: a retried POST with the same key returns the original record.
projectSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
projectSchema.index({ repoKey: 1 }, { partialFilterExpression: { repoKey: { $type: "string" } } });

export default mongoose.model("Project", projectSchema);
