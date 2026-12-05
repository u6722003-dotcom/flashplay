import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { LECTURE_NOTES } from "./fixtures/lecture-notes.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp();

async function login(email: string) {
  const res = await request(app).post("/api/auth/register").send({ name: "Tester", email, password: "test-password-1" });
  return res.headers["set-cookie"] as unknown as string[];
}

type CardDto = { id: string; answer: string };

async function makeDeck(cookie: string[], title?: string) {
  const upload = await request(app)
    .post("/api/documents")
    .set("Cookie", cookie)
    .attach("file", Buffer.from(LECTURE_NOTES.replace(/\[page \d\]\n/g, "")), "cell-biology.txt");
  const res = await request(app)
    .post("/api/decks")
    .set("Cookie", cookie)
    .send({ documentId: upload.body.document.id, count: 10, difficulty: "mixed", title });
  return res.body as { deck: { id: string }; cards: CardDto[] };
}

const study = (cookie: string[], deckId: string, results: { cardId: string; knew: boolean }[]) =>
  request(app).post(`/api/decks/${deckId}/study-results`).set("Cookie", cookie).send({ results });
const review = (cookie: string[], results: { cardId: string; correct: boolean }[]) =>
  request(app).post("/api/review/results").set("Cookie", cookie).send({ results });

// Plays a quiz of `count` questions, answering the first `right` correctly and the rest wrong.
async function playQuiz(cookie: string[], deckId: string, cards: CardDto[], count: number, right: number) {
  const quiz = (await request(app).post(`/api/decks/${deckId}/quizzes`).set("Cookie", cookie).send({ count })).body;
  for (const [i, q] of (quiz.questions as { cardId: string; options: string[] }[]).entries()) {
    const correctIndex = q.options.indexOf(cards.find((c) => c.id === q.cardId)!.answer);
    const chosenIndex = i < right ? correctIndex : (correctIndex + 1) % 4;
    await request(app).post(`/api/quizzes/${quiz.attemptId}/answers`).set("Cookie", cookie).send({ cardId: q.cardId, chosenIndex });
  }
  await request(app).post(`/api/quizzes/${quiz.attemptId}/finish`).set("Cookie", cookie);
}

beforeAll(connectTestDb);
beforeEach(clearDb);
afterAll(disconnectDb);

describe("review of mistakes", () => {
  it("collects cards marked for review from all decks, with the deck title", async () => {
    const cookie = await login("a@example.com");
    const a = await makeDeck(cookie, "Deck A");
    const b = await makeDeck(cookie, "Deck B");
    await study(cookie, a.deck.id, [{ cardId: a.cards[0].id, knew: false }, { cardId: a.cards[1].id, knew: true }]);
    await study(cookie, b.deck.id, [{ cardId: b.cards[0].id, knew: false }]);

    const res = await request(app).get("/api/review").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.cards.map((c: { id: string }) => c.id).sort()).toEqual([a.cards[0].id, b.cards[0].id].sort());
    expect(res.body.cards.map((c: { deckTitle: string }) => c.deckTitle).sort()).toEqual(["Deck A", "Deck B"]);
    expect(res.body.cards[0]).toHaveProperty("answer"); // a full card, for the flip card
  });

  it("keeps a card until it is answered correctly twice in a row", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const cardId = cards[0].id;
    await study(cookie, deck.id, [{ cardId, knew: false }]);

    expect((await review(cookie, [{ cardId, correct: true }])).body).toEqual({ remaining: 1 });
    expect((await review(cookie, [{ cardId, correct: false }])).body).toEqual({ remaining: 1 }); // streak broken
    expect((await review(cookie, [{ cardId, correct: true }])).body).toEqual({ remaining: 1 });
    expect((await review(cookie, [{ cardId, correct: true }])).body).toEqual({ remaining: 0 });
    expect((await request(app).get("/api/review").set("Cookie", cookie)).body.cards).toEqual([]);
  });

  it("includes wrong quiz answers", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    await playQuiz(cookie, deck.id, cards, 4, 1);
    expect((await request(app).get("/api/review").set("Cookie", cookie)).body.cards).toHaveLength(3);
  });

  it("rejects other users' cards and bad bodies", async () => {
    const owner = await login("a@example.com");
    const { cards } = await makeDeck(owner);
    const other = await login("b@example.com");
    expect((await review(other, [{ cardId: cards[0].id, correct: true }])).status).toBe(400);
    expect((await review(other, [{ cardId: "nope", correct: true }])).status).toBe(400);
    expect((await review(other, [])).status).toBe(400);
    expect((await request(app).get("/api/review")).status).toBe(401);
  });
});

describe("GET /api/stats/me", () => {
  it("starts empty for a new user", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).get("/api/stats/me").set("Cookie", cookie);
    expect(res.body).toEqual({ points: 0, quizzes: 0, accuracy: null, toReview: 0, history: [], perDeck: [] });
  });

  it("sums finished quizzes into points, accuracy, history and per-deck results", async () => {
    const cookie = await login("a@example.com");
    const a = await makeDeck(cookie, "Deck A");
    const b = await makeDeck(cookie, "Deck B");
    await playQuiz(cookie, a.deck.id, a.cards, 4, 4); // 4/4: 10+10+15+15 = 50 points
    await playQuiz(cookie, a.deck.id, a.cards, 4, 2); // 2/4: 20 points
    await playQuiz(cookie, b.deck.id, b.cards, 4, 0); // 0/4
    // An unfinished quiz does not count.
    await request(app).post(`/api/decks/${b.deck.id}/quizzes`).set("Cookie", cookie).send({ count: 4 });

    const res = await request(app).get("/api/stats/me").set("Cookie", cookie);
    expect(res.body).toMatchObject({ points: 70, quizzes: 3, accuracy: 50, toReview: 6 });
    expect(res.body.history).toHaveLength(3);
    expect(res.body.history[0]).toMatchObject({ deckTitle: "Deck B", score: 0, total: 4, percentage: 0, points: 0 });
    expect(res.body.perDeck).toEqual([
      expect.objectContaining({ title: "Deck B", quizzes: 1, bestScore: 0 }),
      expect.objectContaining({ title: "Deck A", quizzes: 2, bestScore: 100 }),
    ]);
  });

  it("only counts the user's own quizzes", async () => {
    const owner = await login("a@example.com");
    const { deck, cards } = await makeDeck(owner);
    await playQuiz(owner, deck.id, cards, 4, 4);
    const other = await login("b@example.com");
    expect((await request(app).get("/api/stats/me").set("Cookie", other)).body).toMatchObject({ points: 0, quizzes: 0 });
  });
});
