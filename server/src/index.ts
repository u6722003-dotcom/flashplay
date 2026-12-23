import { loadEnv } from "./config/env.js";
import { connectDb, disconnectDb } from "./db/connect.js";
import { createApp } from "./app.js";
import { addMissingUsernames } from "./services/auth.js";
import { createAiProvider } from "./services/ai/index.js";

async function main() {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI, env.MONGODB_DB_NAME);
  console.log("MongoDB connected");

  await addMissingUsernames();

  const aiProvider = createAiProvider(env);
  console.log(`AI provider: ${aiProvider.name}`);

  const server = createApp(env, aiProvider).listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  // Close the HTTP server and the DB connection cleanly on Ctrl+C.
  const shutdown = () => {
    server.close(() => void disconnectDb().then(() => process.exit(0)));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
