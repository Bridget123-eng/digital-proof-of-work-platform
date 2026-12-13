import mongoose from "mongoose";

const adminBootstrapSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  claimedAt: { type: Date, default: Date.now },
}, { versionKey: false });

export default mongoose.models.AdminBootstrap || mongoose.model("AdminBootstrap", adminBootstrapSchema);
