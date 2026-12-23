import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { checkTyped, makeBlank } from "../src/services/blanks.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";
import { as, giveDeck, signUp } from "./social-helpers.js";

const app = testApp();

describe("makeBlank", () => {
  const card = (question: string, answer: string, sourceExcerpt = "") => ({ question, answer, sourceExcerpt });

  it("hides a short answer inside the quoted sentence", () => {
    expect(makeBlank(card("What makes energy?", "Mitochondria", "In cells, mitochondria release energy from glucose."))).toEqual({
      text: "In cells, _____ release energy from glucose.",
      answer: "mitochondria",
    });
  });
  it("hides the key word of a long answer, but not one the question gives away", () => {
    expect(makeBlank(card("What is osmosis?", "Osmosis is diffusion of water through membranes"))).toEqual({
      text: "Osmosis is _____ of water through membranes",
      answer: "diffusion",
    });
  });
  it("only matches whole words", () => {
    expect(makeBlank(card("Which acid?", "RNA", "The journal explains external factors in detail."))).toEqual({ text: "_____", answer: "RNA" });
  });
  it("skips a card with nothing useful to hide", () => {
    expect(makeBlank(card("Is it so or not?", "It is so"))).toBeNull();
  });
});

describe("checkTyped", () => {
  it.each([
    ["Mitochondria", "mitochondria", true],
    [" cafe ", "café", true],
    ["mitochondira", "mitochondria", true], // two letters swapped
    ["mitochondrias", "mitochondria", true],
    ["nucleus", "ribosome", false],
    ["meiosis", "mitosis", false], // two letters apart: another word
    ["RNB", "RNA", false], // short words must be exact
    ["1945", "1946", false],
    ["", "nucleus", false],
  ])("%s for %s -> %s", (typed, answer, ok) => expect(checkTyped(typed, answer)).toBe(ok));

  it("does not take one of the card's wrong options for a typo", () => {
    expect(checkTyped("effect", "affect")).toBe(true);
    expect(checkTyped("effect", "affect", ["effect"])).toBe(false);
  });
});

describe("game modes", () => {
  beforeAll(connectTestDb);
  beforeEach(clearDb);
  afterAll(disconnectDb);

  it("plays fill in the blanks without revealing the word first", async () => {
    const ana = await signUp(app, "Ana");
    const deck = await giveDeck(ana);
    const start = await as(app, ana).post(`/decks/${deck.id}/quizzes`, { count: 4, mode: "blank" });
    expect(start.status).toBe(201);
    const [q1, q2] = start.body.questions;
    expect(Object.keys(q1).sort()).toEqual(["cardId", "letters", "question", "text"]);
    const answerOf = (id: string) => deck.cards.find((c) => c.id === id)!.answer;
    expect(JSON.stringify(start.body)).not.toContain(answerOf(q1.cardId));

    const right = await as(app, ana).post(`/quizzes/${start.body.attemptId}/answers`, { cardId: q1.cardId, text: answerOf(q1.cardId).toUpperCase() });
    expect(right.body).toMatchObject({ correct: true, points: 10, answer: answerOf(q1.cardId) });
    const wrong = await as(app, ana).post(`/quizzes/${start.body.attemptId}/answers`, { cardId: q2.cardId, text: "alpha" });
    expect(wrong.body).toMatchObject({ correct: false, points: 0 });
    const noText = await as(app, ana).post(`/quizzes/${start.body.attemptId}/answers`, { cardId: start.body.questions[2].cardId, chosenIndex: 0 });
    expect(noText.status).toBe(400);

    const done = await as(app, ana).post(`/quizzes/${start.body.attemptId}/finish`);
    expect(done.body).toMatchObject({ mode: "blank", score: 1, total: 4, canOpenDeck: true });
    expect(done.body.wrong.find((w: { yourAnswer: string }) => w.yourAnswer === "alpha")).toBeTruthy();
  });

  it("plays matching: boards share their answers and are balanced", async () => {
    const ana = await signUp(app, "Ana");
    const deck = await giveDeck(ana);
    const { body } = await as(app, ana).post(`/decks/${deck.id}/quizzes`, { count: 6, mode: "match" });
    const onBoard = (b: number) => body.questions.filter((q: { board: number }) => q.board === b);
    expect(onBoard(0)).toHaveLength(3);
    expect(onBoard(1)).toHaveLength(3);
    expect(onBoard(0)[0].options).toEqual(onBoard(0)[1].options);

    const q = onBoard(0)[0];
    const index = q.options.indexOf(deck.cards.find((c) => c.id === q.cardId)!.answer);
    const post = (cardId: string, chosenIndex: number) => as(app, ana).post(`/quizzes/${body.attemptId}/answers`, { cardId, chosenIndex });
    expect((await post(q.cardId, 3)).status).toBe(400); // only 3 options on this board
    expect((await post(q.cardId, index)).body).toMatchObject({ correct: true, correctIndex: index });
    expect((await post(q.cardId, index)).status).toBe(409);
  });

  it("matching never puts the same answer on the board twice", async () => {
    const ana = await signUp(app, "Ana");
    const deck = await giveDeck(ana, ["cell", "cell", "Cell", "atom", "gene"]);
    const res = await as(app, ana).post(`/decks/${deck.id}/quizzes`, { mode: "match" });
    expect(res.body.error.code).toBe("NOT_ENOUGH_CARDS");
  });
});
