import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

// One generated item serves both modes: flashcard (question -> answer) and
// multiple-choice quiz (answer shuffled among the 3 distractors).
const cardSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    deckId: { type: Types.ObjectId, ref: "Deck", required: true },
    question: { type: String, required: true, maxlength: 300 },
    answer: { type: String, required: true, maxlength: 200 },
    distractors: {
      type: [{ type: String, maxlength: 200 }],
      validate: { validator: (v: string[]) => v.length === 3, message: "exactly 3 distractors" },
    },
    explanation: { type: String, maxlength: 500, default: "" },
    sourceExcerpt: { type: String, maxlength: 500, default: "" },
    sourceLocation: { type: String, maxlength: 50, default: "" },
    difficulty: { type: String, enum: ["easy", "medium", "hard"], default: "medium" },
    edited: { type: Boolean, default: false },
  },
  { timestamps: true },
);
cardSchema.index({ deckId: 1 });
cardSchema.index({ userId: 1 });

export type CardDoc = HydratedDocument<InferSchemaType<typeof cardSchema>>;
export const CardModel = model("Card", cardSchema);

export function toCardDto(card: CardDoc) {
  return {
    id: card.id as string,
    deckId: String(card.deckId),
    question: card.question,
    answer: card.answer,
    distractors: [...card.distractors],
    explanation: card.explanation,
    sourceExcerpt: card.sourceExcerpt,
    sourceLocation: card.sourceLocation,
    difficulty: card.difficulty,
    edited: card.edited,
  };
}
