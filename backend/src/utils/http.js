// Never leak internal error text (stack, Mongo errors, file paths) to clients.
export const sendServerError = (req, res, error, context = "") => {
  const requestId = req?.id;
  console.error(
    JSON.stringify({
      level: "error",
      requestId,
      context,
      message: error?.message,
      stack: process.env.NODE_ENV === "production" ? undefined : error?.stack,
    })
  );

  if (res.headersSent) return undefined;

  // Mongoose validation / duplicate key errors are client mistakes, not server faults.
  if (error?.name === "ValidationError") {
    return res.status(400).json({
      message: "Please correct the highlighted fields.",
      errors: Object.values(error.errors || {}).map((e) => e.message),
      requestId,
    });
  }
  if (error?.code === 11000) {
    return res.status(409).json({ message: "That record already exists.", requestId });
  }
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: error.message || "Please correct the submitted data.", requestId });
  }
  if (error?.name === "CastError") {
    return res.status(400).json({ message: "Invalid identifier supplied.", requestId });
  }

  return res.status(500).json({
    message: "Something went wrong on our side. Please try again.",
    requestId,
  });
};
