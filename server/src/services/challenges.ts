import { Types } from "mongoose";
import { ChallengeModel, type ChallengeDoc } from "../db/models/Challenge.js";
import { QuizAttemptModel, type GameMode, type QuizAttemptDoc } from "../db/models/QuizAttempt.js";
import { HttpError } from "../lib/httpError.js";
import { getReadableDeck } from "./access.js";
import { friendIds, unknownUser, userCards } from "./friends.js";
import { getGroup } from "./groups.js";
import { questionsForDeck, toStart } from "./quizzes.js";

export const CHALLENGE_LIMIT = 30;

const isOver = (c: ChallengeDoc, now = new Date()) =>
  c.expiresAt <= now || c.players.every((p) => p.status === "finished" || p.status === "declined");

// Challenges waiting for this user: the badge in the header.
export function countOpenChallenges(userId: string) {
  return ChallengeModel.countDocuments({
    expiresAt: { $gt: new Date() },
    players: { $elemMatch: { userId: new Types.ObjectId(userId), status: { $in: ["invited", "playing"] } } },
  });
}

// Picks the questions once and stores them, so every player gets exactly the same game.
export async function createChallenge(
  userId: string,
  input: { deckId: string; mode: GameMode; count: number; hours: number; friendIds?: string[]; groupId?: string },
) {
  const deck = await getReadableDeck(userId, input.deckId);
  const group = input.groupId ? await getGroup(userId, input.groupId) : null;
  let invited: string[];
  if (group) {
    invited = group.members.map((m) => String(m.userId));
  } else {
    const friends = new Set(await friendIds(userId));
    invited = input.friendIds ?? [];
    if (!invited.every((id) => friends.has(id))) throw new HttpError(400, "VALIDATION_ERROR", "You can only challenge your friends");
  }
  const others = [...new Set(invited)].filter((id) => id !== userId);
  if (others.length === 0) throw new HttpError(400, "VALIDATION_ERROR", "Choose at least one other player");

  const questions = await questionsForDeck(deck._id, input.mode, input.count);
  const challenge = await ChallengeModel.create({
    creatorId: userId,
    groupId: group?._id ?? null,
    groupName: group?.name ?? "",
    deckId: deck._id,
    deckTitle: deck.title,
    mode: input.mode,
    questions,
    players: [userId, ...others].map((id) => ({ userId: new Types.ObjectId(id) })),
    expiresAt: new Date(Date.now() + input.hours * 60 * 60 * 1000),
  });
  return { id: challenge.id as string };
}

async function getChallenge(userId: string, id: string): Promise<ChallengeDoc> {
  const challenge = Types.ObjectId.isValid(id) ? await ChallengeModel.findOne({ _id: id, "players.userId": userId }) : null;
  if (!challenge) throw new HttpError(404, "NOT_FOUND", "Challenge not found");
  return challenge;
}

const playerOf = (c: ChallengeDoc, userId: string) => c.players.find((p) => String(p.userId) === userId)!;

// Starts the player's one and only game, or returns it again after a page refresh.
export async function startChallenge(userId: string, id: string) {
  const challenge = await getChallenge(userId, id);
  if (challenge.expiresAt <= new Date()) throw new HttpError(409, "CHALLENGE_OVER", "This challenge has ended");
  const attemptId = new Types.ObjectId();
  // "invited" -> "playing" happens in one operation, so two clicks cannot start two games.
  await ChallengeModel.updateOne(
    { _id: challenge._id, players: { $elemMatch: { userId: new Types.ObjectId(userId), status: "invited" } } },
    { $set: { "players.$.status": "playing", "players.$.attemptId": attemptId } },
  );
  const player = playerOf(await getChallenge(userId, id), userId);
  if (player.status !== "playing") throw new HttpError(409, "CHALLENGE_PLAYED", "You already played or declined this challenge");

  // Upsert by the stored id: both clicks, or a retry after a crash, end up with the same game.
  const attempt = await QuizAttemptModel.findOneAndUpdate(
    { _id: player.attemptId!, userId },
    {
      $setOnInsert: {
        deckId: challenge.deckId,
        deckTitle: challenge.deckTitle,
        mode: challenge.mode,
        challengeId: challenge._id,
        questions: challenge.toObject().questions,
        total: challenge.questions.length,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
  return toStart(attempt!);
}

export async function declineChallenge(userId: string, id: string) {
  const challenge = await getChallenge(userId, id);
  const result = await ChallengeModel.updateOne(
    { _id: challenge._id, players: { $elemMatch: { userId: new Types.ObjectId(userId), status: "invited" } } },
    { $set: { "players.$.status": "declined" } },
  );
  if (result.modifiedCount === 0) throw new HttpError(409, "CHALLENGE_PLAYED", "You already played or declined this challenge");
}

// Called when a game that belongs to a challenge is finished. A game finished after the
// deadline still earns the player their points, but does not enter the ranking.
export async function recordChallengeResult(attempt: QuizAttemptDoc) {
  await ChallengeModel.updateOne(
    { _id: attempt.challengeId, expiresAt: { $gt: attempt.finishedAt! }, players: { $elemMatch: { userId: attempt.userId, status: "playing" } } },
    {
      $set: {
        "players.$.status": "finished",
        "players.$.score": attempt.score,
        "players.$.points": attempt.points,
        "players.$.timeMs": attempt.finishedAt!.getTime() - attempt.createdAt.getTime(),
      },
    },
  );
}

type Player = ChallengeDoc["players"][number];

// More points first, then the faster player. Equal on both = the same place.
export function rankPlayers(players: Pick<Player, "points" | "timeMs">[]): number[] {
  return players.map((p) => 1 + players.filter((o) => o.points > p.points || (o.points === p.points && o.timeMs < p.timeMs)).length);
}

async function toDtos(userId: string, challenges: ChallengeDoc[]) {
  const cards = await userCards(challenges.flatMap((c) => c.players.map((p) => p.userId)));
  const card = (id: unknown) => cards.get(String(id)) ?? unknownUser(String(id));
  return challenges.map((c) => {
    const me = playerOf(c, userId);
    const over = isOver(c);
    // The others' results stay hidden until you have played, so nobody plays "to beat 80".
    const visible = over || me.status === "finished";
    const finished = c.players.filter((p) => p.status === "finished");
    const ranks = rankPlayers(finished);
    return {
      id: c.id as string,
      deckId: String(c.deckId),
      deckTitle: c.deckTitle,
      groupName: c.groupName || null,
      mode: c.mode,
      total: c.questions.length,
      creator: card(c.creatorId),
      createdAt: c.createdAt,
      expiresAt: c.expiresAt,
      over,
      myStatus: me.status,
      myAttemptId: me.status === "finished" ? String(me.attemptId) : null,
      players: c.players
        .map((p) => {
          const place = finished.indexOf(p);
          const result = visible && place >= 0 ? { rank: ranks[place], score: p.score, points: p.points, timeMs: p.timeMs } : null;
          return { ...card(p.userId), isMe: p === me, status: p.status, result };
        })
        .sort((a, b) => (a.result?.rank ?? 99) - (b.result?.rank ?? 99)),
    };
  });
}

export async function listChallenges(userId: string) {
  const rows = await ChallengeModel.find({ "players.userId": userId }).sort({ createdAt: -1 }).limit(CHALLENGE_LIMIT);
  return toDtos(userId, rows);
}

export async function challengeDetail(userId: string, id: string) {
  return (await toDtos(userId, [await getChallenge(userId, id)]))[0];
}
