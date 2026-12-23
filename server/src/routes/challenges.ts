import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { GAME_MODES } from "../db/models/QuizAttempt.js";
import { requireAuth } from "../middleware/auth.js";
import { limitPerUser } from "../middleware/limits.js";
import { validateBody } from "../middleware/validate.js";
import { challengeDetail, createChallenge, declineChallenge, listChallenges, startChallenge } from "../services/challenges.js";

const createSchema = z
  .object({
    deckId: z.string().min(1, "is required"),
    mode: z.enum(GAME_MODES).default("choice"),
    count: z.number().int().min(4).max(30).default(10),
    hours: z.union([z.literal(24), z.literal(72), z.literal(168)], "must be 24, 72 or 168").default(72),
    friendIds: z.array(z.string().min(1)).max(49).optional(),
    groupId: z.string().min(1).optional(),
  })
  .refine((v) => Boolean(v.groupId) !== Boolean(v.friendIds?.length), "Choose friends or a group");

// Answers go through /api/quizzes/:id like in every other game.
export function challengesRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  router.get("/", async (req, res) => {
    res.json({ challenges: await listChallenges(req.userId!) });
  });
  router.post("/", limitPerUser(20, 60), validateBody(createSchema), async (req, res) => {
    res.status(201).json(await createChallenge(req.userId!, req.body));
  });
  router.get("/:id", async (req, res) => {
    res.json({ challenge: await challengeDetail(req.userId!, String(req.params.id)) });
  });
  router.post("/:id/start", async (req, res) => {
    res.json(await startChallenge(req.userId!, String(req.params.id)));
  });
  router.post("/:id/decline", async (req, res) => {
    await declineChallenge(req.userId!, String(req.params.id));
    res.status(204).end();
  });
  return router;
}
