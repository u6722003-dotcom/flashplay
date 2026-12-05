import type { Env } from "../../config/env.js";
import { createMockProvider } from "./mock.js";
import type { AiProvider } from "./schema.js";

// Chooses the AI provider from the environment: the mock when AI_MOCK=true or no key is set.
export function createAiProvider(env: Env): AiProvider {
  if (env.AI_MOCK || !env.GEMINI_API_KEY) return createMockProvider(env.AI_MOCK_DELAY_MS);
  throw new Error("The Gemini provider is not connected yet: set AI_MOCK=true for now.");
}
