import { Router, type CookieOptions, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { UserModel, toOwnUser, type UserDoc } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { requireAuth, TOKEN_COOKIE } from "../middleware/auth.js";
import { limitPerUser } from "../middleware/limits.js";
import { validateBody } from "../middleware/validate.js";
import {
  changePassword,
  confirmEmail,
  loginWithGoogle,
  readPurpose,
  registerUser,
  signPurpose,
  signToken,
  verifyLogin,
} from "../services/auth.js";
import { countOpenChallenges } from "../services/challenges.js";
import { countIncomingRequests } from "../services/friends.js";
import { randomToken, type GoogleClient } from "../services/google.js";
import { welcomeMail, type Mailer } from "../services/mailer.js";

const newPassword = z.string().min(8, "must be at least 8 characters").max(72, "must be at most 72 characters");

const registerSchema = z.object({
  name: z.string().trim().min(1, "is required").max(50, "must be at most 50 characters"),
  email: z.email("must be a valid e-mail address").trim().toLowerCase(),
  password: newPassword,
});

const loginSchema = z.object({
  email: z.email("must be a valid e-mail address").trim().toLowerCase(),
  password: z.string().min(1, "is required").max(200, "is too long"),
});

const passwordSchema = z.object({ currentPassword: z.string().max(200).optional(), newPassword });
const confirmSchema = z.object({ token: z.string().min(1).max(2000) });

const GOOGLE_COOKIE = "google_login";
const GOOGLE_PATH = "/api/auth/google";

// Only paths on our own site, never "//other.site" or "/\\other.site".
const safePath = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : "/dashboard");

export function authRouter(env: Env, mailer: Mailer, google: GoogleClient | null) {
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

  // Not awaited by the routes: a slow or failing mail service must not block signing up.
  function sendWelcome(user: UserDoc) {
    const token = signPurpose("verify-email", user.id, { email: user.email }, env.JWT_SECRET, "24h");
    // Google accounts arrive confirmed, so they only get the welcome.
    const confirmUrl = user.emailVerified ? null : `${env.APP_URL}/verify-email?token=${token}`;
    mailer
      .send(welcomeMail(user, confirmUrl))
      .catch((err) => console.error("Welcome e-mail failed:", err instanceof Error ? err.message : err));
  }

  const logIn = (res: Response, user: UserDoc) => res.cookie(TOKEN_COOKIE, signToken(user, env.JWT_SECRET), cookieOptions);

  router.post("/register", registerLimiter, validateBody(registerSchema), async (req, res) => {
    const user = await registerUser(req.body);
    logIn(res, user);
    sendWelcome(user);
    res.status(201).json({ user: toOwnUser(user) });
  });

  router.post("/login", loginLimiter, validateBody(loginSchema), async (req, res) => {
    const user = await verifyLogin(req.body.email, req.body.password);
    logIn(res, user);
    res.json({ user: toOwnUser(user) });
  });

  router.post("/logout", (_req, res) => {
    const { maxAge: _maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie(TOKEN_COOKIE, clearOptions);
    res.status(204).end();
  });

  router.get("/me", requireAuth(env.JWT_SECRET), async (req, res) => {
    const user = await UserModel.findById(req.userId).select("+passwordHash");
    if (!user) {
      // Valid token, but the account no longer exists.
      throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    }
    // The two numbers shown as badges in the header.
    const [requests, challenges] = await Promise.all([countIncomingRequests(user.id), countOpenChallenges(user.id)]);
    res.json({ user: toOwnUser(user), notifications: { requests, challenges } });
  });

  // PUT /api/auth/password: other devices are logged out, this one gets a new cookie.
  const passwordLimiter = limitPerUser(10, 15, "Too many attempts. Try again in 15 minutes.");
  router.put("/password", requireAuth(env.JWT_SECRET), passwordLimiter, validateBody(passwordSchema), async (req, res) => {
    const user = await changePassword(req.userId!, req.body.currentPassword, req.body.newPassword);
    logIn(res, user);
    res.json({ user: toOwnUser(user) });
  });

  // The page behind the link in the e-mail posts its token here. No login needed.
  router.post("/verify-email", validateBody(confirmSchema), async (req, res) => {
    await confirmEmail(req.body.token, env.JWT_SECRET);
    res.status(204).end();
  });

  const resendLimiter = limitPerUser(3, 15, "We already sent you e-mails. Check your spam folder, or try again in 15 minutes.");
  router.post("/verify-email/resend", requireAuth(env.JWT_SECRET), resendLimiter, async (req, res) => {
    const user = await UserModel.findById(req.userId);
    if (!mailer.enabled) throw new HttpError(503, "MAIL_OFF", "E-mail is not set up on this server");
    if (user && !user.emailVerified) sendWelcome(user);
    res.status(204).end();
  });

  // Which sign-in buttons the login page shows.
  router.get("/providers", (_req, res) => {
    res.json({ google: google !== null });
  });

  // Sign in with Google (services/google.ts). The random values wait in a signed cookie, so
  // only the browser that started the login can finish it.
  router.get("/google", (req, res) => {
    if (!google) throw new HttpError(404, "NOT_FOUND", "Google sign-in is not set up on this server");
    const secrets = { state: randomToken(), nonce: randomToken(), verifier: randomToken() };
    const token = signPurpose("google-login", "browser", { ...secrets, next: safePath(req.query.next) }, env.JWT_SECRET, "10m");
    res.cookie(GOOGLE_COOKIE, token, { ...cookieOptions, path: GOOGLE_PATH, maxAge: 10 * 60 * 1000 });
    res.redirect(google.authUrl(secrets));
  });

  router.get("/google/callback", async (req, res) => {
    const started = readPurpose("google-login", req.cookies?.[GOOGLE_COOKIE], env.JWT_SECRET);
    res.clearCookie(GOOGLE_COOKIE, { path: GOOGLE_PATH });
    const { state, code } = req.query;
    if (!google || !started || typeof code !== "string" || state !== started.state) {
      return res.redirect(`${env.APP_URL}/login?error=google`); // cancelled, expired or not started here
    }
    try {
      const profile = await google.profile({ code, nonce: started.nonce, verifier: started.verifier });
      const { user, created } = await loginWithGoogle(profile);
      if (created) sendWelcome(user);
      logIn(res, user);
      res.redirect(`${env.APP_URL}${safePath(started.next)}`);
    } catch (err) {
      console.error("Google sign-in failed:", err instanceof Error ? err.message : err);
      res.redirect(`${env.APP_URL}/login?error=google`);
    }
  });

  return router;
}
