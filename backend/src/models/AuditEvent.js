import mongoose from "mongoose";

const auditEventSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId },
    outcome: { type: String, enum: ["success", "denied", "failure"], default: "success" },
    requestId: { type: String, default: "" },
    ip: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditEventSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditEventSchema.index({ actor: 1, createdAt: -1 });
auditEventSchema.index({ createdAt: -1 });
auditEventSchema.index({ action: 1, createdAt: -1 });
auditEventSchema.index({ "metadata.owner": 1, createdAt: -1 });

// Audit trail is append-only (guide 3.16: "immutable or append-oriented security events").
const blocked = () => {
  throw new Error("Audit events are append-only and cannot be modified or deleted.");
};
[
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findOneAndReplace",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
].forEach((op) => auditEventSchema.pre(op, blocked));
auditEventSchema.pre("save", function guardResave() {
  if (!this.isNew) blocked();
});

export default mongoose.models.AuditEvent || mongoose.model("AuditEvent", auditEventSchema);
