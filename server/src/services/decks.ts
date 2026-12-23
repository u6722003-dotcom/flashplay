import path from "node:path";
import { Types } from "mongoose";
import { CardModel } from "../db/models/Card.js";
import { CardStatModel } from "../db/models/CardStat.js";
import { QuizAttemptModel } from "../db/models/QuizAttempt.js";
import { DeckModel } from "../db/models/Deck.js";
import { GroupModel } from "../db/models/Group.js";
import { UserModel } from "../db/models/User.js";
import { getReadableDeck } from "./access.js";
import { percentage } from "./scoring.js";
import { findDocument } from "./documents.js";
import { HttpError } from "../lib/httpError.js";
import { generateItems } from "./ai/generate.js";
import { AiProviderError, type AiProvider, type Difficulty } from "./ai/schema.js";

const isId = (id: string) => Types.ObjectId.isValid(id);

export async function createDeck(
  userId: string,
  input: { documentId: string; title?: string; count: 10 | 20 | 30; difficulty: Difficulty },
  provider: AiProvider,
  limitPerHour: number,
) {
  const document = await findDocument(userId, input.documentId);
  if (!document) throw new HttpError(404, "NOT_FOUND", "Document not found");

  // Every attempt counts, also failed ones, because each one used the AI.
  const lastHour = await DeckModel.countDocuments({ userId, createdAt: { $gt: new Date(Date.now() - 3600_000) } });
  if (lastHour >= limitPerHour) {
    throw new HttpError(429, "RATE_LIMITED", `You can generate ${limitPerHour} decks per hour. Please try again later.`);
  }

  const deck = await DeckModel.create({
    userId,
    documentId: document._id,
    title: input.title?.trim() || path.parse(document.originalName).name.slice(0, 120),
    settings: { count: input.count, difficulty: input.difficulty },
    provider: provider.name,
  });

  try {
    const items = await generateItems(provider, document.text, input.count, input.difficulty);
    if (items.length === 0) throw new AiProviderError("No usable questions were generated from this document");
    const owner = new Types.ObjectId(userId);
    const cards = await CardModel.insertMany(items.map((item) => ({ ...item, userId: owner, deckId: deck._id })));
    deck.status = "ready";
    deck.cardCount = cards.length;
    await deck.save();
    return { deck, cards };
  } catch (err) {
    deck.status = "failed";
    deck.error = err instanceof AiProviderError ? err.message : "Generation failed";
    await deck.save();
    if (!(err instanceof AiProviderError)) console.error(err);
    throw new HttpError(502, "AI_FAILED", `Flashcard generation failed: ${deck.error}. Please try again.`);
  }
}

export function listDecks(userId: string) {
  return DeckModel.find({ userId }).sort({ createdAt: -1 }).limit(100);
}

export async function getDeck(userId: string, deckId: string) {
  const deck = isId(deckId) ? await DeckModel.findOne({ _id: deckId, userId }) : null;
  if (!deck) throw new HttpError(404, "NOT_FOUND", "Deck not found");
  return deck;
}

// The owner, or a member of a group the deck is shared with. Members see their own best
// score, not the owner's, and never the owner's document id.
export async function getDeckWithCards(userId: string, deckId: string) {
  const deck = await getReadableDeck(userId, deckId);
  const cards = await CardModel.find({ deckId: deck._id }).sort({ createdAt: 1, _id: 1 });
  if (String(deck.userId) === userId) return { deck, cards, access: { isOwner: true, ownerName: null } };
  const [owner, attempts] = await Promise.all([
    UserModel.findById(deck.userId, { name: 1 }),
    QuizAttemptModel.find({ userId, deckId: deck._id, status: "finished" }, { score: 1, total: 1 }),
  ]);
  const bestScore = attempts.length ? Math.max(...attempts.map((a) => percentage(a.score, a.total))) : null;
  return { deck, cards, access: { isOwner: false, ownerName: owner?.name ?? "a group member", bestScore, documentId: null } };
}

export async function renameDeck(userId: string, deckId: string, title: string) {
  const deck = await getDeck(userId, deckId);
  deck.title = title;
  return deck.save();
}

export async function deleteDeck(userId: string, deckId: string) {
  const deck = await getDeck(userId, deckId);
  await QuizAttemptModel.deleteMany({ deckId: deck._id, userId });
  await CardStatModel.deleteMany({ deckId: deck._id }); // also of group members who studied it
  await GroupModel.updateMany({ "decks.deckId": deck._id }, { $pull: { decks: { deckId: deck._id } } });
  await CardModel.deleteMany({ deckId: deck._id, userId });
  await deck.deleteOne();
}

async function getCard(userId: string, cardId: string) {
  const card = isId(cardId) ? await CardModel.findOne({ _id: cardId, userId }) : null;
  if (!card) throw new HttpError(404, "NOT_FOUND", "Card not found");
  return card;
}

export async function updateCard(
  userId: string,
  cardId: string,
  changes: Partial<{ question: string; answer: string; distractors: string[]; explanation: string }>,
) {
  const card = await getCard(userId, cardId);
  const answer = changes.answer ?? card.answer;
  const distractors = changes.distractors ?? card.distractors;
  const lower = distractors.map((d) => d.trim().toLowerCase());
  if (lower.includes(answer.trim().toLowerCase()) || new Set(lower).size !== 3) {
    throw new HttpError(400, "VALIDATION_ERROR", "The 3 wrong options must be different from each other and from the answer");
  }
  card.set({ ...changes, edited: true });
  return card.save();
}

export async function deleteCard(userId: string, cardId: string) {
  const card = await getCard(userId, cardId);
  await card.deleteOne();
  await CardStatModel.deleteMany({ cardId: card._id });
  await DeckModel.updateOne({ _id: card.deckId, userId }, { $inc: { cardCount: -1 } });
}
