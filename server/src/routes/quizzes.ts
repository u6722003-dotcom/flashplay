import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { answerQuestion, finishQuiz, getResult } from "../services/quizzes.js";

const answerSchema = z.object({
  cardId: z.string().min(1, "is required"),
  chosenIndex: z.number().int().min(0).max(9).optional(), // multiple choice and matching
  text: z.string().max(100).optional(), // fill in the blanks
  timeMs: z.number().int().min(0).max(3_600_000).optional(),
}).refine((v) => v.chosenIndex !== undefined || v.text !== undefined, "An answer is required");

// /api/quizzes/:id/...  (a quiz is started from its deck: POST /api/decks/:id/quizzes)
export function quizzesRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  router.post("/:id/answers", validateBody(answerSchema), async (req, res) => {
    res.json(await answerQuestion(req.userId!, String(req.params.id), req.body));
  });

  router.post("/:id/finish", async (req, res) => {
    res.json(await finishQuiz(req.userId!, String(req.params.id)));
  });

  router.get("/:id", async (req, res) => {
    res.json(await getResult(req.userId!, String(req.params.id)));
  });

  return router;
}
