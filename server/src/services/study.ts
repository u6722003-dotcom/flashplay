import { Types } from "mongoose";
import { CardModel, toCardDto } from "../db/models/Card.js";
import { CardStatModel, applyAnswer } from "../db/models/CardStat.js";
import { DeckModel } from "../db/models/Deck.js";
import { HttpError } from "../lib/httpError.js";
import { getReadableDeck, readableDeckIds } from "./access.js";

export type AnswerResult = { cardId: string; correct: boolean };

// Saves answers with the one answer rule (applyAnswer): creates a card's CardStat the
// first time it is answered, then updates its counters. Every card must be in a deck the user
// can open (and, when deckId is given, in that deck), otherwise nothing is saved.
async function saveAnswers(userId: string, results: AnswerResult[], deckId?: Types.ObjectId) {
  const ids = [...new Set(results.map((r) => r.cardId))];
  const decks = deckId ? [deckId] : await readableDeckIds(userId);
  const cards = ids.every((id) => Types.ObjectId.isValid(id))
    ? await CardModel.find({ deckId: { $in: decks }, _id: { $in: ids } }, { deckId: 1 })
    : [];
  if (cards.length !== ids.length) {
    throw new HttpError(400, "VALIDATION_ERROR", deckId ? "Some cards do not belong to this deck" : "Some cards were not found");
  }
  const deckOf = new Map(cards.map((c) => [c.id as string, c.deckId]));

  const existing = await CardStatModel.find({ userId, cardId: { $in: ids } });
  const stats = new Map(existing.map((s) => [String(s.cardId), s]));
  const owner = new Types.ObjectId(userId);
  for (const { cardId, correct } of results) {
    let stat = stats.get(cardId);
    if (!stat) {
      stat = new CardStatModel({ userId: owner, cardId: new Types.ObjectId(cardId), deckId: deckOf.get(cardId) });
      stats.set(cardId, stat);
    }
    applyAnswer(stat, correct);
  }
  await CardStatModel.bulkSave([...stats.values()]);
  return results.length;
}

// Study mode and quizzes: answers for cards of one deck.
export async function recordAnswers(userId: string, deckId: string, results: AnswerResult[]) {
  const deck = await getReadableDeck(userId, deckId);
  return saveAnswers(userId, results, deck._id);
}

// Short summary for the deck page: how many cards were studied and how many need review.
export async function deckProgress(userId: string, deckId: Types.ObjectId) {
  const stats = await CardStatModel.find({ userId, deckId }, { needsReview: 1 });
  return { studied: stats.length, needsReview: stats.filter((s) => s.needsReview).length };
}

// GET /review: every card marked for review, from all decks, oldest answer first.
export const REVIEW_LIMIT = 50;

export async function reviewCards(userId: string) {
  const readable = await readableDeckIds(userId); // a shared deck may have been withdrawn since
  const stats = await CardStatModel.find({ userId, needsReview: true, deckId: { $in: readable } }).sort({ lastAnsweredAt: 1 }).limit(REVIEW_LIMIT);
  const cards = await CardModel.find({ _id: { $in: stats.map((s) => s.cardId) } });
  const decks = await DeckModel.find({ _id: { $in: cards.map((c) => c.deckId) } }, { title: 1 });
  const titles = new Map(decks.map((d) => [d.id as string, d.title]));
  const byId = new Map(cards.map((c) => [c.id as string, c]));
  return stats
    .map((s) => byId.get(String(s.cardId)))
    .filter((card) => card !== undefined)
    .map((card) => ({ ...toCardDto(card), deckTitle: titles.get(String(card.deckId)) ?? "" }));
}

// POST /review/results: answers from the review page; returns how many cards still need review.
export async function recordReview(userId: string, results: AnswerResult[]) {
  await saveAnswers(userId, results);
  return countToReview(userId);
}

export async function countToReview(userId: string) {
  return CardStatModel.countDocuments({ userId, needsReview: true, deckId: { $in: await readableDeckIds(userId) } });
}
