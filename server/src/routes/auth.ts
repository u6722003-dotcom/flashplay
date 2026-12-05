import { Router, type CookieOptions } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { UserModel, toPublicUser } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { requireAuth, TOKEN_COOKIE } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { registerUser, signToken, verifyLogin } from "../services/auth.js";

const registerSchema = z.object({
  name: z.string().trim().min(1, "is required").max(50, "must be at most 50 characters"),
  email: z.email("must be a valid e-mail address").trim().toLowerCase(),
  password: z.string().min(8, "must be at least 8 characters").max(72, "must be at most 72 characters"),
});

const loginSchema = z.object({
  email: z.email("must be a valid e-mail address").trim().toLowerCase(),
  password: z.string().min(1, "is required").max(200, "is too long"),
});

export function authRouter(env: Env) {
  const router = Router();

  // httpOnly: page scripts cannot read the cookie, so an XSS bug cannot steal it.
  // sameSite lax: the browser does not send it with forms posted from other sites.
  // secure: HTTPS only, in production.
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };

  // Slows down password guessing: limited attempts per IP address per 15 minutes.
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.LOGIN_RATE_LIMIT,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, "RATE_LIMITED", "Too many login attempts. Try again in 15 minutes.");
    },
  });

  // Stops one address from creating accounts in bulk (spam, filling the database).
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: env.REGISTER_RATE_LIMIT,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, "RATE_LIMITED", "Too many new accounts from this network. Try again in an hour.");
    },
  });

  router.post("/register", registerLimiter, validateBody(registerSchema), async (req, res) => {
    const user = await registerUser(req.body);
    res.cookie(TOKEN_COOKIE, signToken(user.id, env.JWT_SECRET), cookieOptions);
    res.status(201).json({ user: toPublicUser(user) });
  });

  router.post("/login", loginLimiter, validateBody(loginSchema), async (req, res) => {
    const user = await verifyLogin(req.body.email, req.body.password);
    res.cookie(TOKEN_COOKIE, signToken(user.id, env.JWT_SECRET), cookieOptions);
    res.json({ user: toPublicUser(user) });
  });

  router.post("/logout", (_req, res) => {
    const { maxAge: _maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie(TOKEN_COOKIE, clearOptions);
    res.status(204).end();
  });

  router.get("/me", requireAuth(env.JWT_SECRET), async (req, res) => {
    const user = await UserModel.findById(req.userId);
    if (!user) {
      // Valid token, but the account no longer exists.
      throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    }
    res.json({ user: toPublicUser(user) });
  });

  return router;
}
