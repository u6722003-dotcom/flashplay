import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

export const GAME_MODES = ["choice", "blank", "match"] as const;
export type GameMode = (typeof GAME_MODES)[number];

// One play of a game (multiple choice, fill in the blanks or column matching). The questions are a copy of the cards at the start, so editing or
// deleting a card later does not change a quiz that was already played.
export const questionSchema = new Schema(
  {
    cardId: { type: Types.ObjectId, ref: "Card", required: true },
    question: { type: String, required: true },
    // choice: 4 options, the answer shuffled in; match: all answers of the board; blank: empty
    options: { type: [String], default: [] },
    correctIndex: { type: Number, default: 0, min: 0 }, // never sent before answering
    blankText: { type: String, default: "" }, // blank: the sentence with the gap
    blankAnswer: { type: String, default: "" }, // blank: the missing word, never sent before answering
    notThese: { type: [String], default: [] }, // blank: wrong terms that are not accepted as typos
    board: { type: Number, default: 0 }, // match: which board the question is on
    explanation: { type: String, default: "" },
    sourceExcerpt: { type: String, default: "" },
    sourceLocation: { type: String, default: "" },
  },
  { _id: false },
);

const answerSchema = new Schema(
  {
    cardId: { type: Types.ObjectId, required: true },
    chosenIndex: { type: Number, default: null, min: 0 }, // choice and match
    text: { type: String, default: null, maxlength: 100 }, // blank: what the student typed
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
    mode: { type: String, enum: GAME_MODES, default: "choice" },
    challengeId: { type: Types.ObjectId, ref: "Challenge", default: null }, // set when played as a challenge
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
quizAttemptSchema.index({ userId: 1, finishedAt: -1 }); // weekly ranking of a group

export type GameQuestion = InferSchemaType<typeof questionSchema>;

export type QuizAttemptDoc = HydratedDocument<InferSchemaType<typeof quizAttemptSchema>>;
export const QuizAttemptModel = model("QuizAttempt", quizAttemptSchema);
