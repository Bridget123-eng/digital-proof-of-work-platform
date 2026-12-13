// Wraps responses in the guide's standard envelope for the versioned API (/api/v1/dpow):
//   { data, meta: { requestId, timestamp }, error: null | { code, message, details } }
const codeForStatus = (status) =>
  ({
    400: "VALIDATION_ERROR",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    429: "RATE_LIMITED",
    503: "SERVICE_UNAVAILABLE",
  })[status] || (status >= 500 ? "INTERNAL_ERROR" : "ERROR");

export const responseEnvelope = (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (body && body.__enveloped) return originalJson(body.payload);

    const meta = { requestId: req.id, timestamp: new Date().toISOString() };
    const totalCount = res.getHeader("X-Total-Count");
    if (totalCount !== undefined) meta.total = Number(totalCount);

    if (res.statusCode >= 400) {
      const { message, errors, code, ...rest } = body || {};
      return originalJson({
        data: null,
        meta,
        error: {
          code: code || codeForStatus(res.statusCode),
          message: message || "Request failed",
          details: Array.isArray(errors)
            ? errors.map((reason) => ({ reason }))
            : Object.keys(rest).length
              ? rest
              : [],
        },
      });
    }

    return originalJson({ data: body ?? null, meta, error: null });
  };

  next();
};
