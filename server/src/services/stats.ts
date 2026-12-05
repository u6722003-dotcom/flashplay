import { Types } from "mongoose";
import { CardStatModel } from "../db/models/CardStat.js";
import { DeckModel } from "../db/models/Deck.js";
import { QuizAttemptModel } from "../db/models/QuizAttempt.js";
import { UserModel } from "../db/models/User.js";
import { percentage } from "./scoring.js";

export const HISTORY_LIMIT = 20;

// GET /stats/me: everything the dashboard shows. Only finished quizzes count.
export async function userStats(userId: string) {
  const owner = new Types.ObjectId(userId);
  const [user, totals, history, perDeckRows, toReview] = await Promise.all([
    UserModel.findById(userId, { points: 1 }),
    // One pass over all finished quizzes: how many, and how many questions right of how many.
    QuizAttemptModel.aggregate<{ quizzes: number; correct: number; questions: number }>([
      { $match: { userId: owner, status: "finished" } },
      { $group: { _id: null, quizzes: { $sum: 1 }, correct: { $sum: "$score" }, questions: { $sum: "$total" } } },
    ]),
    QuizAttemptModel.find({ userId, status: "finished" }).sort({ finishedAt: -1 }).limit(HISTORY_LIMIT),
    // Per deck: number of quizzes and when the last one was played.
    QuizAttemptModel.aggregate<{ _id: Types.ObjectId; quizzes: number; lastPlayedAt: Date }>([
      { $match: { userId: owner, status: "finished" } },
      { $group: { _id: "$deckId", quizzes: { $sum: 1 }, lastPlayedAt: { $max: "$finishedAt" } } },
    ]),
    CardStatModel.countDocuments({ userId, needsReview: true }),
  ]);

  const decks = await DeckModel.find({ userId, _id: { $in: perDeckRows.map((r) => r._id) } }, { title: 1, bestScore: 1 });
  const deckById = new Map(decks.map((d) => [d.id as string, d]));
  const total = totals[0] ?? { quizzes: 0, correct: 0, questions: 0 };

  return {
    points: user?.points ?? 0,
    quizzes: total.quizzes,
    accuracy: total.questions === 0 ? null : percentage(total.correct, total.questions),
    toReview,
    history: history.map((a) => ({
      attemptId: a.id as string,
      deckId: String(a.deckId),
      deckTitle: a.deckTitle,
      score: a.score,
      total: a.total,
      percentage: percentage(a.score, a.total),
      points: a.points,
      finishedAt: a.finishedAt,
    })),
    // Decks that still exist, most recently played first.
    perDeck: perDeckRows
      .filter((r) => deckById.has(String(r._id)))
      .sort((a, b) => b.lastPlayedAt.getTime() - a.lastPlayedAt.getTime())
      .map((r) => {
        const deck = deckById.get(String(r._id))!;
        return { deckId: String(r._id), title: deck.title, quizzes: r.quizzes, bestScore: deck.bestScore ?? null, lastPlayedAt: r.lastPlayedAt };
      }),
  };
}
