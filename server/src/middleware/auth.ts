import type { RequestHandler } from "express";
import { readToken } from "../services/auth.js";
import { HttpError } from "../lib/httpError.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string; // set by requireAuth
    }
  }
}

export const TOKEN_COOKIE = "token";

// Lets the request through only with a valid login cookie, and records who the user is.
// One small database read per request: that is what makes "log out other devices" possible.
export function requireAuth(jwtSecret: string): RequestHandler {
  return async (req, _res, next) => {
    const userId = await readToken(req.cookies?.[TOKEN_COOKIE], jwtSecret);
    if (!userId) {
      throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    }
    req.userId = userId;
    next();
  };
}
