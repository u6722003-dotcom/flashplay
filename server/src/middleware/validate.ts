import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { HttpError } from "../lib/httpError.js";

// Checks req.body against a zod schema. On success req.body is replaced by the
// parsed value (trimmed, lowercased, unknown fields removed); on failure: 400.
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first.path.join(".");
      throw new HttpError(400, "VALIDATION_ERROR", field ? `${field}: ${first.message}` : first.message);
    }
    req.body = result.data;
    next();
  };
}
