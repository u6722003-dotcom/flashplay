import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { toCardDto } from "../db/models/Card.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { deleteCard, updateCard } from "../services/decks.js";

const text = (max: number) => z.string().trim().min(1, "cannot be empty").max(max, `must be at most ${max} characters`);
const updateSchema = z
  .object({
    question: text(300),
    answer: text(200),
    distractors: z.array(text(200)).length(3, "must have exactly 3 items"),
    explanation: z.string().trim().max(500),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export function cardsRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  router.patch("/:id", validateBody(updateSchema), async (req, res) => {
    const card = await updateCard(req.userId!, String(req.params.id), req.body);
    res.json({ card: toCardDto(card) });
  });

  router.delete("/:id", async (req, res) => {
    await deleteCard(req.userId!, String(req.params.id));
    res.status(204).end();
  });

  return router;
}
