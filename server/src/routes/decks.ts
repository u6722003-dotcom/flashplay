import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { toCardDto } from "../db/models/Card.js";
import { DIFFICULTIES, toDeckSummary } from "../db/models/Deck.js";
import { GAME_MODES } from "../db/models/QuizAttempt.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import type { AiProvider } from "../services/ai/schema.js";
import { createDeck, deleteDeck, getDeckWithCards, listDecks, renameDeck } from "../services/decks.js";
import { deckProgress, recordAnswers } from "../services/study.js";
import { startQuiz } from "../services/quizzes.js";

const createSchema = z.object({
  documentId: z.string().min(1, "is required"),
  title: z.string().trim().max(120).optional(),
  count: z.union([z.literal(10), z.literal(20), z.literal(30)], "must be 10, 20 or 30"),
  difficulty: z.enum(DIFFICULTIES, "must be easy, mixed or hard"),
});
const renameSchema = z.object({ title: z.string().trim().min(1, "is required").max(120) });
const quizSchema = z.object({ count: z.number().int().min(4).max(30).optional(), mode: z.enum(GAME_MODES).optional() });
const studySchema = z.object({
  results: z.array(z.object({ cardId: z.string().min(1), knew: z.boolean() })).min(1).max(100),
});

export function decksRouter(env: Env, provider: AiProvider) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  // POST /api/decks: generate a deck from an uploaded document (waits for the AI)
  router.post("/", validateBody(createSchema), async (req, res) => {
    const { deck, cards } = await createDeck(req.userId!, req.body, provider, env.GENERATION_LIMIT_PER_HOUR);
    res.status(201).json({ deck: toDeckSummary(deck), cards: cards.map(toCardDto) });
  });

  router.get("/", async (req, res) => {
    const decks = await listDecks(req.userId!);
    res.json({ decks: decks.map(toDeckSummary) });
  });

  router.get("/:id", async (req, res) => {
    const { deck, cards, access } = await getDeckWithCards(req.userId!, String(req.params.id));
    const progress = await deckProgress(req.userId!, deck._id);
    res.json({ deck: { ...toDeckSummary(deck), ...access }, cards: cards.map(toCardDto), progress });
  });

  router.patch("/:id", validateBody(renameSchema), async (req, res) => {
    const deck = await renameDeck(req.userId!, String(req.params.id), req.body.title);
    res.json({ deck: toDeckSummary(deck) });
  });

  // POST /api/decks/:id/study-results: "I knew it" / "I didn't know" from study mode
  router.post("/:id/study-results", validateBody(studySchema), async (req, res) => {
    const results = (req.body as z.infer<typeof studySchema>).results.map((r) => ({ cardId: r.cardId, correct: r.knew }));
    const updated = await recordAnswers(req.userId!, String(req.params.id), results);
    res.json({ updated });
  });

  // POST /api/decks/:id/quizzes: start a game (multiple choice with 10 questions by default)
  router.post("/:id/quizzes", validateBody(quizSchema), async (req, res) => {
    res.status(201).json(await startQuiz(req.userId!, String(req.params.id), req.body.count ?? 10, req.body.mode));
  });

  router.delete("/:id", async (req, res) => {
    await deleteDeck(req.userId!, String(req.params.id));
    res.status(204).end();
  });

  return router;
}
