import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { AVATAR_COLORS, toOwnUser, USERNAME_RULE } from "../db/models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { limitPerUser } from "../middleware/limits.js";
import { validateBody } from "../middleware/validate.js";
import { updateProfile } from "../services/auth.js";
import { searchUsers, userProfile } from "../services/friends.js";

const profileSchema = z
  .object({
    name: z.string().trim().min(1, "is required").max(50, "must be at most 50 characters"),
    username: z.string().trim().toLowerCase().regex(USERNAME_RULE, "must be 3-20 letters, numbers or _"),
    bio: z.string().trim().max(160, "must be at most 160 characters"),
    avatarColor: z.enum(AVATAR_COLORS),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
const searchSchema = z.object({ query: z.string().trim().min(3, "type at least 3 characters").max(254) });

export function usersRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  router.patch("/me", validateBody(profileSchema), async (req, res) => {
    res.json({ user: toOwnUser(await updateProfile(req.userId!, req.body)) });
  });

  // POST, not GET: the search may be an e-mail address, which must not end up in URLs and logs.
  router.post("/search", limitPerUser(60, 10), validateBody(searchSchema), async (req, res) => {
    res.json({ users: await searchUsers(req.userId!, req.body.query) });
  });

  router.get("/:id", async (req, res) => {
    res.json({ user: await userProfile(req.userId!, String(req.params.id)) });
  });
  return router;
}
