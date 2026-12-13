import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import projectRoutes from "./routes/projectRoutes.js";
import portfolioRoutes from "./routes/portfolioRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import systemRoutes from "./routes/systemRoutes.js";
import recruiterRequirementRoutes from "./routes/recruiterRequirementRoutes.js";
import recruiterApplicationRoutes from "./routes/recruiterApplicationRoutes.js";
import v1Routes from "./routes/v1Routes.js";
import { requestContext } from "./middleware/requestContext.js";
import { emailServiceStatus } from "./config/smtp.js";
import { csrfProtection } from "./middleware/sessionCookies.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(requestContext);

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  // API responses are JSON; lock down anything that might get rendered.
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
});

const allowedOrigins = new Set(
  [
    process.env.APP_ORIGIN,
    process.env.FRONTEND_URL,
    ...(process.env.NODE_ENV === "production"
      ? []
      : ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"]),
  ]
    .flatMap((origin) => String(origin || "").split(","))
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-Id", "X-CSRF-Token"],
    exposedHeaders: ["X-Total-Count", "X-Next-Cursor", "X-Request-Id", "Retry-After"],
  })
);
app.use(express.json({ limit: "6mb" }));
app.use("/api", csrfProtection);

const isDatabaseConnected = () => mongoose.connection.readyState === 1;
const dbStateMap = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };

// Liveness: the process is up. (Kept backward compatible with the original response shape.)
app.get("/api/health", (req, res) => {
  const dbReadyState = mongoose.connection.readyState;
  res.status(200).json({
    success: true,
    message: "Backend is running",
    environment: process.env.NODE_ENV || "development",
    emailService: emailServiceStatus,
    status: dbReadyState === 1 ? "ok" : "degraded",
    service: "digital-proof-of-work-platform-backend",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: { status: dbStateMap[dbReadyState] || "unknown", readyState: dbReadyState },
  });
});

// Readiness / dependency check: 503 until the database is reachable (for load balancers & Docker).
app.get("/api/ready", async (req, res) => {
  const checks = { database: isDatabaseConnected() ? "up" : "down" };
  if (checks.database === "up") {
    try {
      await mongoose.connection.db.admin().ping();
    } catch {
      checks.database = "down";
    }
  }
  const ready = Object.values(checks).every((state) => state === "up");
  res.status(ready ? 200 : 503).json({ ready, checks, requestId: req.id });
});

app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path === "/ready") return next();

  if (!isDatabaseConnected()) {
    return res.status(503).json({
      message: "Database unavailable. Please confirm MongoDB is reachable and try again.",
    });
  }
  next();
});

// Original routes (used by the current frontend)
app.use("/api/portfolio", portfolioRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/recruiter-requirements", recruiterRequirementRoutes);
app.use("/api/recruiter-applications", recruiterApplicationRoutes);

// Versioned API from the project guide (standard response envelope)
app.use("/api/v1/dpow", v1Routes);

app.use((req, res) => {
  res.status(404).json({ message: "API route not found" });
});

// Central error handler: never leaks stack traces or internal messages.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error?.type === "entity.too.large") {
    return res.status(413).json({ message: "Uploaded data is too large. Please choose a smaller image and try again.", requestId: req.id });
  }
  if (error?.type === "entity.parse.failed" || error instanceof SyntaxError) {
    return res.status(400).json({ message: "The request body is not valid JSON.", requestId: req.id });
  }
  if (error?.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: "This application origin is not allowed to access the API.", requestId: req.id });
  }

  console.error(JSON.stringify({ level: "error", requestId: req.id, context: "unhandled", message: error?.message, stack: process.env.NODE_ENV === "production" ? undefined : error?.stack }));
  return res.status(500).json({ message: "An unexpected server error occurred. Please try again.", requestId: req.id });
});

export default app;
