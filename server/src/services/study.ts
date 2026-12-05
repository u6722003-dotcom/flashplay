import { Types } from "mongoose";
import { CardModel } from "../db/models/Card.js";
import { CardStatModel, applyAnswer } from "../db/models/CardStat.js";
import { HttpError } from "../lib/httpError.js";
import { getDeck } from "./decks.js";

export type AnswerResult = { cardId: string; correct: boolean };

// Saves answers for cards of one deck: creates the CardStat the first time a card is
// answered, then updates the counters with applyAnswer. Used by study mode (and later
// by quizzes and the review of mistakes).
export async function recordAnswers(userId: string, deckId: string, results: AnswerResult[]) {
  const deck = await getDeck(userId, deckId);

  // Every card must belong to this deck and this user.
  const ids = [...new Set(results.map((r) => r.cardId))];
  const validIds = ids.filter((id) => Types.ObjectId.isValid(id));
  const owned = await CardModel.countDocuments({ _id: { $in: validIds }, deckId: deck._id, userId });
  if (validIds.length !== ids.length || owned !== ids.length) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some cards do not belong to this deck");
  }

  const existing = await CardStatModel.find({ userId, cardId: { $in: ids } });
  const stats = new Map(existing.map((s) => [String(s.cardId), s]));
  const owner = new Types.ObjectId(userId);
  for (const { cardId, correct } of results) {
    let stat = stats.get(cardId);
    if (!stat) {
      stat = new CardStatModel({ userId: owner, cardId: new Types.ObjectId(cardId), deckId: deck._id });
      stats.set(cardId, stat);
    }
    applyAnswer(stat, correct);
  }
  await CardStatModel.bulkSave([...stats.values()]);
  return results.length;
}

// Short summary for the deck page: how many cards were studied and how many need review.
export async function deckProgress(userId: string, deckId: Types.ObjectId) {
  const stats = await CardStatModel.find({ userId, deckId }, { needsReview: 1 });
  return { studied: stats.length, needsReview: stats.filter((s) => s.needsReview).length };
}
