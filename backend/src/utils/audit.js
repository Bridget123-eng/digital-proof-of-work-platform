import AuditEvent from "../models/AuditEvent.js";

// Audit failures must never break the business transaction (guide 3.7.2), but they are logged loudly.
export const createAuditEvent = async ({
  actor,
  action,
  entityType,
  entityId,
  metadata = {},
  outcome = "success",
  req,
  requestId,
}) => {
  try {
    await AuditEvent.create({
      actor,
      action,
      entityType,
      entityId,
      outcome,
      requestId: requestId || req?.id || "",
      ip: req?.ip || "",
      metadata,
    });
  } catch (error) {
    console.error(JSON.stringify({ level: "error", context: "audit", action, message: error.message }));
  }
};
