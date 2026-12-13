import mongoose from "mongoose";

// Every review is stored as its own append-only record, so rejected / disputed decisions
// keep their history (guide 3.7.2) even after the project status changes again.
const reviewDecisionSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    kind: { type: String, enum: ["review", "resubmission"], default: "review" },
    fromStatus: { type: String, required: true },
    toStatus: { type: String, required: true },
    note: { type: String, default: "", trim: true },
    scoreAtDecision: { type: Number, default: 0 },
    requestId: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

reviewDecisionSchema.index({ project: 1, createdAt: -1 });
reviewDecisionSchema.index({ reviewer: 1, createdAt: -1 });

export default mongoose.models.ReviewDecision || mongoose.model("ReviewDecision", reviewDecisionSchema);
