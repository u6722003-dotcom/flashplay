import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { CardStatModel } from "../src/db/models/CardStat.js";
import { QuizAttemptModel } from "../src/db/models/QuizAttempt.js";
import { percentage, scoreAnswer } from "../src/services/scoring.js";
import { LECTURE_NOTES } from "./fixtures/lecture-notes.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp();

async function login(email: string) {
  const res = await request(app).post("/api/auth/register").send({ name: "Tester", email, password: "test-password-1" });
  return res.headers["set-cookie"] as unknown as string[];
}

type CardDto = { id: string; answer: string };

async function makeDeck(cookie: string[]) {
  const upload = await request(app)
    .post("/api/documents")
    .set("Cookie", cookie)
    .attach("file", Buffer.from(LECTURE_NOTES.replace(/\[page \d\]\n/g, "")), "cell-biology.txt");
  const res = await request(app)
    .post("/api/decks")
    .set("Cookie", cookie)
    .send({ documentId: upload.body.document.id, count: 10, difficulty: "mixed" });
  return res.body as { deck: { id: string }; cards: CardDto[] };
}

type Question = { cardId: string; question: string; options: string[] };

async function startQuiz(cookie: string[], deckId: string, body: object = {}) {
  return request(app).post(`/api/decks/${deckId}/quizzes`).set("Cookie", cookie).send(body);
}

const answer = (cookie: string[], attemptId: string, body: object) =>
  request(app).post(`/api/quizzes/${attemptId}/answers`).set("Cookie", cookie).send(body);

// The index of the correct option, worked out in the test from the deck's cards.
const rightIndex = (q: Question, cards: CardDto[]) => q.options.indexOf(cards.find((c) => c.id === q.cardId)!.answer);

describe("scoring rules", () => {
  it("gives 10 per correct answer and +5 from the 3rd correct in a row", () => {
    expect(scoreAnswer(true, 0)).toEqual({ points: 10, streak: 1 });
    expect(scoreAnswer(true, 1)).toEqual({ points: 10, streak: 2 });
    expect(scoreAnswer(true, 2)).toEqual({ points: 15, streak: 3 });
    expect(scoreAnswer(true, 7)).toEqual({ points: 15, streak: 8 });
  });

  it("gives 0 for a wrong answer and resets the streak", () => {
    expect(scoreAnswer(false, 5)).toEqual({ points: 0, streak: 0 });
  });

  it("rounds the percentage and handles an empty quiz", () => {
    expect(percentage(2, 3)).toBe(67);
    expect(percentage(0, 0)).toBe(0);
  });
});

describe("quiz API", () => {
  beforeAll(connectTestDb);
  beforeEach(clearDb);
  afterAll(disconnectDb);

  it("starts a quiz without revealing the correct answers", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const res = await startQuiz(cookie, deck.id, { count: 5 });
    expect(res.status).toBe(201);
    expect(res.body.questions).toHaveLength(5);
    for (const q of res.body.questions as Question[]) {
      expect(Object.keys(q).sort()).toEqual(["cardId", "options", "question"]);
      expect(q.options).toHaveLength(4);
      expect(rightIndex(q, cards)).toBeGreaterThanOrEqual(0);
    }
    expect(JSON.stringify(res.body)).not.toMatch(/correct/i);
  });

  it("uses 10 questions by default, or all cards when there are fewer", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    expect((await startQuiz(cookie, deck.id)).body.questions).toHaveLength(10);
    expect((await startQuiz(cookie, deck.id, { count: 30 })).body.questions).toHaveLength(10);
  });

  it("plays a full quiz: checks answers, scores streaks, saves points and best score", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const quiz = (await startQuiz(cookie, deck.id, { count: 5 })).body as { attemptId: string; questions: Question[] };
    const [q1, q2, q3, q4] = quiz.questions;

    // Correct, correct, correct (streak bonus), wrong; the 5th is left unanswered.
    const results = [];
    for (const q of [q1, q2, q3]) {
      results.push((await answer(cookie, quiz.attemptId, { cardId: q.cardId, chosenIndex: rightIndex(q, cards), timeMs: 4000 })).body);
    }
    const wrongIndex = (rightIndex(q4, cards) + 1) % 4;
    results.push((await answer(cookie, quiz.attemptId, { cardId: q4.cardId, chosenIndex: wrongIndex })).body);

    expect(results.map((r) => r.points)).toEqual([10, 10, 15, 0]);
    expect(results.map((r) => r.streak)).toEqual([1, 2, 3, 0]);
    expect(results[3]).toMatchObject({ correct: false, correctIndex: rightIndex(q4, cards) });
    expect(results[3].explanation).toEqual(expect.any(String));

    // Each answer also updates the card's study stats (the same rule as study mode).
    expect(await CardStatModel.findOne({ cardId: q4.cardId })).toMatchObject({ wrong: 1, needsReview: true });

    const finish = await request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", cookie);
    expect(finish.status).toBe(200);
    expect(finish.body).toMatchObject({ score: 3, total: 5, percentage: 60, points: 35 });
    expect(finish.body.wrong).toHaveLength(2);
    expect(finish.body.wrong[0]).toMatchObject({ question: q4.question, yourAnswer: q4.options[wrongIndex], answer: q4.options[rightIndex(q4, cards)] });
    expect(finish.body.wrong[1]).toMatchObject({ yourAnswer: null }); // not answered

    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body.user.points).toBe(35);
    const deckRes = await request(app).get(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(deckRes.body.deck.bestScore).toBe(60);

    const result = await request(app).get(`/api/quizzes/${quiz.attemptId}`).set("Cookie", cookie);
    expect(result.body).toMatchObject({ score: 3, total: 5, points: 35, deckTitle: "cell-biology" });
  });

  it("keeps the best score when a later quiz goes worse", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const play = async (correct: boolean) => {
      const quiz = (await startQuiz(cookie, deck.id, { count: 4 })).body as { attemptId: string; questions: Question[] };
      for (const q of quiz.questions) {
        const right = rightIndex(q, cards);
        await answer(cookie, quiz.attemptId, { cardId: q.cardId, chosenIndex: correct ? right : (right + 1) % 4 });
      }
      await request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", cookie);
    };
    await play(true);
    await play(false);
    const deckRes = await request(app).get(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(deckRes.body.deck.bestScore).toBe(100);
  });

  it("refuses a second answer to the same question and answers after finishing", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    const quiz = (await startQuiz(cookie, deck.id, { count: 4 })).body as { attemptId: string; questions: Question[] };
    const [q1, q2] = quiz.questions;
    expect((await answer(cookie, quiz.attemptId, { cardId: q1.cardId, chosenIndex: 0 })).status).toBe(200);
    const again = await answer(cookie, quiz.attemptId, { cardId: q1.cardId, chosenIndex: 1 });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_ANSWERED");

    await request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", cookie);
    expect((await answer(cookie, quiz.attemptId, { cardId: q2.cardId, chosenIndex: 0 })).status).toBe(409);
  });

  it("adds the points only once when finish is sent twice at the same time", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const quiz = (await startQuiz(cookie, deck.id, { count: 4 })).body as { attemptId: string; questions: Question[] };
    const q = quiz.questions[0];
    await answer(cookie, quiz.attemptId, { cardId: q.cardId, chosenIndex: rightIndex(q, cards) });
    const finish = () => request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", cookie);
    const statuses = (await Promise.all([finish(), finish()])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body.user.points).toBe(10);
  });

  it("does not show results of a quiz in progress", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    const quiz = (await startQuiz(cookie, deck.id, { count: 4 })).body;
    expect((await request(app).get(`/api/quizzes/${quiz.attemptId}`).set("Cookie", cookie)).status).toBe(409);
  });

  it("validates answers", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    const quiz = (await startQuiz(cookie, deck.id, { count: 4 })).body as { attemptId: string; questions: Question[] };
    const cardId = quiz.questions[0].cardId;
    expect((await answer(cookie, quiz.attemptId, { cardId, chosenIndex: 4 })).status).toBe(400);
    expect((await answer(cookie, quiz.attemptId, { cardId, chosenIndex: "1" })).status).toBe(400);
    expect((await answer(cookie, quiz.attemptId, { cardId: "000000000000000000000000", chosenIndex: 0 })).status).toBe(400);
    expect((await startQuiz(cookie, deck.id, { count: 2 })).status).toBe(400);
  });

  it("needs at least 4 cards", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    for (const card of cards.slice(0, 7)) await request(app).delete(`/api/cards/${card.id}`).set("Cookie", cookie);
    const res = await startQuiz(cookie, deck.id);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NOT_ENOUGH_CARDS");
  });

  it("keeps other users out", async () => {
    const owner = await login("a@example.com");
    const { deck } = await makeDeck(owner);
    const quiz = (await startQuiz(owner, deck.id, { count: 4 })).body as { attemptId: string; questions: Question[] };
    const other = await login("b@example.com");
    expect((await startQuiz(other, deck.id)).status).toBe(404);
    expect((await answer(other, quiz.attemptId, { cardId: quiz.questions[0].cardId, chosenIndex: 0 })).status).toBe(404);
    expect((await request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", other)).status).toBe(404);
    expect((await request(app).post("/api/quizzes/abc/finish")).status).toBe(401);
  });

  it("deletes quiz attempts with their deck", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    await startQuiz(cookie, deck.id, { count: 4 });
    await request(app).delete(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(await QuizAttemptModel.countDocuments()).toBe(0);
  });
});
