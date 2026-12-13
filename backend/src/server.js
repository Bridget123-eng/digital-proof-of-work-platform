import dotenv from "dotenv";
import path from "node:path";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// Fail fast on unsafe configuration instead of running with a guessable secret.
const isProduction = process.env.NODE_ENV === "production";
const jwtSecret = String(process.env.JWT_SECRET || "");
if (!jwtSecret || jwtSecret.length < 32 || /change[-_ ]?me|secret|example/i.test(jwtSecret)) {
  const message = "JWT_SECRET must be set to a random value of at least 32 characters (e.g. `node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"`).";
  if (isProduction) {
    console.error(`[config] ${message}`);
    process.exit(1);
  }
  console.warn(`[config] WARNING: ${message}`);
  if (!jwtSecret) process.env.JWT_SECRET = "dev-only-" + Math.random().toString(36).slice(2).padEnd(32, "x");
}

const { default: app } = await import("./app.js");
const { default: connectDB } = await import("./config/db.js");

const requestedPort = Number(process.env.PORT || 5000);
const PORT = Number.isFinite(requestedPort) && requestedPort > 0 ? requestedPort : 5000;

const missingCloudinaryKeys = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].filter(
  (key) => !String(process.env[key] || "").trim()
);
if (missingCloudinaryKeys.length) {
  console.warn(`[cloudinary] Not configured (missing ${missingCloudinaryKeys.join(", ")}). File uploads are not used by the current build.`);
}

let server;

const startServer = async () => {
  // In development a busy port moves to the next one; in production a fixed port is required.
  const maxAttempts = isProduction ? 1 : 5;
  let currentPort = PORT;
  let lastError = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      server = await new Promise((resolve, reject) => {
        const listener = app.listen(currentPort, () => resolve(listener));
        listener.on("error", reject);
      });
      console.log(`Server running on port ${currentPort}`);
      break;
    } catch (error) {
      if (error.code === "EADDRINUSE" && !isProduction) {
        lastError = error;
        console.warn(`[server] Port ${currentPort} is busy. Trying ${currentPort + 1}...`);
        currentPort += 1;
        continue;
      }
      throw error;
    }
  }

  if (!server) throw lastError || new Error("Unable to start server");

  await connectDB();
};

const shutdown = async (signal) => {
  console.log(`[server] Received ${signal}. Shutting down gracefully...`);
  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();
  try {
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.close();
  } finally {
    process.exit(0);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => console.error(JSON.stringify({ level: "error", context: "unhandledRejection", message: String(reason?.message || reason) })));

startServer().catch((error) => {
  console.error(`[server] Startup failed: ${error.message}`);
  process.exit(1);
});
