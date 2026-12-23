import { rateLimit } from "express-rate-limit";
import { HttpError } from "../lib/httpError.js";

// At most `limit` requests per user in `minutes`. Use it after requireAuth.
export function limitPerUser(limit: number, minutes: number, message = "Too many requests. Please wait a few minutes.") {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    keyGenerator: (req) => req.userId!,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, "RATE_LIMITED", message);
    },
  });
}
