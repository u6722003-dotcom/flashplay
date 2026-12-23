import { Types } from "mongoose";
import { DeckModel } from "../db/models/Deck.js";
import { GroupModel, MAX_MEMBERS, MAX_SHARED_DECKS, MessageModel, type GroupDoc } from "../db/models/Group.js";
import { QuizAttemptModel } from "../db/models/QuizAttempt.js";
import { UserModel, toUserCard } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import { getDeck } from "./decks.js";
import { friendIds, unknownUser, userCards } from "./friends.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const MESSAGE_PAGE = 50;

// Every group function starts here: a group you are not in is simply "not found".
export async function getGroup(userId: string, groupId: string): Promise<GroupDoc> {
  const group = Types.ObjectId.isValid(groupId) ? await GroupModel.findOne({ _id: groupId, "members.userId": userId }) : null;
  if (!group) throw new HttpError(404, "NOT_FOUND", "Group not found");
  return group;
}

function requireOwner(group: GroupDoc, userId: string) {
  if (String(group.ownerId) !== userId) throw new HttpError(403, "FORBIDDEN", "Only the group owner can do this");
}

export async function listGroups(userId: string) {
  const groups = await GroupModel.find({ "members.userId": userId }).sort({ name: 1 });
  return groups.map((g) => ({
    id: g.id as string,
    name: g.name,
    course: g.course,
    members: g.members.length,
    decks: g.decks.length,
    isOwner: String(g.ownerId) === userId,
  }));
}

export async function createGroup(userId: string, input: { name: string; course?: string; memberIds?: string[] }) {
  const group = await GroupModel.create({ name: input.name, course: input.course ?? "", ownerId: userId, members: [{ userId }] });
  if (input.memberIds?.length) await addMembers(userId, group.id, input.memberIds);
  return { id: group.id as string };
}

export async function updateGroup(userId: string, groupId: string, changes: { name?: string; course?: string }) {
  const group = await getGroup(userId, groupId);
  requireOwner(group, userId);
  await GroupModel.updateOne({ _id: group._id }, { $set: changes });
}

export async function deleteGroup(userId: string, groupId: string) {
  const group = await getGroup(userId, groupId);
  requireOwner(group, userId);
  await MessageModel.deleteMany({ groupId: group._id });
  await group.deleteOne();
}

// Any member can bring in their own friends.
export async function addMembers(userId: string, groupId: string, ids: string[]) {
  const group = await getGroup(userId, groupId);
  const friends = new Set(await friendIds(userId));
  if (!ids.every((id) => friends.has(id))) throw new HttpError(400, "VALIDATION_ERROR", "You can only add your friends");
  for (const id of new Set(ids)) {
    // One conditional update per person: nobody is added twice and the limit always holds.
    await GroupModel.updateOne(
      { _id: group._id, "members.userId": { $ne: new Types.ObjectId(id) }, [`members.${MAX_MEMBERS - 1}`]: { $exists: false } },
      { $push: { members: { userId: new Types.ObjectId(id), joinedAt: new Date() } } },
    );
  }
  const after = await getGroup(userId, groupId);
  const inGroup = new Set(after.members.map((m) => String(m.userId)));
  if (!ids.every((id) => inGroup.has(id))) throw new HttpError(409, "GROUP_FULL", `A group can have at most ${MAX_MEMBERS} members`);
}

// Leaving, or being removed by the owner. The person's shared decks go with them. When the
// owner leaves, the longest-standing member takes over; an empty group is deleted.
export async function removeMember(userId: string, groupId: string, memberId: string) {
  const group = await getGroup(userId, groupId);
  if (memberId !== userId) requireOwner(group, userId);
  if (!group.members.some((m) => String(m.userId) === memberId)) throw new HttpError(404, "NOT_FOUND", "This person is not in the group");
  const next = group.members.find((m) => String(m.userId) !== memberId);
  if (!next) {
    await MessageModel.deleteMany({ groupId: group._id });
    await group.deleteOne();
    return;
  }
  const member = new Types.ObjectId(memberId);
  await GroupModel.updateOne(
    { _id: group._id },
    {
      $pull: { members: { userId: member }, decks: { sharedBy: member } },
      ...(String(group.ownerId) === memberId ? { $set: { ownerId: next.userId } } : {}),
    },
  );
}

// Everything the group page shows, except the chat. The ranking counts points from games
// finished in the last 7 days, so newcomers can catch up.
export async function groupDetail(userId: string, groupId: string) {
  const group = await getGroup(userId, groupId);
  const memberIds = group.members.map((m) => m.userId);
  const [users, week, decks] = await Promise.all([
    UserModel.find({ _id: { $in: memberIds } }),
    QuizAttemptModel.aggregate<{ _id: Types.ObjectId; points: number }>([
      { $match: { userId: { $in: memberIds }, status: "finished", finishedAt: { $gte: new Date(Date.now() - WEEK_MS) } } },
      { $group: { _id: "$userId", points: { $sum: "$points" } } },
    ]),
    DeckModel.find({ _id: { $in: group.decks.map((d) => d.deckId) } }),
  ]);
  const weekPoints = new Map(week.map((w) => [String(w._id), w.points]));
  const deckById = new Map(decks.map((d) => [d.id as string, d]));
  const nameOf = new Map(users.map((u) => [u.id as string, u.name]));
  const isOwner = String(group.ownerId) === userId;

  return {
    id: group.id as string,
    name: group.name,
    course: group.course,
    isOwner,
    members: users
      .map((u) => ({ ...toUserCard(u), points: u.points, weekPoints: weekPoints.get(u.id) ?? 0, isOwner: u.id === String(group.ownerId) }))
      .sort((a, b) => b.weekPoints - a.weekPoints || b.points - a.points || a.name.localeCompare(b.name)),
    decks: group.decks
      .flatMap((d) => {
        const deck = deckById.get(String(d.deckId));
        const mine = String(d.sharedBy) === userId;
        return deck
          ? [{ id: deck.id as string, title: deck.title, cardCount: deck.cardCount, sharedBy: nameOf.get(String(d.sharedBy)) ?? "", canRemove: mine || isOwner }]
          : [];
      })
      .reverse(), // newest first
  };
}

export async function shareDeck(userId: string, groupId: string, deckId: string) {
  const group = await getGroup(userId, groupId);
  const deck = await getDeck(userId, deckId); // only your own decks
  if (deck.status !== "ready") throw new HttpError(400, "VALIDATION_ERROR", "This deck is not ready yet");
  if (group.decks.length >= MAX_SHARED_DECKS) throw new HttpError(409, "GROUP_FULL", `A group can have at most ${MAX_SHARED_DECKS} decks`);
  await GroupModel.updateOne(
    { _id: group._id, "decks.deckId": { $ne: deck._id } },
    { $push: { decks: { deckId: deck._id, sharedBy: new Types.ObjectId(userId), sharedAt: new Date() } } },
  );
}

export async function unshareDeck(userId: string, groupId: string, deckId: string) {
  const group = await getGroup(userId, groupId);
  const shared = group.decks.find((d) => String(d.deckId) === deckId);
  if (!shared) throw new HttpError(404, "NOT_FOUND", "This deck is not shared here");
  if (String(shared.sharedBy) !== userId) requireOwner(group, userId);
  await GroupModel.updateOne({ _id: group._id }, { $pull: { decks: { deckId: shared.deckId } } });
}

// Chat: the last 50 messages, oldest first; `before` (a message id) loads earlier ones.
export async function listMessages(userId: string, groupId: string, before?: string) {
  const group = await getGroup(userId, groupId);
  const older = before && Types.ObjectId.isValid(before) ? { _id: { $lt: new Types.ObjectId(before) } } : {};
  const rows = await MessageModel.find({ groupId: group._id, ...older }).sort({ _id: -1 }).limit(MESSAGE_PAGE);
  const authors = await userCards(rows.map((m) => m.userId));
  const isOwner = String(group.ownerId) === userId;
  return {
    hasMore: rows.length === MESSAGE_PAGE,
    messages: rows.reverse().map((m) => {
      const mine = String(m.userId) === userId;
      return {
        id: m.id as string,
        text: m.text,
        createdAt: m.createdAt,
        author: authors.get(String(m.userId)) ?? unknownUser(String(m.userId)),
        mine,
        canDelete: mine || isOwner,
      };
    }),
  };
}

export async function postMessage(userId: string, groupId: string, text: string) {
  const group = await getGroup(userId, groupId);
  const message = await MessageModel.create({ groupId: group._id, userId, text });
  return { id: message.id as string };
}

// Your own messages; the group owner can remove any message.
export async function deleteMessage(userId: string, groupId: string, messageId: string) {
  const group = await getGroup(userId, groupId);
  const message = Types.ObjectId.isValid(messageId) ? await MessageModel.findOne({ _id: messageId, groupId: group._id }) : null;
  if (!message) throw new HttpError(404, "NOT_FOUND", "Message not found");
  if (String(message.userId) !== userId) requireOwner(group, userId);
  await message.deleteOne();
}
