import express from "express";
import { healthRouter } from "./routes/health.js";
import { errorHandler, notFound } from "./middleware/errors.js";

// Builds the Express app without starting it, so tests can use it directly.
export function createApp() {
  const app = express();
  app.disable("x-powered-by"); // do not advertise the framework
  app.use(express.json({ limit: "1mb" }));

  app.use("/api/health", healthRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
