import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

export const DIFFICULTIES = ["easy", "mixed", "hard"] as const;
export const CARD_COUNTS = [10, 20, 30] as const;

const deckSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    documentId: { type: Types.ObjectId, ref: "Document", required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: ["generating", "ready", "failed"], default: "generating" },
    error: { type: String },
    settings: {
      count: { type: Number, enum: CARD_COUNTS, required: true },
      difficulty: { type: String, enum: DIFFICULTIES, required: true },
    },
    provider: { type: String }, // "mock" or the AI model name, for the report
    cardCount: { type: Number, default: 0 },
    bestScore: { type: Number }, // best quiz percentage, updated when a quiz is finished
  },
  { timestamps: true },
);
deckSchema.index({ userId: 1, createdAt: -1 });

export type DeckDoc = HydratedDocument<InferSchemaType<typeof deckSchema>>;
export const DeckModel = model("Deck", deckSchema);

export function toDeckSummary(deck: DeckDoc) {
  return {
    id: deck.id as string,
    documentId: String(deck.documentId),
    title: deck.title,
    status: deck.status,
    error: deck.error ?? null,
    settings: { count: deck.settings!.count, difficulty: deck.settings!.difficulty },
    cardCount: deck.cardCount,
    bestScore: deck.bestScore ?? null,
    createdAt: deck.createdAt,
  };
}
