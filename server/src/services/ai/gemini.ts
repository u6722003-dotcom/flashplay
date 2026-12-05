import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { buildPrompt, SYSTEM_INSTRUCTION } from "./prompt.js";
import { AiProviderError, type AiProvider, type GenerateRequest } from "./schema.js";

// JSON Schema sent to Gemini as the required response format. It mirrors aiItemSchema
// (schema.ts), which validates the reply again on our side.
const geminiResponseSchema = z.object({
  items: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
      distractors: z.array(z.string()).min(3).max(3),
      explanation: z.string(),
      sourceExcerpt: z.string(),
      sourceLocation: z.string(),
      difficulty: z.enum(["easy", "medium", "hard"]),
    }),
  ),
});
const { $schema: _ignored, ...RESPONSE_JSON_SCHEMA } = z.toJSONSchema(geminiResponseSchema);

const TIMEOUT_MS = 60_000;
const MAX_RETRIES = 2; // for rate limits (429) and temporary server errors (5xx)

// The part of the SDK we use, so tests can pass in a fake client.
type GenerateContent = Pick<GoogleGenAI["models"], "generateContent">;

export function createGeminiProvider(options: {
  apiKey: string;
  model: string;
  client?: { models: GenerateContent };
  sleep?: (ms: number) => Promise<void>;
}): AiProvider {
  const client = options.client ?? new GoogleGenAI({ apiKey: options.apiKey });
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));

  async function call(request: GenerateRequest) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await client.models.generateContent({
          model: options.model,
          contents: buildPrompt(request.text, request.count, request.difficulty),
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseJsonSchema: RESPONSE_JSON_SCHEMA,
            temperature: 0.3, // low: stick to the material
            maxOutputTokens: 8192,
            abortSignal: AbortSignal.timeout(TIMEOUT_MS),
          },
        });
      } catch (err) {
        const status = err instanceof ApiError ? err.status : undefined;
        const temporary = status === 429 || (status !== undefined && status >= 500);
        if (temporary && attempt < MAX_RETRIES) {
          await sleep(2000 * 2 ** attempt); // wait 2 s, then 4 s
          continue;
        }
        throw toProviderError(err, status);
      }
    }
  }

  return {
    name: options.model,
    async generate(request) {
      const response = await call(request);
      const blocked = response.promptFeedback?.blockReason;
      if (blocked) throw new AiProviderError(`The AI refused this material (${blocked})`);
      const text = response.text;
      if (!text) throw new AiProviderError("The AI returned an empty response");
      try {
        return JSON.parse(text);
      } catch {
        return null; // fails validation in generate.ts, which retries once
      }
    },
  };
}

function toProviderError(err: unknown, status: number | undefined): AiProviderError {
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return new AiProviderError("The AI took too long to answer");
  }
  if (status === 400 || status === 401 || status === 403) {
    // Usually a missing, wrong or restricted API key. Details go to the server log only.
    const detail = (err as Error).message;
    console.error("Gemini rejected the request:", detail);
    if (/billing|free tier/i.test(detail)) {
      return new AiProviderError("The AI service is not enabled for this server's Google project (billing or free tier)");
    }
    return new AiProviderError("The AI service rejected the request (check the API key and model on the server)");
  }
  if (status === 404) return new AiProviderError("The configured AI model does not exist (check GEMINI_MODEL)");
  if (status === 429) return new AiProviderError("The AI usage limit was reached. Please try again in a few minutes");
  if (status !== undefined && status >= 500) return new AiProviderError("The AI service is temporarily unavailable");
  console.error("Unexpected Gemini error:", err);
  return new AiProviderError("Could not reach the AI service");
}
