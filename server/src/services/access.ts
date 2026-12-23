import { Types } from "mongoose";
import { DeckModel } from "../db/models/Deck.js";
import { GroupModel } from "../db/models/Group.js";
import { HttpError } from "../lib/httpError.js";

// Who may open a deck: its owner, and members of a group it is shared with. Reading, studying
// and playing use these functions; changing a deck still needs the owner (getDeck in decks.ts).

export async function getReadableDeck(userId: string, deckId: string) {
  const deck = Types.ObjectId.isValid(deckId) ? await DeckModel.findById(deckId) : null;
  if (!deck || !(String(deck.userId) === userId || (await isSharedWith(userId, deck._id)))) {
    throw new HttpError(404, "NOT_FOUND", "Deck not found");
  }
  return deck;
}

export async function canReadDeck(userId: string, deckId: Types.ObjectId): Promise<boolean> {
  return Boolean(await DeckModel.exists({ _id: deckId, userId })) || isSharedWith(userId, deckId);
}

async function isSharedWith(userId: string, deckId: Types.ObjectId): Promise<boolean> {
  return Boolean(await GroupModel.exists({ "members.userId": userId, "decks.deckId": deckId }));
}

export async function readableDeckIds(userId: string): Promise<Types.ObjectId[]> {
  const [own, groups] = await Promise.all([
    DeckModel.find({ userId }, { _id: 1 }),
    GroupModel.find({ "members.userId": userId }, { "decks.deckId": 1 }),
  ]);
  const shared = groups.flatMap((g) => g.decks.map((d) => d.deckId as Types.ObjectId));
  return [...own.map((d) => d._id as Types.ObjectId), ...shared];
}
