import Notification from "../models/Notification.js";

// Failed notifications must never roll back the business transaction (guide 3.7.2).
export const safeNotify = async ({ user, title, message, type = "status" }) => {
  try {
    return await Notification.create({ user, title, message, type });
  } catch (error) {
    console.error(JSON.stringify({ level: "warn", context: "notification", message: error.message }));
    return null;
  }
};
