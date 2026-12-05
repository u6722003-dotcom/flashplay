import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "./routes/auth.js";
import { documentsRouter } from "./routes/documents.js";
import { errorHandler, notFound } from "./middleware/errors.js";

// Builds the Express app without starting it, so tests can use it directly.
export function createApp(env: Env) {
  const app = express();
  app.use(helmet()); // safe default security headers
  app.set("trust proxy", 1); // real client IP behind the Next.js rewrite (for the rate limit)
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter(env));
  app.use("/api/documents", documentsRouter(env));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
