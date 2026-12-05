import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

// Progress of one user on one card. Filled by study mode now, and by quizzes and the
// review of mistakes later.
const cardStatSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    cardId: { type: Types.ObjectId, ref: "Card", required: true },
    deckId: { type: Types.ObjectId, ref: "Deck", required: true },
    seen: { type: Number, default: 0 },
    correct: { type: Number, default: 0 },
    wrong: { type: Number, default: 0 },
    correctStreak: { type: Number, default: 0 }, // correct answers in a row
    needsReview: { type: Boolean, default: false },
    lastAnsweredAt: { type: Date, default: null },
  },
  { timestamps: true },
);
cardStatSchema.index({ userId: 1, cardId: 1 }, { unique: true });
cardStatSchema.index({ userId: 1, needsReview: 1 });
cardStatSchema.index({ userId: 1, deckId: 1 });

export type CardStatRecord = InferSchemaType<typeof cardStatSchema>;
export type CardStatDoc = HydratedDocument<CardStatRecord>;
export const CardStatModel = model("CardStat", cardStatSchema);

// The rule for one answer, kept separate so it is easy to test and reuse.
// A wrong answer marks the card for review; 2 correct answers in a row clear it.
export const REVIEW_CLEARED_AFTER = 2;

export function applyAnswer(
  stat: Pick<CardStatRecord, "seen" | "correct" | "wrong" | "correctStreak" | "needsReview" | "lastAnsweredAt">,
  correct: boolean,
  now = new Date(),
) {
  stat.seen += 1;
  stat.lastAnsweredAt = now;
  if (correct) {
    stat.correct += 1;
    stat.correctStreak += 1;
    if (stat.correctStreak >= REVIEW_CLEARED_AFTER) stat.needsReview = false;
  } else {
    stat.wrong += 1;
    stat.correctStreak = 0;
    stat.needsReview = true;
  }
}
