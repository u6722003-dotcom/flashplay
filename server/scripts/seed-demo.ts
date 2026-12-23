// Creates the demo account: 2 decks of hand-written cards, some study progress, 2 finished
// quizzes (points, history, best scores) and a few cards to review. No AI call is made.
// It uses the app's own services, so the data follows the same rules as real use.
//
//   npm run seed:demo            (needs DEMO_PASSWORD in .env; DEMO_EMAIL is optional)
//   npm run seed:demo -- --reset (deletes the existing demo account and its data first)
import { Types } from "mongoose";
import { loadEnv } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/db/connect.js";
import { CardModel } from "../src/db/models/Card.js";
import { CardStatModel } from "../src/db/models/CardStat.js";
import { DeckModel } from "../src/db/models/Deck.js";
import { DocumentModel } from "../src/db/models/Document.js";
import { FriendshipModel } from "../src/db/models/Friendship.js";
import { QuizAttemptModel } from "../src/db/models/QuizAttempt.js";
import { UserModel } from "../src/db/models/User.js";
import { registerUser } from "../src/services/auth.js";
import { listGroups, removeMember } from "../src/services/groups.js";
import { answerQuestion, finishQuiz, startQuiz } from "../src/services/quizzes.js";
import { recordAnswers } from "../src/services/study.js";
import { DEMO_DECKS } from "./demo-content.js";

const env = loadEnv();
const email = (process.env.DEMO_EMAIL || "demo@flashplay.test").toLowerCase();
const password = process.env.DEMO_PASSWORD ?? "";
const reset = process.argv.includes("--reset");

if (password.length < 8) {
  console.error("Set DEMO_PASSWORD (at least 8 characters) in server/.env first. It is the demo account's password.");
  process.exit(1);
}

await connectDb(env.MONGODB_URI, env.MONGODB_DB_NAME);
try {
  const existing = await UserModel.findOne({ email });
  if (existing && !reset) {
    console.error(`${email} already exists. Run again with --reset to delete it and its data and start over.`);
    process.exitCode = 1;
  } else {
    if (existing) {
      const userId = existing._id;
      for (const group of await listGroups(existing.id)) await removeMember(existing.id, group.id, existing.id);
      await FriendshipModel.deleteMany({ $or: [{ requesterId: userId }, { recipientId: userId }] });
      await Promise.all(
        [QuizAttemptModel, CardStatModel, CardModel, DeckModel, DocumentModel].map((m) => (m as typeof CardModel).deleteMany({ userId })),
      );
      await existing.deleteOne();
      console.log(`Deleted the old ${email} and its data.`);
    }

    const user = await registerUser({ name: "Demo Student", email, password });
    const userId = user.id as string;
    // Its made-up address can never receive the confirm link, and the demo needs friends.
    await UserModel.updateOne({ _id: userId }, { $set: { emailVerified: true } });
    const owner = new Types.ObjectId(userId);

    const decks = [];
    for (const demo of DEMO_DECKS) {
      const document = await DocumentModel.create({
        userId: owner,
        originalName: demo.fileName,
        fileType: demo.fileType,
        sizeBytes: Buffer.byteLength(demo.text),
        units: demo.units,
        text: demo.text,
      });
      const deck = await DeckModel.create({
        userId: owner,
        documentId: document._id,
        title: demo.title,
        status: "ready",
        settings: { count: 10, difficulty: demo.difficulty },
        provider: "demo (hand-written)",
        cardCount: demo.cards.length,
      });
      const cards = await CardModel.insertMany(demo.cards.map((c) => ({ ...c, userId: owner, deckId: deck._id })));
      decks.push({ deck, cards });
    }

    // Studied the first deck once: knew most cards, not the last two.
    const [cells, photo] = decks;
    await recordAnswers(
      userId,
      String(cells.deck._id),
      cells.cards.map((c, i) => ({ cardId: String(c._id), correct: i < cells.cards.length - 2 })),
    );

    // Two quizzes: a good one on cells (all but one right) and a weaker one on photosynthesis.
    async function play(deckId: string, cardList: typeof cells.cards, count: number, wrongAt: number[]) {
      const quiz = await startQuiz(userId, deckId, count);
      for (const [i, q] of quiz.questions.entries()) {
        const card = cardList.find((c) => String(c._id) === q.cardId)!;
        const right = q.options!.indexOf(card.answer);
        await answerQuestion(userId, quiz.attemptId, { cardId: q.cardId, chosenIndex: wrongAt.includes(i) ? (right + 1) % 4 : right, timeMs: 6000 });
      }
      return finishQuiz(userId, quiz.attemptId);
    }
    const q1 = await play(String(cells.deck._id), cells.cards, 10, [4]);
    const q2 = await play(String(photo.deck._id), photo.cards, 6, [1, 4]);

    const toReview = await CardStatModel.countDocuments({ userId, needsReview: true });
    const points = (await UserModel.findById(userId))!.points;
    console.log(`Demo account ready: ${email}`);
    console.log(`  ${decks.length} decks, quizzes ${q1.score}/${q1.total} and ${q2.score}/${q2.total}, ${points} points, ${toReview} cards to review.`);
    console.log("  Log in with the DEMO_PASSWORD from server/.env.");
  }
} finally {
  await disconnectDb();
}
