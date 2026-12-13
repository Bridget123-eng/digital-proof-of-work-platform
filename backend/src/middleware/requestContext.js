import crypto from "node:crypto";

// Gives every request a correlation id (guide: structured logs with request identifiers).
export const requestContext = (req, res, next) => {
  const incoming = String(req.headers["x-request-id"] || "").slice(0, 64);
  req.id = /^[A-Za-z0-9._-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  req.startedAt = Date.now();

  res.on("finish", () => {
    if (process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        level: res.statusCode >= 500 ? "error" : "info",
        requestId: req.id,
        method: req.method,
        path: req.originalUrl.split("?")[0],
        status: res.statusCode,
        ms: Date.now() - req.startedAt,
        userId: req.user?._id ? String(req.user._id) : undefined,
      })
    );
  });

  next();
};
