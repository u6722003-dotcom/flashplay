import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { ChallengeModel } from "../src/db/models/Challenge.js";
import { CardStatModel } from "../src/db/models/CardStat.js";
import { rankPlayers } from "../src/services/challenges.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";
import { as, befriend, giveDeck, signUp, type TestUser } from "./social-helpers.js";

const app = testApp();
let ana: TestUser, bob: TestUser, eve: TestUser;

beforeAll(connectTestDb);
beforeEach(async () => {
  await clearDb();
  [ana, bob, eve] = [await signUp(app, "Ana"), await signUp(app, "Bob"), await signUp(app, "Eve")];
});
afterAll(disconnectDb);

describe("friends", () => {
  it("search finds people by username start or full e-mail and never shows e-mails", async () => {
    const byName = await as(app, ana).post("/users/search", { query: "@BOB" });
    expect(byName.body.users).toEqual([{ id: bob.id, name: "Bob", username: "bob", avatarColor: "cobalt", relation: "none" }]);
    expect((await as(app, ana).post("/users/search", { query: "bob@example.com" })).body.users).toHaveLength(1);
    expect((await as(app, ana).post("/users/search", { query: "bob@example" })).body.users).toHaveLength(0);
    expect((await as(app, ana).post("/users/search", { query: "bo" })).status).toBe(400);
    expect((await as(app, ana).post("/users/search", { query: "..." })).body.users).toHaveLength(0);
  });

  it("request, badge, accept, remove", async () => {
    expect((await as(app, ana).post("/friends", { userId: bob.id })).body.relation).toBe("outgoing");
    expect((await as(app, bob).get("/auth/me")).body.notifications.requests).toBe(1);
    expect((await as(app, ana).post(`/friends/${bob.id}/accept`)).status).toBe(404); // not hers to accept
    expect((await as(app, bob).post(`/friends/${ana.id}/accept`)).status).toBe(204);
    expect((await as(app, ana).get("/friends")).body.friends.map((f: { name: string }) => f.name)).toEqual(["Bob"]);
    await as(app, ana).del(`/friends/${bob.id}`);
    expect((await as(app, bob).get("/friends")).body.friends).toEqual([]);
  });

  it("two requests to each other become a friendship", async () => {
    await as(app, ana).post("/friends", { userId: bob.id });
    expect((await as(app, bob).post("/friends", { userId: ana.id })).body.relation).toBe("friend");
  });

  it("needs a confirmed e-mail, and cannot add yourself", async () => {
    const newbie = await signUp(app, "Newbie", false);
    expect((await as(app, newbie).post("/friends", { userId: bob.id })).body.error.code).toBe("EMAIL_NOT_CONFIRMED");
    expect((await as(app, ana).post("/users/search", { query: "newbie@example.com" })).body.users).toHaveLength(0);
    expect((await as(app, ana).post("/friends", { userId: ana.id })).status).toBe(400);
  });

  it("strangers cannot open each other's page; friends can, without the e-mail", async () => {
    expect((await as(app, eve).get(`/users/${ana.id}`)).status).toBe(404);
    await befriend(ana, bob);
    const page = await as(app, bob).get(`/users/${ana.id}`);
    expect(page.body.user).toMatchObject({ name: "Ana", relation: "friend", quizzes: 0 });
    expect(JSON.stringify(page.body)).not.toContain("@");
  });
});

describe("class groups", () => {
  async function makeGroup() {
    await befriend(ana, bob);
    const res = await as(app, ana).post("/groups", { name: "Databases", course: "ITX 3002", memberIds: [bob.id] });
    expect(res.status).toBe(201);
    return res.body.id as string;
  }

  it("only friends can be added, and outsiders see nothing", async () => {
    const id = await makeGroup();
    expect((await as(app, ana).post(`/groups/${id}/members`, { memberIds: [eve.id] })).status).toBe(400);
    for (const path of ["", "/messages"]) expect((await as(app, eve).get(`/groups/${id}${path}`)).status).toBe(404);
    expect((await as(app, eve).post(`/groups/${id}/messages`, { text: "hi" })).status).toBe(404);
    expect((await as(app, bob).patch(`/groups/${id}`, { name: "Mine" })).status).toBe(403);
    expect((await as(app, bob).del(`/groups/${id}`)).status).toBe(403);
  });

  it("a shared deck can be studied with own progress, but not changed", async () => {
    const id = await makeGroup();
    const deck = await giveDeck(ana);
    expect((await as(app, bob).get(`/decks/${deck.id}`)).status).toBe(404);
    expect((await as(app, bob).post(`/groups/${id}/decks`, { deckId: deck.id })).status).toBe(404); // not his deck
    expect((await as(app, ana).post(`/groups/${id}/decks`, { deckId: deck.id })).status).toBe(204);

    const seen = await as(app, bob).get(`/decks/${deck.id}`);
    expect(seen.body.deck).toMatchObject({ isOwner: false, ownerName: "Ana", documentId: null, bestScore: null });
    const cardId = deck.cards[0].id;
    await as(app, bob).post(`/decks/${deck.id}/study-results`, { results: [{ cardId, knew: false }] });
    expect((await as(app, bob).get("/review")).body.cards).toHaveLength(1);
    expect((await as(app, ana).get("/review")).body.cards).toHaveLength(0);

    expect((await as(app, bob).patch(`/cards/${cardId}`, { question: "Changed?" })).status).toBe(404);
    expect((await as(app, bob).patch(`/decks/${deck.id}`, { title: "Mine" })).status).toBe(404);
    expect((await as(app, bob).del(`/decks/${deck.id}`)).status).toBe(404);

    // Withdrawn: no access and nothing left to review, although the progress is kept.
    await as(app, ana).del(`/groups/${id}/decks/${deck.id}`);
    expect((await as(app, bob).get(`/decks/${deck.id}`)).status).toBe(404);
    expect((await as(app, bob).get("/review")).body.cards).toHaveLength(0);
    expect((await as(app, bob).get("/stats/me")).body.toReview).toBe(0);
    expect(await CardStatModel.countDocuments({ userId: bob.id })).toBe(1);
  });

  it("deleting a deck removes it from the group", async () => {
    const id = await makeGroup();
    const deck = await giveDeck(ana);
    await as(app, ana).post(`/groups/${id}/decks`, { deckId: deck.id });
    await as(app, ana).del(`/decks/${deck.id}`);
    expect((await as(app, bob).get(`/groups/${id}`)).body.group.decks).toEqual([]);
  });

  it("ranks members by points of the last 7 days", async () => {
    const id = await makeGroup();
    const deck = await giveDeck(bob);
    const quiz = (await as(app, bob).post(`/decks/${deck.id}/quizzes`, { mode: "blank" })).body;
    const cardId = quiz.questions[0].cardId;
    await as(app, bob).post(`/quizzes/${quiz.attemptId}/answers`, { cardId, text: deck.cards.find((c) => c.id === cardId)!.answer });
    await as(app, bob).post(`/quizzes/${quiz.attemptId}/finish`);
    const { members } = (await as(app, ana).get(`/groups/${id}`)).body.group;
    expect(members.map((m: { name: string; weekPoints: number }) => [m.name, m.weekPoints])).toEqual([["Bob", 10], ["Ana", 0]]);
  });

  it("chat: order, paging, and who may delete", async () => {
    const id = await makeGroup();
    await as(app, ana).post(`/groups/${id}/messages`, { text: "first" });
    const second = await as(app, bob).post(`/groups/${id}/messages`, { text: "<b>second</b>" });
    const list = (await as(app, bob).get(`/groups/${id}/messages`)).body;
    expect(list.messages.map((m: { text: string; mine: boolean }) => [m.text, m.mine])).toEqual([["first", false], ["<b>second</b>", true]]);
    expect((await as(app, bob).get(`/groups/${id}/messages?before=${second.body.id}`)).body.messages).toHaveLength(1);
    expect((await as(app, ana).post(`/groups/${id}/messages`, { text: "   " })).status).toBe(400);
    expect((await as(app, bob).del(`/groups/${id}/messages/${list.messages[0].id}`)).status).toBe(403);
    expect((await as(app, ana).del(`/groups/${id}/messages/${second.body.id}`)).status).toBe(204); // owner
  });

  it("when the owner leaves, the next member takes over; the last one closes the group", async () => {
    const id = await makeGroup();
    const deck = await giveDeck(ana);
    await as(app, ana).post(`/groups/${id}/decks`, { deckId: deck.id });
    expect((await as(app, bob).del(`/groups/${id}/members/${ana.id}`)).status).toBe(403);
    await as(app, ana).del(`/groups/${id}/members/${ana.id}`);
    expect((await as(app, bob).get(`/groups/${id}`)).body.group).toMatchObject({ isOwner: true, decks: [] });
    await as(app, bob).del(`/groups/${id}/members/${bob.id}`);
    expect((await as(app, bob).get("/groups")).body.groups).toEqual([]);
  });
});

describe("challenges", () => {
  async function challenge(extra: object = {}) {
    await befriend(ana, bob);
    const deck = await giveDeck(ana);
    const res = await as(app, ana).post("/challenges", { deckId: deck.id, count: 4, friendIds: [bob.id], ...extra });
    return { id: res.body.id as string, deck, res };
  }
  // Answers `right` questions correctly and the others wrong, then finishes.
  async function play(user: TestUser, id: string, deck: Awaited<ReturnType<typeof giveDeck>>, right: number) {
    const game = (await as(app, user).post(`/challenges/${id}/start`)).body;
    for (const [i, q] of game.questions.entries()) {
      const index = q.options.indexOf(deck.cards.find((c) => c.id === q.cardId)!.answer);
      await as(app, user).post(`/quizzes/${game.attemptId}/answers`, { cardId: q.cardId, chosenIndex: i < right ? index : (index + 1) % 4 });
    }
    return (await as(app, user).post(`/quizzes/${game.attemptId}/finish`)).body;
  }

  it("gives everyone the same game and ranks them, hiding results until you have played", async () => {
    const { id, deck } = await challenge();
    expect((await as(app, bob).get("/auth/me")).body.notifications.challenges).toBe(1);
    const mine = await play(ana, id, deck, 4);
    expect(mine).toMatchObject({ score: 4, challengeId: id });

    const before = (await as(app, bob).get(`/challenges/${id}`)).body.challenge;
    expect(before.players.every((p: { result: unknown }) => p.result === null)).toBe(true);

    const bobs = (await as(app, bob).post(`/challenges/${id}/start`)).body;
    const stored = (await ChallengeModel.findById(id))!.questions;
    expect(bobs.questions.map((q: { cardId: string; options: string[] }) => [q.cardId, q.options])).toEqual(stored.map((q) => [String(q.cardId), [...q.options]]));
    const result = await play(bob, id, deck, 1);
    expect(result.canOpenDeck).toBe(false); // he only sees the game's questions, not Ana's deck
    expect(await CardStatModel.countDocuments({ userId: bob.id })).toBe(0);

    const after = (await as(app, bob).get(`/challenges/${id}`)).body.challenge;
    expect(after.over).toBe(true);
    expect(after.players.map((p: { name: string; result: { rank: number } }) => [p.name, p.result.rank])).toEqual([["Ana", 1], ["Bob", 2]]);
  });

  it("can be continued after a refresh but not played twice", async () => {
    const { id, deck } = await challenge();
    const [one, two] = await Promise.all([as(app, bob).post(`/challenges/${id}/start`), as(app, bob).post(`/challenges/${id}/start`)]);
    expect(two.body.attemptId).toBe(one.body.attemptId);
    await as(app, bob).post(`/quizzes/${one.body.attemptId}/answers`, { cardId: one.body.questions[0].cardId, chosenIndex: 0 });
    const again = (await as(app, bob).post(`/challenges/${id}/start`)).body;
    expect(again).toMatchObject({ answered: 1, total: 4 });
    expect(again.questions).toHaveLength(3);
    await play(bob, id, deck, 0);
    expect((await as(app, bob).post(`/challenges/${id}/start`)).body.error.code).toBe("CHALLENGE_PLAYED");
  });

  it("does not count after the deadline", async () => {
    const { id } = await challenge();
    const game = (await as(app, bob).post(`/challenges/${id}/start`)).body;
    await ChallengeModel.updateOne({ _id: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await as(app, bob).post(`/quizzes/${game.attemptId}/finish`)).status).toBe(200);
    expect((await as(app, ana).post(`/challenges/${id}/start`)).body.error.code).toBe("CHALLENGE_OVER");
    const seen = (await as(app, bob).get(`/challenges/${id}`)).body.challenge;
    expect(seen.players.every((p: { result: unknown }) => p.result === null)).toBe(true);
  });

  it("can be declined; strangers are kept out and cannot be invited", async () => {
    const { id, deck } = await challenge();
    expect((await as(app, eve).get(`/challenges/${id}`)).status).toBe(404);
    expect((await as(app, eve).post(`/challenges/${id}/start`)).status).toBe(404);
    expect((await as(app, bob).post(`/challenges/${id}/decline`)).status).toBe(204);
    expect((await as(app, bob).post(`/challenges/${id}/start`)).status).toBe(409);
    expect((await as(app, ana).post("/challenges", { deckId: deck.id, friendIds: [eve.id] })).status).toBe(400);
    expect((await as(app, ana).post("/challenges", { deckId: deck.id })).status).toBe(400);
    expect((await as(app, bob).post("/challenges", { deckId: deck.id, friendIds: [ana.id] })).status).toBe(404); // not his deck
  });

  it("works for a whole group and for every game", async () => {
    await befriend(ana, bob);
    const groupId = (await as(app, ana).post("/groups", { name: "Class", memberIds: [bob.id] })).body.id;
    const deck = await giveDeck(ana);
    for (const mode of ["blank", "match"]) {
      const { body } = await as(app, ana).post("/challenges", { deckId: deck.id, count: 4, mode, groupId });
      const game = await as(app, bob).post(`/challenges/${body.id}/start`);
      expect(game.body).toMatchObject({ mode, total: 4 });
    }
    expect((await as(app, bob).get("/challenges")).body.challenges[0]).toMatchObject({ groupName: "Class", myStatus: "playing" });
  });

  it("ranks by points, then by time, with shared places", () => {
    const p = (points: number, timeMs: number) => ({ points, timeMs });
    expect(rankPlayers([p(30, 900), p(50, 900), p(30, 500), p(30, 900)])).toEqual([3, 1, 2, 3]);
  });
});
