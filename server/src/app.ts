import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "./routes/auth.js";
import { documentsRouter } from "./routes/documents.js";
import { decksRouter } from "./routes/decks.js";
import { cardsRouter } from "./routes/cards.js";
import { quizzesRouter } from "./routes/quizzes.js";
import { reviewRouter } from "./routes/review.js";
import { statsRouter } from "./routes/stats.js";
import { createAiProvider } from "./services/ai/index.js";
import type { AiProvider } from "./services/ai/schema.js";
import { errorHandler, notFound } from "./middleware/errors.js";

// Builds the Express app without starting it, so tests can use it directly.
// The AI provider can be passed in, so tests can use a fake one.
export function createApp(env: Env, aiProvider: AiProvider = createAiProvider(env)) {
  const app = express();
  app.use(helmet()); // safe default security headers
  app.set("trust proxy", 1); // real client IP behind the Next.js rewrite (for the rate limit)
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter(env));
  app.use("/api/documents", documentsRouter(env));
  app.use("/api/decks", decksRouter(env, aiProvider));
  app.use("/api/cards", cardsRouter(env));
  app.use("/api/quizzes", quizzesRouter(env));
  app.use("/api/review", reviewRouter(env));
  app.use("/api/stats", statsRouter(env));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
