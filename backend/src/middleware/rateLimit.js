import crypto from "node:crypto";
import mongoose from "mongoose";
import RateLimitBucket from "../models/RateLimitBucket.js";

const buckets = new Map();

// Drop expired buckets so the map cannot grow forever.
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}, 60 * 1000);
sweeper.unref?.();

export const createRateLimit =
  ({ windowMs, max, message, keyFn }) =>
  async (req, res, next) => {
    if (process.env.NODE_ENV === "test" && process.env.RATE_LIMIT_IN_TESTS !== "true") return next();

    const now = Date.now();
    const key = keyFn ? keyFn(req) : `${req.ip}:${req.method}:${req.originalUrl.split("?")[0]}`;

    if (mongoose.connection.readyState === 1) {
      const hashedKey = crypto.createHash("sha256").update(String(key)).digest("hex");
      const currentDate = new Date(now);
      const resetDate = new Date(now + windowMs);
      try {
        let bucket;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            bucket = await RateLimitBucket.findOneAndUpdate(
              { key: hashedKey },
              [{ $set: {
                count: { $cond: [{ $gt: ["$resetAt", currentDate] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
                resetAt: { $cond: [{ $gt: ["$resetAt", currentDate] }, "$resetAt", resetDate] },
              } }],
              { upsert: true, new: true, setDefaultsOnInsert: true }
            );
            break;
          } catch (error) {
            if (error?.code !== 11000 || attempt === 1) throw error;
          }
        }

        if (bucket.count > max) {
          res.setHeader("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt.getTime() - now) / 1000))));
          return res.status(429).json({ message });
        }
        return next();
      } catch (error) {
        console.error(JSON.stringify({ level: "error", context: "shared-rate-limit", message: error.message }));
        if (process.env.NODE_ENV === "production") return res.status(503).json({ message: "Request protection is temporarily unavailable. Please try again shortly." });
      }
    }

    // Local fallback for development without a database and isolated test runs.
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    current.count += 1;

    if (current.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
      return res.status(429).json({ message });
    }

    return next();
  };

export const authRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many authentication attempts. Please wait and try again.",
});

// Per-account limit: stops password guessing that rotates IP addresses.
export const loginEmailRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many sign-in attempts for this account. Please wait and try again.",
  keyFn: (req) => `login:${String(req.body?.email || "").trim().toLowerCase().slice(0, 254)}`,
});

export const passwordResetRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many password reset attempts. Please wait and try again.",
});

export const accountVerificationRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: "Too many verification requests. Please wait and try again.",
});

export const __resetRateLimitsForTests = () => buckets.clear();
