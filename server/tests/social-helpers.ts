import type { Express } from "express";
import request from "supertest";
import { Types } from "mongoose";
import { CardModel } from "../src/db/models/Card.js";
import { DeckModel } from "../src/db/models/Deck.js";
import { FriendshipModel, pairOf } from "../src/db/models/Friendship.js";
import { UserModel } from "../src/db/models/User.js";

export type TestUser = { id: string; cookie: string[] };

export async function signUp(app: Express, name: string, confirmed = true): Promise<TestUser> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name, email: `${name.toLowerCase()}@example.com`, password: "test-password-1" });
  if (confirmed) await UserModel.updateOne({ _id: res.body.user.id }, { $set: { emailVerified: true, username: name.toLowerCase() } });
  return { id: res.body.user.id, cookie: res.headers["set-cookie"] as unknown as string[] };
}

export const as = (app: Express, user: TestUser) => ({
  get: (path: string) => request(app).get(`/api${path}`).set("Cookie", user.cookie),
  post: (path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", user.cookie).send(body),
  put: (path: string, body: object = {}) => request(app).put(`/api${path}`).set("Cookie", user.cookie).send(body),
  patch: (path: string, body: object = {}) => request(app).patch(`/api${path}`).set("Cookie", user.cookie).send(body),
  del: (path: string) => request(app).delete(`/api${path}`).set("Cookie", user.cookie),
});

export const befriend = (a: TestUser, b: TestUser) =>
  FriendshipModel.create({ pair: pairOf(a.id, b.id), requesterId: a.id, recipientId: b.id, status: "accepted" });

export const TERMS = ["mitochondria", "ribosome", "nucleus", "cytoplasm", "membrane", "chloroplast"];

// A ready deck with one card per term, made directly in the database.
export async function giveDeck(owner: TestUser, terms = TERMS) {
  const userId = new Types.ObjectId(owner.id);
  const deck = await DeckModel.create({ userId, documentId: new Types.ObjectId(), title: "Cells", status: "ready", settings: { count: 10, difficulty: "mixed" }, cardCount: terms.length });
  const cards = await CardModel.insertMany(
    terms.map((t, i) => ({
      userId,
      deckId: deck._id,
      question: `Which part has job ${i}?`,
      answer: t,
      distractors: ["alpha", "beta", "gamma"],
      explanation: "Because.",
      sourceExcerpt: `Job ${i} is done by the ${t} in every cell.`,
    })),
  );
  return { id: deck.id as string, cards };
}
