import mongoose from "mongoose";

const recruiterApplicationSchema = new mongoose.Schema({
  applicant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  companyName: { type: String, required: true, trim: true, maxlength: 160 },
  jobTitle: { type: String, required: true, trim: true, maxlength: 120 },
  workEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  companyWebsite: { type: String, required: true, trim: true, maxlength: 500 },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  documents: [{
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    category: { type: String, enum: ["company_proof", "employment_proof"], required: true },
    name: { type: String, required: true, maxlength: 180 },
    mimeType: { type: String, enum: ["application/pdf", "image/jpeg", "image/png"], required: true },
    size: { type: Number, required: true, max: 4 * 1024 * 1024 },
  }],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  reviewNote: { type: String, default: "", maxlength: 1000 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
}, { timestamps: true });

recruiterApplicationSchema.index({ applicant: 1, createdAt: -1 });
recruiterApplicationSchema.index({ applicant: 1, status: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });

export default mongoose.models.RecruiterApplication || mongoose.model("RecruiterApplication", recruiterApplicationSchema);
