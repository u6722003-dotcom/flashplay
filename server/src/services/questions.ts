import { Types } from "mongoose";
import { checkTyped, makeBlank } from "./blanks.js";
import type { CardDoc } from "../db/models/Card.js";
import type { GameMode, GameQuestion } from "../db/models/QuizAttempt.js";

// Builds the questions of a game from a deck's cards. Three modes share one engine
// (services/quizzes.ts): every question is answered once and checked on the server.
//   choice: 4 options, one right
//   blank:  a sentence with a missing word to type
//   match:  boards of questions and answers; each question's options are the board's answers

const BOARD_SIZE = 5;

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildQuestions(cards: CardDoc[], mode: GameMode, count: number): GameQuestion[] {
  const picked = shuffle(cards);
  const base = (card: CardDoc) => ({
    cardId: card._id as Types.ObjectId,
    question: card.question,
    options: [] as string[],
    correctIndex: 0,
    blankText: "",
    blankAnswer: "",
    notThese: [] as string[],
    board: 0,
    explanation: card.explanation,
    sourceExcerpt: card.sourceExcerpt,
    sourceLocation: card.sourceLocation,
  });

  if (mode === "blank") {
    return picked
      .flatMap((card) => {
        const blank = makeBlank(card);
        return blank ? [{ ...base(card), blankText: blank.text, blankAnswer: blank.answer, notThese: [...card.distractors] }] : [];
      })
      .slice(0, count);
  }

  if (mode === "match") {
    // Two cards with the same answer on one board would be unfair, so each answer is used once.
    const seen = new Set<string>();
    const unique = picked
      .filter((c) => {
        const key = c.answer.trim().toLowerCase();
        return !seen.has(key) && seen.add(key);
      })
      .slice(0, count);
    // Boards of similar size: 16 cards become 4 + 4 + 4 + 4, never 5 + 5 + 5 + 1.
    const boards = Math.ceil(unique.length / BOARD_SIZE);
    return Array.from({ length: boards }, (_, b) => {
      const onBoard = unique.filter((_c, i) => i % boards === b);
      const options = shuffle(onBoard.map((c) => c.answer));
      return onBoard.map((card) => ({ ...base(card), options, correctIndex: options.indexOf(card.answer), board: b }));
    }).flat();
  }

  return picked.slice(0, count).map((card) => {
    const options = shuffle([card.answer, ...card.distractors]);
    return { ...base(card), options, correctIndex: options.indexOf(card.answer) };
  });
}

// What the browser may see before answering: never the right answer.
export function toQuestionDto(q: GameQuestion, mode: GameMode) {
  const cardId = String(q.cardId);
  if (mode === "blank") return { cardId, question: q.question, text: q.blankText, letters: [...q.blankAnswer].length };
  if (mode === "match") return { cardId, question: q.question, options: [...q.options], board: q.board };
  return { cardId, question: q.question, options: [...q.options] };
}

export const rightAnswer = (q: GameQuestion, mode: GameMode) => (mode === "blank" ? q.blankAnswer : q.options[q.correctIndex]);

export function isCorrect(q: GameQuestion, mode: GameMode, input: { chosenIndex?: number; text?: string }) {
  return mode === "blank" ? checkTyped(input.text ?? "", q.blankAnswer, q.notThese) : input.chosenIndex === q.correctIndex;
}
