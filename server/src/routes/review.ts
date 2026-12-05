import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { recordReview, reviewCards } from "../services/study.js";

const resultsSchema = z.object({
  results: z.array(z.object({ cardId: z.string().min(1), correct: z.boolean() })).min(1).max(100),
});

// /api/review: the "Review mistakes" mode (F7), across all decks.
export function reviewRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  router.get("/", async (req, res) => {
    res.json({ cards: await reviewCards(req.userId!) });
  });

  router.post("/results", validateBody(resultsSchema), async (req, res) => {
    res.json({ remaining: await recordReview(req.userId!, req.body.results) });
  });

  return router;
}
