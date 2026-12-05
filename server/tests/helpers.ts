import mongoose from "mongoose";
import { loadEnv, type Env } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import type { AiProvider } from "../src/services/ai/schema.js";
import { connectDb } from "../src/db/connect.js";

// Reads server/.env for the cluster address, then overrides what tests need.
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file: variables must come from the environment
}

export const TEST_DB_NAME = "flashplay-test";

export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    ...loadEnv({ ...process.env, NODE_ENV: "test", JWT_SECRET: "test-secret-that-is-at-least-32-characters-long" }),
    ...overrides,
  };
}

export function testApp(overrides: Partial<Env> = {}, aiProvider?: AiProvider) {
  // Tests register many users from one address, so the sign-up limit is raised unless a test sets it.
  const env = testEnv({ AI_MOCK: true, AI_MOCK_DELAY_MS: 0, REGISTER_RATE_LIMIT: 1000, ...overrides });
  return aiProvider ? createApp(env, aiProvider) : createApp(env);
}

export async function connectTestDb() {
  await connectDb(testEnv().MONGODB_URI, TEST_DB_NAME);
}

// Empties every collection so each test starts from a known state.
export async function clearDb() {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
