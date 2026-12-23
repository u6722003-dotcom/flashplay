import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";
import { GAME_MODES, questionSchema } from "./QuizAttempt.js";

// A competition: every player gets the same questions in the same order, plays once before
// expiresAt, and is ranked by points, then by time.
const challengeSchema = new Schema(
  {
    creatorId: { type: Types.ObjectId, ref: "User", required: true },
    groupId: { type: Types.ObjectId, ref: "Group", default: null },
    groupName: { type: String, default: "" },
    deckId: { type: Types.ObjectId, ref: "Deck", required: true },
    deckTitle: { type: String, required: true },
    mode: { type: String, enum: GAME_MODES, required: true },
    questions: { type: [questionSchema], required: true },
    players: [
      new Schema(
        {
          userId: { type: Types.ObjectId, ref: "User", required: true },
          status: { type: String, enum: ["invited", "playing", "finished", "declined"], default: "invited" },
          attemptId: { type: Types.ObjectId, ref: "QuizAttempt", default: null },
          score: { type: Number, default: 0 },
          points: { type: Number, default: 0 },
          timeMs: { type: Number, default: 0 }, // from start to finish, measured by the server
        },
        { _id: false },
      ),
    ],
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
challengeSchema.index({ "players.userId": 1, createdAt: -1 });

export type ChallengeDoc = HydratedDocument<InferSchemaType<typeof challengeSchema>>;
export const ChallengeModel = model("Challenge", challengeSchema);
