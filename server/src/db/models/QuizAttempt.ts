import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

// One play of a quiz. The questions are a copy of the cards at the start, so editing or
// deleting a card later does not change a quiz that was already played.
const questionSchema = new Schema(
  {
    cardId: { type: Types.ObjectId, ref: "Card", required: true },
    question: { type: String, required: true },
    options: { type: [String], required: true }, // 4 options, the answer shuffled in
    correctIndex: { type: Number, required: true, min: 0, max: 3 }, // never sent before answering
    explanation: { type: String, default: "" },
    sourceExcerpt: { type: String, default: "" },
    sourceLocation: { type: String, default: "" },
  },
  { _id: false },
);

const answerSchema = new Schema(
  {
    cardId: { type: Types.ObjectId, required: true },
    chosenIndex: { type: Number, required: true, min: 0, max: 3 },
    correct: { type: Boolean, required: true },
    timeMs: { type: Number, default: null }, // for the optional speed bonus (F9)
    points: { type: Number, required: true },
  },
  { _id: false, timestamps: { createdAt: "answeredAt", updatedAt: false } },
);

const quizAttemptSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    deckId: { type: Types.ObjectId, ref: "Deck", required: true },
    deckTitle: { type: String, required: true }, // kept for the history if the deck is renamed
    questions: { type: [questionSchema], required: true },
    answers: { type: [answerSchema], default: [] },
    streak: { type: Number, default: 0 }, // current correct answers in a row
    status: { type: String, enum: ["in_progress", "finished"], default: "in_progress" },
    score: { type: Number, default: 0 },
    total: { type: Number, required: true },
    points: { type: Number, default: 0 },
    finishedAt: { type: Date, default: null },
  },
  // optimisticConcurrency: if two answers arrive at the same moment, the second save
  // fails instead of silently overwriting the first (see services/quizzes.ts).
  { timestamps: true, optimisticConcurrency: true },
);
quizAttemptSchema.index({ userId: 1, createdAt: -1 });
quizAttemptSchema.index({ userId: 1, deckId: 1 });

export type QuizAttemptDoc = HydratedDocument<InferSchemaType<typeof quizAttemptSchema>>;
export const QuizAttemptModel = model("QuizAttempt", quizAttemptSchema);
