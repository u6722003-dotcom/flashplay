import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { CardStatModel, applyAnswer } from "../src/db/models/CardStat.js";
import { LECTURE_NOTES } from "./fixtures/lecture-notes.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp();

async function login(email: string) {
  const res = await request(app).post("/api/auth/register").send({ name: "Tester", email, password: "test-password-1" });
  return res.headers["set-cookie"] as unknown as string[];
}

async function makeDeck(cookie: string[]) {
  const upload = await request(app)
    .post("/api/documents")
    .set("Cookie", cookie)
    .attach("file", Buffer.from(LECTURE_NOTES.replace(/\[page \d\]\n/g, "")), "cell-biology.txt");
  const res = await request(app)
    .post("/api/decks")
    .set("Cookie", cookie)
    .send({ documentId: upload.body.document.id, count: 10, difficulty: "mixed" });
  return res.body as { deck: { id: string }; cards: { id: string }[] };
}

const study = (cookie: string[], deckId: string, results: { cardId: string; knew: boolean }[]) =>
  request(app).post(`/api/decks/${deckId}/study-results`).set("Cookie", cookie).send({ results });

describe("applyAnswer", () => {
  const fresh = () => ({ seen: 0, correct: 0, wrong: 0, correctStreak: 0, needsReview: false, lastAnsweredAt: null as Date | null });

  it("counts a correct answer and builds the streak", () => {
    const stat = fresh();
    applyAnswer(stat, true);
    expect(stat).toMatchObject({ seen: 1, correct: 1, wrong: 0, correctStreak: 1, needsReview: false });
    expect(stat.lastAnsweredAt).toBeInstanceOf(Date);
  });

  it("marks a wrong answer for review and resets the streak", () => {
    const stat = { ...fresh(), correctStreak: 3 };
    applyAnswer(stat, false);
    expect(stat).toMatchObject({ seen: 1, wrong: 1, correctStreak: 0, needsReview: true });
  });

  it("clears the review mark only after 2 correct answers in a row", () => {
    const stat = fresh();
    applyAnswer(stat, false);
    applyAnswer(stat, true);
    expect(stat.needsReview).toBe(true);
    applyAnswer(stat, true);
    expect(stat.needsReview).toBe(false);
  });
});

describe("POST /api/decks/:id/study-results", () => {
  beforeAll(connectTestDb);
  beforeEach(clearDb);
  afterAll(disconnectDb);

  it("saves results per card and shows progress on the deck", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    const [first, second] = cards;

    const res = await study(cookie, deck.id, [
      { cardId: first.id, knew: true },
      { cardId: second.id, knew: false },
    ]);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ updated: 2 });

    // A second session updates the same records instead of making new ones.
    await study(cookie, deck.id, [{ cardId: first.id, knew: true }]);
    const stat = await CardStatModel.findOne({ cardId: first.id });
    expect(stat).toMatchObject({ seen: 2, correct: 2, correctStreak: 2, needsReview: false });
    expect(await CardStatModel.countDocuments()).toBe(2);

    const deckRes = await request(app).get(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(deckRes.body.progress).toEqual({ studied: 2, needsReview: 1 });
  });

  it("handles the same card twice in one request", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    await study(cookie, deck.id, [
      { cardId: cards[0].id, knew: false },
      { cardId: cards[0].id, knew: true },
    ]);
    expect(await CardStatModel.findOne({ cardId: cards[0].id })).toMatchObject({ seen: 2, wrong: 1, correct: 1, needsReview: true });
  });

  it("rejects bad bodies and cards from another deck", async () => {
    const cookie = await login("a@example.com");
    const a = await makeDeck(cookie);
    const b = await makeDeck(cookie);
    expect((await study(cookie, a.deck.id, [])).status).toBe(400);
    expect((await study(cookie, a.deck.id, [{ cardId: "nope", knew: true }])).status).toBe(400);
    const res = await study(cookie, a.deck.id, [{ cardId: b.cards[0].id, knew: true }]);
    expect(res.status).toBe(400);
    expect(await CardStatModel.countDocuments()).toBe(0);
  });

  it("returns 404 for another user's deck", async () => {
    const owner = await login("a@example.com");
    const { deck, cards } = await makeDeck(owner);
    const other = await login("b@example.com");
    expect((await study(other, deck.id, [{ cardId: cards[0].id, knew: true }])).status).toBe(404);
  });

  it("requires login", async () => {
    expect((await request(app).post("/api/decks/abc/study-results").send({ results: [] })).status).toBe(401);
  });

  it("deletes stats together with their card or deck", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    await study(cookie, deck.id, cards.slice(0, 3).map((c) => ({ cardId: c.id, knew: true })));
    await request(app).delete(`/api/cards/${cards[0].id}`).set("Cookie", cookie);
    expect(await CardStatModel.countDocuments()).toBe(2);
    await request(app).delete(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(await CardStatModel.countDocuments()).toBe(0);
  });
});
