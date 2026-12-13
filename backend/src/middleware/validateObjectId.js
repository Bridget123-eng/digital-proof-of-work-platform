import mongoose from "mongoose";

// Rejects malformed ids with a 400 instead of letting Mongoose throw a CastError (500).
export const validateObjectIdParams =
  (...names) =>
  (req, res, next) => {
    for (const name of names) {
      const value = req.params[name];
      if (value !== undefined && !mongoose.isValidObjectId(value)) {
        return res.status(400).json({ message: `Invalid ${name}`, code: "INVALID_ID" });
      }
    }
    next();
  };
