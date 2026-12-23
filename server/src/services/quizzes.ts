import { Error as MongooseError, Types } from "mongoose";
import { CardModel } from "../db/models/Card.js";
import { DeckModel } from "../db/models/Deck.js";
import { QuizAttemptModel, type GameMode, type QuizAttemptDoc } from "../db/models/QuizAttempt.js";
import { UserModel } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { canReadDeck, getReadableDeck } from "./access.js";
import { recordChallengeResult } from "./challenges.js";
import { buildQuestions, isCorrect, rightAnswer, toQuestionDto } from "./questions.js";
import { percentage, scoreAnswer } from "./scoring.js";
import { recordAnswers } from "./study.js";

export const MIN_QUIZ_CARDS = 4;

// POST /decks/:id/quizzes. Picks random cards and builds the questions for the chosen game.
// The client only gets what toQuestionDto lets through, never the right answers.
export async function startQuiz(userId: string, deckId: string, count: number, mode: GameMode = "choice") {
  const deck = await getReadableDeck(userId, deckId);
  const questions = await questionsForDeck(deck._id, mode, count);
  const attempt = await QuizAttemptModel.create({
    userId,
    deckId: deck._id,
    deckTitle: deck.title,
    mode,
    questions,
    total: questions.length,
  });
  return toStart(attempt);
}

// Also used by challenges, which give every player the same questions.
export async function questionsForDeck(deckId: Types.ObjectId, mode: GameMode, count: number) {
  const cards = await CardModel.find({ deckId });
  if (cards.length < MIN_QUIZ_CARDS) {
    throw new HttpError(400, "NOT_ENOUGH_CARDS", `A quiz needs at least ${MIN_QUIZ_CARDS} cards in the deck.`);
  }
  const questions = buildQuestions(cards, mode, count);
  if (questions.length < MIN_QUIZ_CARDS) {
    throw new HttpError(400, "NOT_ENOUGH_CARDS", "Too few cards of this deck fit this game. Try multiple choice.");
  }
  return questions;
}

// The questions still to answer. A started challenge can be opened again after a refresh,
// so this also says how many are done and, for matching, which answers are used up.
export function toStart(attempt: QuizAttemptDoc) {
  const done = new Set(attempt.answers.map((a) => String(a.cardId)));
  const used = attempt.questions.filter((q) => done.has(String(q.cardId))).map((q) => ({ board: q.board, index: q.correctIndex }));
  return {
    attemptId: attempt.id as string,
    deckTitle: attempt.deckTitle,
    mode: attempt.mode,
    total: attempt.total,
    answered: done.size,
    points: attempt.points,
    used: attempt.mode === "match" ? used : [],
    questions: attempt.questions.filter((q) => !done.has(String(q.cardId))).map((q) => toQuestionDto(q, attempt.mode)),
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
  input: { cardId: string; chosenIndex?: number; text?: string; timeMs?: number },
) {
  const attempt = await getAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") throw new HttpError(409, "QUIZ_FINISHED", "This quiz is already finished");

  const question = attempt.questions.find((q) => String(q.cardId) === input.cardId);
  if (!question) throw new HttpError(400, "VALIDATION_ERROR", "This question is not part of the quiz");
  if (attempt.answers.some((a) => String(a.cardId) === input.cardId)) {
    throw new HttpError(409, "ALREADY_ANSWERED", "This question was already answered");
  }

  if (attempt.mode === "blank" ? input.text === undefined : !(input.chosenIndex! < question.options.length)) {
    throw new HttpError(400, "VALIDATION_ERROR", "This answer does not fit the question");
  }

  const correct = isCorrect(question, attempt.mode, input);
  const { points, streak } = scoreAnswer(correct, attempt.streak);
  attempt.answers.push({ cardId: question.cardId, chosenIndex: input.chosenIndex ?? null, text: input.text ?? null, correct, timeMs: input.timeMs ?? null, points });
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

  // Study progress is only kept for decks the player can open. In a challenge that may not
  // be the case, and the card may also have been deleted since; the game still counts it.
  const cardStillExists = await CardModel.exists({ _id: question.cardId, deckId: attempt.deckId });
  if (cardStillExists && (await canReadDeck(userId, attempt.deckId))) await recordAnswers(userId, String(attempt.deckId), [{ cardId: input.cardId, correct }]);

  return {
    correct,
    correctIndex: question.correctIndex,
    answer: rightAnswer(question, attempt.mode),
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
  if (attempt.challengeId) await recordChallengeResult(attempt);
  // bestScore on the deck belongs to its owner; other players' best is read from their attempts.
  await DeckModel.updateOne(
    { _id: attempt.deckId, userId },
    { $max: { bestScore: percentage(attempt.score, attempt.total) } },
  );
  return toResult(attempt, await canReadDeck(userId, attempt.deckId));
}

// GET /quizzes/:id. The results page; only for finished quizzes, so the correct answers
// of a quiz in progress are never revealed.
export async function getResult(userId: string, attemptId: string) {
  const attempt = await getAttempt(userId, attemptId);
  if (attempt.status !== "finished") throw new HttpError(409, "QUIZ_NOT_FINISHED", "This quiz is not finished yet");
  return toResult(attempt, await canReadDeck(userId, attempt.deckId));
}

function toResult(attempt: QuizAttemptDoc, canOpenDeck: boolean) {
  const answers = new Map(attempt.answers.map((a) => [String(a.cardId), a]));
  const wrong = attempt.questions
    .filter((q) => !answers.get(String(q.cardId))?.correct)
    .map((q) => {
      const given = answers.get(String(q.cardId));
      return {
        question: attempt.mode === "blank" ? `${q.question} ${q.blankText}` : q.question,
        yourAnswer: !given ? null : attempt.mode === "blank" ? (given.text || "(empty)") : q.options[given.chosenIndex!], // null = not answered
        answer: rightAnswer(q, attempt.mode),
        explanation: q.explanation,
        sourceExcerpt: q.sourceExcerpt,
        sourceLocation: q.sourceLocation,
      };
    });
  return {
    attemptId: attempt.id as string,
    deckId: String(attempt.deckId),
    deckTitle: attempt.deckTitle,
    mode: attempt.mode,
    challengeId: attempt.challengeId ? String(attempt.challengeId) : null,
    canOpenDeck,
    score: attempt.score,
    total: attempt.total,
    percentage: percentage(attempt.score, attempt.total),
    points: attempt.points,
    finishedAt: attempt.finishedAt,
    wrong,
  };
}
