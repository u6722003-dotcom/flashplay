import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { CardModel } from "../src/db/models/Card.js";
import { DeckModel } from "../src/db/models/Deck.js";
import type { AiProvider } from "../src/services/ai/schema.js";
import { LECTURE_NOTES } from "./fixtures/lecture-notes.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp();

async function login(email: string) {
  const res = await request(app).post("/api/auth/register").send({ name: "Tester", email, password: "test-password-1" });
  return res.headers["set-cookie"] as unknown as string[];
}

async function upload(cookie: string[], targetApp = app) {
  const res = await request(targetApp)
    .post("/api/documents")
    .set("Cookie", cookie)
    .attach("file", Buffer.from(LECTURE_NOTES.replace(/\[page \d\]\n/g, "")), "cell-biology.txt");
  return res.body.document.id as string;
}

async function makeDeck(cookie: string[]) {
  const documentId = await upload(cookie);
  const res = await request(app).post("/api/decks").set("Cookie", cookie).send({ documentId, count: 10, difficulty: "mixed" });
  expect(res.status).toBe(201);
  return res.body as { deck: { id: string; cardCount: number }; cards: { id: string; answer: string; distractors: string[] }[] };
}

beforeAll(connectTestDb);
beforeEach(clearDb);
afterAll(disconnectDb);

describe("POST /api/decks", () => {
  it("generates a ready deck with validated cards, titled after the document", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    expect(deck).toMatchObject({ title: "cell-biology", status: "ready", cardCount: 10, settings: { count: 10, difficulty: "mixed" } });
    expect(cards).toHaveLength(10);
    expect(await CardModel.countDocuments({ deckId: deck.id })).toBe(10);
  });

  it("rejects invalid settings with 400", async () => {
    const cookie = await login("a@example.com");
    const documentId = await upload(cookie);
    const res = await request(app).post("/api/decks").set("Cookie", cookie).send({ documentId, count: 15, difficulty: "mixed" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain("count");
  });

  it("returns 404 for another user's document", async () => {
    const alice = await login("alice@example.com");
    const documentId = await upload(alice);
    const bob = await login("bob@example.com");
    const res = await request(app).post("/api/decks").set("Cookie", bob).send({ documentId, count: 10, difficulty: "easy" });
    expect(res.status).toBe(404);
  });

  it("enforces the hourly generation limit with 429", async () => {
    const limited = testApp({ GENERATION_LIMIT_PER_HOUR: 1 });
    const cookie = await login("a@example.com");
    const documentId = await upload(cookie, limited);
    const body = { documentId, count: 10, difficulty: "easy" };
    expect((await request(limited).post("/api/decks").set("Cookie", cookie).send(body)).status).toBe(201);
    const second = await request(limited).post("/api/decks").set("Cookie", cookie).send(body);
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe("RATE_LIMITED");
  });

  it("returns 502 and marks the deck failed when the AI fails", async () => {
    const broken: AiProvider = { name: "broken", generate: async () => ({ items: [] }) };
    const failingApp = testApp({}, broken);
    const cookie = await login("a@example.com");
    const documentId = await upload(cookie, failingApp);
    const res = await request(failingApp).post("/api/decks").set("Cookie", cookie).send({ documentId, count: 10, difficulty: "easy" });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("AI_FAILED");
    expect(await DeckModel.findOne({ status: "failed" })).not.toBeNull();
  });
});

describe("reading, renaming and deleting decks", () => {
  it("lists and returns only the user's own decks", async () => {
    const alice = await login("alice@example.com");
    const { deck } = await makeDeck(alice);
    const bob = await login("bob@example.com");

    expect((await request(app).get(`/api/decks/${deck.id}`).set("Cookie", bob)).status).toBe(404);
    expect((await request(app).get("/api/decks").set("Cookie", bob)).body.decks).toEqual([]);
    const own = await request(app).get(`/api/decks/${deck.id}`).set("Cookie", alice);
    expect(own.status).toBe(200);
    expect(own.body.cards).toHaveLength(10);
  });

  it("renames a deck", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    const res = await request(app).patch(`/api/decks/${deck.id}`).set("Cookie", cookie).send({ title: "  Cells, week 3 " });
    expect(res.body.deck.title).toBe("Cells, week 3");
  });

  it("deletes a deck together with its cards", async () => {
    const cookie = await login("a@example.com");
    const { deck } = await makeDeck(cookie);
    expect((await request(app).delete(`/api/decks/${deck.id}`).set("Cookie", cookie)).status).toBe(204);
    expect(await CardModel.countDocuments({ deckId: deck.id })).toBe(0);
    expect((await request(app).get(`/api/decks/${deck.id}`).set("Cookie", cookie)).status).toBe(404);
  });
});

describe("editing and deleting cards", () => {
  it("edits a card and marks it as edited", async () => {
    const cookie = await login("a@example.com");
    const { cards } = await makeDeck(cookie);
    const res = await request(app)
      .patch(`/api/cards/${cards[0].id}`)
      .set("Cookie", cookie)
      .send({ question: "What do mitochondria release from glucose?", answer: "Energy" });
    expect(res.status).toBe(200);
    expect(res.body.card).toMatchObject({ answer: "Energy", edited: true });
  });

  it("refuses an answer that is also one of the wrong options", async () => {
    const cookie = await login("a@example.com");
    const { cards } = await makeDeck(cookie);
    const res = await request(app).patch(`/api/cards/${cards[0].id}`).set("Cookie", cookie).send({ answer: cards[0].distractors[1] });
    expect(res.status).toBe(400);
  });

  it("deletes a card and updates the deck's card count", async () => {
    const cookie = await login("a@example.com");
    const { deck, cards } = await makeDeck(cookie);
    expect((await request(app).delete(`/api/cards/${cards[0].id}`).set("Cookie", cookie)).status).toBe(204);
    const after = await request(app).get(`/api/decks/${deck.id}`).set("Cookie", cookie);
    expect(after.body.deck.cardCount).toBe(9);
    expect(after.body.cards).toHaveLength(9);
  });

  it("does not let another user edit or delete a card", async () => {
    const alice = await login("alice@example.com");
    const { cards } = await makeDeck(alice);
    const bob = await login("bob@example.com");
    expect((await request(app).patch(`/api/cards/${cards[0].id}`).set("Cookie", bob).send({ answer: "Hacked" })).status).toBe(404);
    expect((await request(app).delete(`/api/cards/${cards[0].id}`).set("Cookie", bob)).status).toBe(404);
  });
});
