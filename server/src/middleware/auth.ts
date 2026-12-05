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
export function requireAuth(jwtSecret: string): RequestHandler {
  return (req, _res, next) => {
    const userId = readToken(req.cookies?.[TOKEN_COOKIE], jwtSecret);
    if (!userId) {
      throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    }
    req.userId = userId;
    next();
  };
}
