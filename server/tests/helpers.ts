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

// One database per Vitest worker, so test files running side by side do not disturb each other.
export const TEST_DB_NAME = `flashplay-test-${process.env.VITEST_POOL_ID ?? "1"}`;

export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    ...loadEnv({ ...process.env, NODE_ENV: "test", JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
      // Never real mail or Google keys in tests.
      BREVO_API_KEY: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", APP_URL: "http://localhost:3000" }),
    ...overrides,
  };
}

export function testApp(overrides: Partial<Env> = {}, aiProvider?: AiProvider, outside?: Parameters<typeof createApp>[2]) {
  // Tests register many users from one address, so the sign-up limit is raised unless a test sets it.
  const env = testEnv({ AI_MOCK: true, AI_MOCK_DELAY_MS: 0, REGISTER_RATE_LIMIT: 1000, ...overrides });
  return createApp(env, aiProvider, outside);
}

export async function connectTestDb() {
  await connectDb(testEnv().MONGODB_URI, TEST_DB_NAME);
  // Wait for the unique indexes; several rules depend on them.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

// Empties every collection so each test starts from a known state.
export async function clearDb() {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
