import { z } from "zod";

// The shape every AI provider must return (docs/ai-pipeline.md, section 4).
// The same schema is sent to Gemini as the response format and used here to check the reply.
export const aiItemSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(1).max(200),
  distractors: z.array(z.string().trim().min(1).max(200)).length(3),
  explanation: z.string().trim().max(500).default(""),
  sourceExcerpt: z.string().trim().max(500).default(""),
  sourceLocation: z.string().trim().max(50).default(""),
  difficulty: z.enum(["easy", "medium", "hard"]).catch("medium"),
});
export type AiItem = z.infer<typeof aiItemSchema>;

// Only the outer shape is strict; single bad items are dropped later instead of failing everything.
export const aiResponseSchema = z.object({ items: z.array(z.unknown()) });

export type Difficulty = "easy" | "mixed" | "hard";

export type GenerateRequest = {
  text: string; // one chunk of the document, with [page N] / [slide N] markers
  count: number;
  difficulty: Difficulty;
};

// Anything that can turn text into items: the mock now, Gemini later.
export interface AiProvider {
  readonly name: string;
  generate(request: GenerateRequest): Promise<unknown>; // raw JSON, validated by the caller
}

// A provider problem the user should see as "AI generation failed" (HTTP 502).
export class AiProviderError extends Error {}
