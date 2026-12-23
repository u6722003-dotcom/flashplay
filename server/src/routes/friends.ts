import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { UserModel } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import { limitPerUser } from "../middleware/limits.js";
import { validateBody } from "../middleware/validate.js";
import { acceptFriend, listFriends, removeFriend, requestFriend } from "../services/friends.js";
import type { Mailer } from "../services/mailer.js";

const requestSchema = z.object({ userId: z.string().min(1, "is required") });

export function friendsRouter(env: Env, mailer: Mailer) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  // Adding friends needs a confirmed address, unless this server cannot send e-mail at all.
  async function requireConfirmed(userId: string) {
    if (mailer.enabled && !(await UserModel.exists({ _id: userId, emailVerified: true }))) {
      throw new HttpError(403, "EMAIL_NOT_CONFIRMED", "Confirm your e-mail address first. You can send the link again from your profile.");
    }
  }

  router.get("/", async (req, res) => {
    res.json(await listFriends(req.userId!));
  });

  router.post("/", limitPerUser(30, 60), validateBody(requestSchema), async (req, res) => {
    await requireConfirmed(req.userId!);
    res.status(201).json({ relation: await requestFriend(req.userId!, req.body.userId) });
  });

  router.post("/:userId/accept", async (req, res) => {
    await requireConfirmed(req.userId!);
    if (!(await acceptFriend(req.userId!, String(req.params.userId)))) throw new HttpError(404, "NOT_FOUND", "There is no request from this person");
    res.status(204).end();
  });

  router.delete("/:userId", async (req, res) => {
    await removeFriend(req.userId!, String(req.params.userId));
    res.status(204).end();
  });
  return router;
}
