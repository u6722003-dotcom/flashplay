import { Types } from "mongoose";
import { FriendshipModel, pairOf } from "../db/models/Friendship.js";
import { GroupModel } from "../db/models/Group.js";
import { QuizAttemptModel } from "../db/models/QuizAttempt.js";
import { toUserCard, UserModel, type UserCard } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";

const notFound = () => new HttpError(404, "NOT_FOUND", "User not found");

export type Relation = "self" | "friend" | "incoming" | "outgoing" | "none";

export async function friendIds(userId: string): Promise<string[]> {
  const rows = await FriendshipModel.find({ status: "accepted", $or: [{ requesterId: userId }, { recipientId: userId }] });
  return rows.map((r) => String(String(r.requesterId) === userId ? r.recipientId : r.requesterId));
}

export function countIncomingRequests(userId: string) {
  return FriendshipModel.countDocuments({ recipientId: userId, status: "pending" });
}

// Cards of several users at once, by id.
export async function userCards(ids: unknown[]): Promise<Map<string, UserCard>> {
  const users = await UserModel.find({ _id: { $in: [...new Set(ids.map(String))] } });
  return new Map(users.map((u) => [u.id as string, toUserCard(u)]));
}
export const unknownUser = (id: string): UserCard => ({ id, name: "Former user", username: "", avatarColor: "cobalt" });

async function relationsOf(userId: string, others: string[]): Promise<Map<string, Relation>> {
  const rows = await FriendshipModel.find({ pair: { $in: others.map((o) => pairOf(userId, o)) } });
  const byPair = new Map(rows.map((r) => [r.pair, r]));
  return new Map(
    others.map((other): [string, Relation] => {
      if (other === userId) return [other, "self"];
      const row = byPair.get(pairOf(userId, other));
      if (!row) return [other, "none"];
      if (row.status === "accepted") return [other, "friend"];
      return [other, String(row.requesterId) === userId ? "outgoing" : "incoming"];
    }),
  );
}

// By the start of a username, or by a complete e-mail address. Only confirmed addresses can
// be found, so nobody can pose as someone else by registering their e-mail.
export async function searchUsers(userId: string, query: string) {
  const q = query.trim().toLowerCase().replace(/^@/, "");
  const filter = q.includes("@")
    ? { email: q, emailVerified: true }
    : { username: { $regex: `^${q.replace(/[^a-z0-9_]/g, "")}` } };
  if (!q.includes("@") && !/^[a-z0-9_]{3,20}$/.test(q)) return [];
  const users = (await UserModel.find(filter).sort({ username: 1 }).limit(10)).filter((u) => u.id !== userId);
  const relations = await relationsOf(userId, users.map((u) => u.id));
  return users.map((u) => ({ ...toUserCard(u), relation: relations.get(u.id)! }));
}

export async function listFriends(userId: string) {
  const rows = await FriendshipModel.find({ $or: [{ requesterId: userId }, { recipientId: userId }] }).sort({ createdAt: -1 });
  const other = (r: (typeof rows)[number]) => String(String(r.requesterId) === userId ? r.recipientId : r.requesterId);
  const cards = await userCards(rows.map(other));
  const pick = (keep: (r: (typeof rows)[number]) => boolean) =>
    rows.filter(keep).flatMap((r) => cards.get(other(r)) ?? []);
  return {
    friends: pick((r) => r.status === "accepted").sort((a, b) => a.name.localeCompare(b.name)),
    incoming: pick((r) => r.status === "pending" && String(r.recipientId) === userId),
    outgoing: pick((r) => r.status === "pending" && String(r.requesterId) === userId),
  };
}

// Sends a request. If the other person already asked, this accepts theirs.
export async function requestFriend(userId: string, otherId: string): Promise<Relation> {
  if (!Types.ObjectId.isValid(otherId) || !(await UserModel.exists({ _id: otherId }))) throw notFound();
  if (otherId === userId) throw new HttpError(400, "VALIDATION_ERROR", "You cannot add yourself");
  if (await acceptFriend(userId, otherId)) return "friend";
  try {
    await FriendshipModel.create({ pair: pairOf(userId, otherId), requesterId: userId, recipientId: otherId });
  } catch (err) {
    // The pair exists: already friends, already asked, or both asked at the same moment.
    if ((err as { code?: number }).code !== 11000) throw err;
    if (await acceptFriend(userId, otherId)) return "friend";
  }
  return (await relationsOf(userId, [otherId])).get(otherId)!;
}

// Only the person who received the request can accept it.
export async function acceptFriend(userId: string, otherId: string): Promise<boolean> {
  const result = await FriendshipModel.updateOne(
    { pair: pairOf(userId, otherId), recipientId: userId, status: "pending" },
    { $set: { status: "accepted" } },
  );
  return result.modifiedCount === 1;
}

// Declines or cancels a request, or ends a friendship.
export async function removeFriend(userId: string, otherId: string) {
  await FriendshipModel.deleteOne({ pair: pairOf(userId, otherId) });
}

// Another user's page: for friends, people with a request between them, and group members.
export async function userProfile(userId: string, otherId: string) {
  const user = Types.ObjectId.isValid(otherId) ? await UserModel.findById(otherId) : null;
  if (!user) throw notFound();
  const [relations, groups, quizzes] = await Promise.all([
    relationsOf(userId, [otherId]),
    GroupModel.find({ $and: [{ "members.userId": userId }, { "members.userId": otherId }] }, { name: 1, course: 1 }).sort({ name: 1 }),
    QuizAttemptModel.countDocuments({ userId: otherId, status: "finished" }),
  ]);
  const relation = relations.get(otherId)!;
  if (relation === "none" && groups.length === 0) throw notFound();
  return {
    ...toUserCard(user),
    bio: user.bio,
    points: user.points,
    quizzes,
    memberSince: user.createdAt,
    relation,
    groups: groups.map((g) => ({ id: g.id as string, name: g.name, course: g.course })),
  };
}
