import { Error as MongooseError, Types } from "mongoose";
import { CardModel } from "../db/models/Card.js";
import { DeckModel } from "../db/models/Deck.js";
import { QuizAttemptModel, type QuizAttemptDoc } from "../db/models/QuizAttempt.js";
import { UserModel } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { getDeck } from "./decks.js";
import { percentage, scoreAnswer } from "./scoring.js";
import { recordAnswers } from "./study.js";

export const MIN_QUIZ_CARDS = 4;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// POST /decks/:id/quizzes. Picks random cards, puts each answer at a random position
// among its 3 distractors and remembers where. The client only gets questions and options.
export async function startQuiz(userId: string, deckId: string, count: number) {
  const deck = await getDeck(userId, deckId);
  const cards = await CardModel.find({ deckId: deck._id, userId });
  if (cards.length < MIN_QUIZ_CARDS) {
    throw new HttpError(400, "NOT_ENOUGH_CARDS", `A quiz needs at least ${MIN_QUIZ_CARDS} cards in the deck.`);
  }

  const questions = shuffle(cards)
    .slice(0, count)
    .map((card) => {
      const options = shuffle([card.answer, ...card.distractors]);
      return {
        cardId: card._id,
        question: card.question,
        options,
        correctIndex: options.indexOf(card.answer),
        explanation: card.explanation,
        sourceExcerpt: card.sourceExcerpt,
        sourceLocation: card.sourceLocation,
      };
    });

  const attempt = await QuizAttemptModel.create({
    userId,
    deckId: deck._id,
    deckTitle: deck.title,
    questions,
    total: questions.length,
  });
  return {
    attemptId: attempt.id as string,
    deckTitle: deck.title,
    questions: questions.map((q) => ({ cardId: String(q.cardId), question: q.question, options: q.options })),
  };
}

async function getAttempt(userId: string, attemptId: string) {
  const attempt = Types.ObjectId.isValid(attemptId) ? await QuizAttemptModel.findOne({ _id: attemptId, userId }) : null;
  if (!attempt) throw new HttpError(404, "NOT_FOUND", "Quiz not found");
  return attempt;
}

// POST /quizzes/:id/answers. Checks one answer, scores it and updates the card's stats.
export async function answerQuestion(
  userId: string,
  attemptId: string,
  input: { cardId: string; chosenIndex: number; timeMs?: number },
) {
  const attempt = await getAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") throw new HttpError(409, "QUIZ_FINISHED", "This quiz is already finished");

  const question = attempt.questions.find((q) => String(q.cardId) === input.cardId);
  if (!question) throw new HttpError(400, "VALIDATION_ERROR", "This question is not part of the quiz");
  if (attempt.answers.some((a) => String(a.cardId) === input.cardId)) {
    throw new HttpError(409, "ALREADY_ANSWERED", "This question was already answered");
  }

  const correct = input.chosenIndex === question.correctIndex;
  const { points, streak } = scoreAnswer(correct, attempt.streak);
  attempt.answers.push({ cardId: question.cardId, chosenIndex: input.chosenIndex, correct, timeMs: input.timeMs ?? null, points });
  attempt.streak = streak;
  attempt.score += correct ? 1 : 0;
  attempt.points += points;
  try {
    await attempt.save();
  } catch (err) {
    // Another answer was saved between our read and our save (double click, two tabs).
    if (err instanceof MongooseError.VersionError) {
      throw new HttpError(409, "ALREADY_ANSWERED", "Another answer was saved at the same time. Please try again.");
    }
    throw err;
  }

  // The card may have been deleted since the quiz started; the quiz still counts it.
  const cardStillExists = await CardModel.exists({ _id: question.cardId, userId });
  if (cardStillExists) await recordAnswers(userId, String(attempt.deckId), [{ cardId: input.cardId, correct }]);

  return {
    correct,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    sourceExcerpt: question.sourceExcerpt,
    sourceLocation: question.sourceLocation,
    points,
    streak,
  };
}

// POST /quizzes/:id/finish. Closes the attempt exactly once, then adds the points to the
// user and updates the deck's best score. Unanswered questions count as not correct.
export async function finishQuiz(userId: string, attemptId: string) {
  await getAttempt(userId, attemptId); // 404 for a wrong id or another user's quiz
  // The status check and the change happen in one database operation, so finishing twice
  // (double click, retry) cannot add the points twice.
  const attempt = await QuizAttemptModel.findOneAndUpdate(
    { _id: attemptId, userId, status: "in_progress" },
    { $set: { status: "finished", finishedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!attempt) throw new HttpError(409, "QUIZ_FINISHED", "This quiz is already finished");

  await UserModel.updateOne({ _id: userId }, { $inc: { points: attempt.points } });
  await DeckModel.updateOne(
    { _id: attempt.deckId, userId },
    { $max: { bestScore: percentage(attempt.score, attempt.total) } },
  );
  return toResult(attempt);
}

// GET /quizzes/:id. The results page; only for finished quizzes, so the correct answers
// of a quiz in progress are never revealed.
export async function getResult(userId: string, attemptId: string) {
  const attempt = await getAttempt(userId, attemptId);
  if (attempt.status !== "finished") throw new HttpError(409, "QUIZ_NOT_FINISHED", "This quiz is not finished yet");
  return toResult(attempt);
}

function toResult(attempt: QuizAttemptDoc) {
  const answers = new Map(attempt.answers.map((a) => [String(a.cardId), a]));
  const wrong = attempt.questions
    .filter((q) => !answers.get(String(q.cardId))?.correct)
    .map((q) => {
      const given = answers.get(String(q.cardId));
      return {
        question: q.question,
        yourAnswer: given ? q.options[given.chosenIndex] : null, // null = not answered
        answer: q.options[q.correctIndex],
        explanation: q.explanation,
        sourceExcerpt: q.sourceExcerpt,
        sourceLocation: q.sourceLocation,
      };
    });
  return {
    attemptId: attempt.id as string,
    deckId: String(attempt.deckId),
    deckTitle: attempt.deckTitle,
    score: attempt.score,
    total: attempt.total,
    percentage: percentage(attempt.score, attempt.total),
    points: attempt.points,
    finishedAt: attempt.finishedAt,
    wrong,
  };
}
